import { BaseGenerator, BaseGeneratorProps } from './baseGenerator'
import { Storage } from '@freearhey/storage-js'
import { PUBLIC_DIR, EOL } from '../constants'
import { Playlist, Stream } from '../models'
import { Collection } from '@freearhey/core'
import { Generator } from './generator'
import * as sdk from '@iptv-org/sdk'

type RegionsGeneratorProps = BaseGeneratorProps & {
  regions: Collection<sdk.Models.Region>
}

export class RegionsGenerator extends BaseGenerator implements Generator {
  regions: Collection<sdk.Models.Region>

  constructor({ streams, regions, logFile, locale }: RegionsGeneratorProps) {
    super()

    this.streams = streams.clone()
    this.regions = regions
    this.storage = new Storage(PUBLIC_DIR)
    this.logFile = logFile
    this.locale = locale
  }

  async generate(): Promise<void> {
    const streams = this.streams.filter((stream: Stream) => stream.isSFW())

    const streamsGroupedByRegionCode = {}
    streams.forEach((stream: Stream) => {
      stream.getBroadcastRegions().forEach((region: sdk.Models.Region) => {
        if (streamsGroupedByRegionCode[region.code]) {
          streamsGroupedByRegionCode[region.code].add(stream)
        } else {
          streamsGroupedByRegionCode[region.code] = new Collection<Stream>([stream])
        }
      })
    })

    for (const regionCode in streamsGroupedByRegionCode) {
      const regionStreams = streamsGroupedByRegionCode[regionCode]

      const playlist = new Playlist(regionStreams, { public: true, raw: false })
      const filepath = this.getFilepath(`regions/${regionCode.toLowerCase()}.m3u`)
      await this.storage.save(filepath, playlist.toString())
      this.logFile.append(
        JSON.stringify({
          locale: this.locale,
          namespace: 'regions',
          filepath,
          count: playlist.streams.count()
        }) + EOL
      )
    }
  }
}
