import { BaseGenerator, type BaseGeneratorProps } from './baseGenerator'
import { Storage } from '@freearhey/storage-js'
import { PUBLIC_DIR, EOL } from '../constants'
import { Stream, Playlist } from '../models'
import { Collection } from '@freearhey/core'
import { Generator } from './generator'
import * as sdk from '@iptv-org/sdk'

type CountriesGeneratorProps = BaseGeneratorProps & {
  countries: Collection<sdk.Models.Country>
}

export class CountriesGenerator extends BaseGenerator implements Generator {
  countries: Collection<sdk.Models.Country>

  constructor({ streams, countries, logFile, locale }: CountriesGeneratorProps) {
    super()

    this.streams = streams.clone()
    this.countries = countries
    this.storage = new Storage(PUBLIC_DIR)
    this.logFile = logFile
    this.locale = locale
  }

  async generate(): Promise<void> {
    const streams = this.streams.filter((stream: Stream) => stream.isSFW())

    const streamsGroupedByCountryCode = {}
    streams.forEach((stream: Stream) => {
      stream.getBroadcastCountries().forEach((country: sdk.Models.Country) => {
        if (streamsGroupedByCountryCode[country.code]) {
          streamsGroupedByCountryCode[country.code].add(stream)
        } else {
          streamsGroupedByCountryCode[country.code] = new Collection<Stream>([stream])
        }
      })
    })

    for (const countryCode in streamsGroupedByCountryCode) {
      const countryStreams = streamsGroupedByCountryCode[countryCode]

      const playlist = new Playlist(countryStreams, { public: true, raw: false })
      const filepath = this.getFilepath(`countries/${countryCode.toLowerCase()}.m3u`)
      await this.storage.save(filepath, playlist.toString())
      this.logFile.append(
        JSON.stringify({
          locale: this.locale,
          namespace: 'countries',
          filepath,
          count: playlist.streams.count()
        }) + EOL
      )
    }

    const internationalStreams = streams.filter((stream: Stream) => stream.isInternational())
    const internationalPlaylist = new Playlist(internationalStreams, {
      public: true,
      displayUniqueName: true
    })
    const internationalFilepath = this.getFilepath('countries/int.m3u')
    await this.storage.save(internationalFilepath, internationalPlaylist.toString())
    this.logFile.append(
      JSON.stringify({
        locale: this.locale,
        namespace: 'countries',
        filepath: internationalFilepath,
        count: internationalPlaylist.streams.count()
      }) + EOL
    )

    const undefinedStreams = streams.filter((stream: Stream) =>
      stream.getBroadcastAreaCodes().isEmpty()
    )
    const undefinedPlaylist = new Playlist(undefinedStreams, { public: true, raw: false })
    const undefinedFilepath = this.getFilepath('countries/undefined.m3u')
    await this.storage.save(undefinedFilepath, undefinedPlaylist.toString())
    this.logFile.append(
      JSON.stringify({
        locale: this.locale,
        namespace: 'countries',
        filepath: undefinedFilepath,
        count: undefinedPlaylist.streams.count()
      }) + EOL
    )
  }
}
