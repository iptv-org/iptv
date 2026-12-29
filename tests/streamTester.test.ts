import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { StreamTester } from '../scripts/core/streamTester'
import { Stream } from '../scripts/models'
import { AddressInfo } from 'node:net'
import http from 'node:http'
import fs from 'node:fs'

const video = fs.readFileSync('tests/__data__/input/stream_tester/video.m2ts')

const media = (link: string) => `#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\n${link}\n`
const master = (...links: string[]) =>
  '#EXTM3U\n' + links.map(link => `#EXT-X-STREAM-INF:BANDWIDTH=1\n${link}\n`).join('')
const manifest = (link: string) => `<?xml version="1.0"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT12S">
<Period><AdaptationSet mimeType="video/mp4"><Representation id="1" bandwidth="1" width="2" height="2" codecs="avc1">
<SegmentList duration="6"><Initialization sourceURL="${link}"/><SegmentURL media="${link}"/><SegmentURL media="${link}"/></SegmentList>
</Representation></AdaptationSet></Period></MPD>`

const pages: Record<string, string | Buffer> = {
  '/video.ts': video,
  '/page.html': '<!DOCTYPE html><html><body>Channel not available</body></html>',
  '/empty.m3u8': '#EXTM3U\n',
  '/nothing.m3u8': '',
  '/media.m3u8': media('video.ts'),
  '/missing-segment.m3u8': media('missing.ts'),
  '/html-segment.m3u8': media('page.html'),
  '/master.m3u8': master('media.m3u8'),
  '/second-variant.m3u8': master('missing.m3u8', 'media.m3u8'),
  '/missing-variant.m3u8': master('missing.m3u8'),
  '/moved/media.m3u8': media('video.ts'),
  '/moved/video.ts': video,
  '/manifest.mpd': manifest('video.ts'),
  '/missing-segment.mpd': manifest('missing.mp4')
}

const server = http.createServer((req, res) => {
  const path = req.url || ''
  if (path === '/live.ts') {
    const timer = setInterval(() => res.write(video), 10)
    res.on('close', () => clearInterval(timer))
  } else if (path === '/redirect.m3u8') {
    res.writeHead(302, { Location: '/moved/media.m3u8' }).end()
  } else if (path === '/protected.ts') {
    const isAllowed = req.headers['user-agent'] === 'TV' && req.headers.referer === 'http://a.b/'
    res.writeHead(isAllowed ? 200 : 403).end(video)
  } else if (path === '/protected.m3u8') {
    res.end(media('protected.ts'))
  } else if (path in pages) {
    res.end(pages[path])
  } else if (path !== '/silent.m3u8') {
    res.writeHead(404).end()
  }
})

let baseUrl = ''
beforeAll(async () => {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.closeAllConnections()
  server.close()
})

async function check(url: string, headers = {}) {
  const tester = new StreamTester({ options: { timeout: 1500 } })
  const stream = new Stream({
    channel: null,
    feed: null,
    title: 'Test',
    url: url.startsWith('/') ? baseUrl + url : url,
    quality: null,
    label: null,
    user_agent: null,
    referrer: null,
    ...headers
  })

  return (await tester.check(stream)).status
}

describe('StreamTester', () => {
  it.each([
    '/video.ts',
    '/live.ts',
    '/media.m3u8',
    '/master.m3u8',
    '/second-variant.m3u8',
    '/redirect.m3u8',
    '/manifest.mpd'
  ])('accepts %s', async path => {
    expect(await check(path)).toEqual({ ok: true, code: 'OK' })
  })

  it.each([
    ['/page.html', 'NO_VIDEO'],
    ['/empty.m3u8', 'NO_VIDEO'],
    ['/nothing.m3u8', 'NO_VIDEO'],
    ['/html-segment.m3u8', 'NO_VIDEO'],
    ['/missing-segment.m3u8', 'VIDEO_HTTP_404_NOT_FOUND'],
    ['/missing-variant.m3u8', 'VIDEO_HTTP_404_NOT_FOUND'],
    ['/missing-segment.mpd', 'VIDEO_HTTP_404_NOT_FOUND'],
    ['/missing.m3u8', 'HTTP_404_NOT_FOUND'],
    ['/silent.m3u8', 'TIMEOUT'],
    ['rtmp://127.0.0.1/live', 'UNSUPPORTED_PROTOCOL']
  ])('rejects %s with %s', async (path, code) => {
    expect(await check(path)).toEqual({ ok: false, code })
  })

  it('sends the headers of the stream with every request', async () => {
    const headers = { user_agent: 'TV', referrer: 'http://a.b/' }

    expect((await check('/protected.m3u8', headers)).code).toBe('OK')
    expect((await check('/protected.m3u8')).code).toBe('VIDEO_HTTP_403_FORBIDDEN')
  })
})
