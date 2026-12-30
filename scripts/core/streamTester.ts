import axios, { AxiosInstance, AxiosProxyConfig, AxiosRequestConfig, AxiosResponse } from 'axios'
import { SocksProxyAgent } from 'socks-proxy-agent'
import { ProxyParser } from './proxyParser.js'
import { parse as parseManifest } from 'mpd-parser'
import mediaInfoFactory from 'mediainfo.js'
import { OptionValues } from 'commander'
import { TESTING } from '../constants'
import { Stream } from '../models'

// Enough to recognize a media container, even at the bitrate of a radio station
const MAX_MEDIA_SIZE = 64 * 1024
const MAX_PLAYLIST_SIZE = 5 * 1024 * 1024
const MAX_VARIANTS = 3

type Download = {
  url: string
  content: Buffer
}

type Manifest = {
  playlists: {
    sidx?: { resolvedUri?: string }
    segments?: { resolvedUri?: string; map?: { resolvedUri?: string } }[]
  }[]
}

export type StreamTesterResult = {
  status: {
    ok: boolean
    code: string
  }
}

export type StreamTesterError = {
  name: string
  code?: string
  cause?: Error & { code?: string }
  response?: AxiosResponse
}

export type StreamTesterProps = {
  options: OptionValues
}

export class StreamTester {
  client: AxiosInstance
  options: OptionValues

  constructor({ options }: StreamTesterProps) {
    const proxyParser = new ProxyParser()
    let request: AxiosRequestConfig = {
      responseType: 'stream'
    }

    if (options.proxy !== undefined) {
      const proxy = proxyParser.parse(options.proxy) as AxiosProxyConfig

      if (
        proxy.protocol &&
        ['socks', 'socks5', 'socks5h', 'socks4', 'socks4a'].includes(String(proxy.protocol))
      ) {
        const socksProxyAgent = new SocksProxyAgent(options.proxy)

        request = { ...request, ...{ httpAgent: socksProxyAgent, httpsAgent: socksProxyAgent } }
      } else {
        request = { ...request, ...{ proxy } }
      }
    }

    this.client = axios.create(request)
    this.options = options
  }

  async test(stream: Stream): Promise<StreamTesterResult> {
    if (TESTING) {
      const results = (await import('../../tests/__data__/input/playlist_test/results.js')).default

      return results[stream.url as keyof typeof results]
    }

    return this.check(stream)
  }

  // Follows the link the way a player does, down to the first bytes of the video itself
  async check(stream: Stream): Promise<StreamTesterResult> {
    const signal = AbortSignal.timeout(this.options.timeout)

    let code: string
    try {
      code = await this.checkLink(stream, signal)
    } catch (err: unknown) {
      code = signal.aborted ? 'TIMEOUT' : getErrorCode(err as StreamTesterError)
    }

    return { status: { ok: code === 'OK', code } }
  }

  private async checkLink(stream: Stream, signal: AbortSignal): Promise<string> {
    if (!/^https?:/i.test(stream.url)) return 'UNSUPPORTED_PROTOCOL'

    const { url, content } = await this.download(stream.url, stream, signal)

    if (isHLS(content)) return this.checkHLS(url, content, stream, signal)
    if (isDASH(content)) return this.checkDASH(url, content, stream, signal)

    return (await isMedia(content)) ? 'OK' : 'NO_VIDEO'
  }

  private async checkHLS(
    url: string,
    content: Buffer,
    stream: Stream,
    signal: AbortSignal
  ): Promise<string> {
    const variants = getLinksAfter('#EXT-X-STREAM-INF', content)
    if (!variants.length) return this.checkSegments(url, content, stream, signal)

    let code = 'NO_VIDEO'
    for (const variant of variants.slice(0, MAX_VARIANTS)) {
      code = await this.checkNested(signal, async () => {
        const playlist = await this.download(new URL(variant, url).href, stream, signal)

        return this.checkSegments(playlist.url, playlist.content, stream, signal)
      })
      if (code === 'OK') break
    }

    return code
  }

  private async checkSegments(
    url: string,
    content: Buffer,
    stream: Stream,
    signal: AbortSignal
  ): Promise<string> {
    const segments = getLinksAfter('#EXTINF', content)
    // Players start a live stream three segments from the end
    const segment = segments.at(-3) || segments[0]
    if (!segment) return 'NO_VIDEO'

    return this.checkSegment(new URL(segment, url).href, stream, signal)
  }

  private async checkDASH(
    url: string,
    content: Buffer,
    stream: Stream,
    signal: AbortSignal
  ): Promise<string> {
    const manifest = parseManifest(content.toString(), {
      manifestUri: url,
      eventHandler: () => {}
    }) as unknown as Manifest

    for (const { segments, sidx } of manifest.playlists) {
      const segment = segments?.at(-3) || segments?.[0]
      const link = segment?.map?.resolvedUri || segment?.resolvedUri || sidx?.resolvedUri
      if (link) return this.checkSegment(link, stream, signal)
    }

    return 'NO_VIDEO'
  }

  // The container is not inspected here, because segments may be encrypted
  private async checkSegment(url: string, stream: Stream, signal: AbortSignal): Promise<string> {
    return this.checkNested(signal, async () => {
      const { content } = await this.download(url, stream, signal)

      return content.length > 0 && !isText(content) ? 'OK' : 'NO_VIDEO'
    })
  }

  // A failure behind a working link gets its own code, so that "playlist:test --fix", which
  // removes links by code, does not delete a stream because of a single missing segment
  private async checkNested(signal: AbortSignal, check: () => Promise<string>): Promise<string> {
    try {
      return await check()
    } catch (err: unknown) {
      if (signal.aborted) throw err

      return `VIDEO_${getErrorCode(err as StreamTesterError)}`
    }
  }

  private async download(url: string, stream: Stream, signal: AbortSignal): Promise<Download> {
    const response = await this.client(url, {
      signal,
      headers: {
        'User-Agent': stream.user_agent || 'Mozilla/5.0',
        Referer: stream.referrer
      }
    })

    let content: Buffer = Buffer.alloc(0)
    // Leaving the loop closes the connection, so endless streams are not a problem
    for await (const chunk of response.data) {
      content = Buffer.concat([content, chunk])
      const limit = isHLS(content) || isDASH(content) ? MAX_PLAYLIST_SIZE : MAX_MEDIA_SIZE
      if (content.length >= limit) break
    }

    return { url: response.request?.res?.responseUrl || url, content }
  }
}

function getHead(content: Buffer): string {
  return content.subarray(0, 1024).toString().replace(/^\uFEFF/, '').trimStart()
}

function isHLS(content: Buffer): boolean {
  return getHead(content).startsWith('#EXTM3U')
}

function isDASH(content: Buffer): boolean {
  return /^<(\?xml[^>]*>\s*(<!--.*?-->\s*)*<)?MPD[\s>]/s.test(getHead(content))
}

function isText(content: Buffer): boolean {
  return /^(#EXTM3U|<(!doctype|html|head|body|\?xml|error)|\{\s*")/i.test(getHead(content))
}

async function isMedia(content: Buffer): Promise<boolean> {
  if (!content.length || isText(content)) return false

  const mediainfo = await mediaInfoFactory({ format: 'object' })
  try {
    const result = await mediainfo.analyzeData(
      () => content.length,
      (size: number, offset: number) => content.subarray(offset, offset + size)
    )

    // Every file has a "General" track, even a web page
    return (result.media?.track || []).some(
      track =>
        ['Video', 'Audio'].includes(track['@type']) ||
        ('Format' in track && ['MPEG-TS', 'MPEG-4'].includes(String(track.Format)))
    )
  } finally {
    mediainfo.close()
  }
}

function getLinksAfter(tag: string, content: Buffer): string[] {
  const links: string[] = []
  let isTagFound = false
  for (const line of content.toString().split(/\r?\n/)) {
    const value = line.trim()
    if (value.startsWith(tag)) {
      isTagFound = true
    } else if (isTagFound && value && !value.startsWith('#')) {
      links.push(value)
      isTagFound = false
    }
  }

  return links
}

function getErrorCode(error: StreamTesterError): string {
  if (error.name === 'CanceledError') return 'TIMEOUT'

  if (error.name === 'AxiosError') {
    if (!error.response) return `AXIOS_${error.code}`

    const { status, statusText } = error.response

    return `HTTP_${status}_${statusText.toUpperCase().replace(/\s+/, '_')}`
  }

  if (error.cause) return error.cause.code || error.cause.name

  return 'UNKNOWN_ERROR'
}
