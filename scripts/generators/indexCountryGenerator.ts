import { BaseGenerator, BaseGeneratorProps } from './baseGenerator'
import { Storage } from '@freearhey/storage-js'
import { PUBLIC_DIR, EOL } from '../constants'
import { Stream, Playlist } from '../models'
import { Collection } from '@freearhey/core'
import { Generator } from './generator'
import * as sdk from '@iptv-org/sdk'

type IndexCountryGeneratorProps = BaseGeneratorProps

export class IndexCountryGenerator extends BaseGenerator implements Generator {
  constructor({ streams, logFile, locale }: IndexCountryGeneratorProps) {
    super()

    this.streams = streams.clone()
    this.storage = new Storage(PUBLIC_DIR)
    this.logFile = logFile
    this.locale = locale
  }

  async generate(): Promise<void> {
    let groupedStreams = new Collection<Stream>()

    this.streams
      .filter((stream: Stream) => stream.isSFW())
      .forEach((stream: Stream) => {
        const broadcastAreaCountries = stream.getBroadcastCountries()

        if (stream.getBroadcastAreaCodes().isEmpty()) {
          const streamClone = stream.clone()
          streamClone.groupTitle = 'Undefined'
          groupedStreams.add(streamClone)
          return
        }

        broadcastAreaCountries.forEach((country: sdk.Models.Country) => {
          const streamClone = stream.clone()
          streamClone.groupTitle = country.name
          groupedStreams.add(streamClone)
        })

        if (stream.isInternational()) {
          const streamClone = stream.clone()
          streamClone.groupTitle = 'International'
          groupedStreams.add(streamClone)
        }
      })

    groupedStreams = groupedStreams.sortBy((stream: Stream) => {
      if (stream.groupTitle === 'International') return 'ZZ'
      if (stream.groupTitle === 'Undefined') return 'ZZZ'

      return stream.groupTitle
    })

    const playlist = new Playlist(groupedStreams, { public: true, raw: false })
    const filepath = this.getFilepath('index.country.m3u')
    await this.storage.save(filepath, playlist.toString())
    this.logFile.append(
      JSON.stringify({
        locale: this.locale,
        namespace: 'countries',
        isIndex: true,
        filepath,
        count: playlist.streams.count()
      }) + EOL
    )
  }
}
