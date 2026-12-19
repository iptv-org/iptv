import { BaseGenerator, type BaseGeneratorProps } from './baseGenerator'
import { Storage } from '@freearhey/storage-js'
import { PUBLIC_DIR, EOL } from '../constants'
import { Stream, Playlist } from '../models'
import { Collection } from '@freearhey/core'
import { Generator } from './generator'
import * as sdk from '@iptv-org/sdk'

type CitiesGeneratorProps = BaseGeneratorProps & {
  cities: Collection<sdk.Models.City>
}

export class CitiesGenerator extends BaseGenerator implements Generator {
  cities: Collection<sdk.Models.City>

  constructor({ streams, cities, logFile, locale }: CitiesGeneratorProps) {
    super()

    this.streams = streams.clone()
    this.cities = cities
    this.storage = new Storage(PUBLIC_DIR)
    this.logFile = logFile
    this.locale = locale
  }

  async generate(): Promise<void> {
    const streams = this.streams.filter((stream: Stream) => stream.isSFW())

    const streamsGroupedByCityCode = {}
    streams.forEach((stream: Stream) => {
      stream.getBroadcastCities().forEach((city: sdk.Models.City) => {
        if (streamsGroupedByCityCode[city.code]) {
          streamsGroupedByCityCode[city.code].add(stream)
        } else {
          streamsGroupedByCityCode[city.code] = new Collection<Stream>([stream])
        }
      })
    })

    for (const cityCode in streamsGroupedByCityCode) {
      const cityStreams = streamsGroupedByCityCode[cityCode]

      const playlist = new Playlist(cityStreams, { public: true, raw: false })
      const filepath = this.getFilepath(`cities/${cityCode.toLowerCase()}.m3u`)
      await this.storage.save(filepath, playlist.toString())
      this.logFile.append(
        JSON.stringify({
          locale: this.locale,
          namespace: 'cities',
          filepath,
          count: playlist.streams.count()
        }) + EOL
      )
    }
  }
}
