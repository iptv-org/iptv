import { BaseGenerator, BaseGeneratorProps } from './baseGenerator'
import { Storage } from '@freearhey/storage-js'
import { PUBLIC_DIR, EOL } from '../constants'
import { Stream, Playlist } from '../models'
import { Collection } from '@freearhey/core'
import { Generator } from './generator'
import * as sdk from '@iptv-org/sdk'

type SubdivisionsGeneratorProps = BaseGeneratorProps & {
  subdivisions: Collection<sdk.Models.Subdivision>
}

export class SubdivisionsGenerator extends BaseGenerator implements Generator {
  subdivisions: Collection<sdk.Models.Subdivision>

  constructor({ streams, subdivisions, logFile, locale }: SubdivisionsGeneratorProps) {
    super()

    this.streams = streams.clone()
    this.subdivisions = subdivisions
    this.storage = new Storage(PUBLIC_DIR)
    this.logFile = logFile
    this.locale = locale
  }

  async generate(): Promise<void> {
    const streams = this.streams.filter((stream: Stream) => stream.isSFW())

    const streamsGroupedBySubdivisionCode = {}
    streams.forEach((stream: Stream) => {
      stream.getBroadcastSubdivisions().forEach((subdivision: sdk.Models.Subdivision) => {
        if (streamsGroupedBySubdivisionCode[subdivision.code]) {
          streamsGroupedBySubdivisionCode[subdivision.code].add(stream)
        } else {
          streamsGroupedBySubdivisionCode[subdivision.code] = new Collection<Stream>([stream])
        }
      })
    })

    for (const subdivisionCode in streamsGroupedBySubdivisionCode) {
      const subdivisionStreams = streamsGroupedBySubdivisionCode[subdivisionCode]

      const playlist = new Playlist(subdivisionStreams, { public: true, raw: false })
      const filepath = this.getFilepath(`subdivisions/${subdivisionCode.toLowerCase()}.m3u`)
      await this.storage.save(filepath, playlist.toString())
      this.logFile.append(
        JSON.stringify({
          locale: this.locale,
          namespace: 'subdivisions',
          filepath,
          count: playlist.streams.count()
        }) + EOL
      )
    }
  }
}
