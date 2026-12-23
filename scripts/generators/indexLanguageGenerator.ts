import { BaseGenerator, BaseGeneratorProps } from './baseGenerator'
import { Storage } from '@freearhey/storage-js'
import { PUBLIC_DIR, EOL } from '../constants'
import { Stream, Playlist } from '../models'
import { Collection } from '@freearhey/core'
import { Generator } from './generator'
import * as sdk from '@iptv-org/sdk'

type IndexLanguageGeneratorProps = BaseGeneratorProps

export class IndexLanguageGenerator extends BaseGenerator implements Generator {
  constructor({ streams, logFile, locale }: IndexLanguageGeneratorProps) {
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
        const streamLanguages = stream.getLanguages()
        if (streamLanguages.isEmpty()) {
          const streamClone = stream.clone()
          streamClone.groupTitle = 'Undefined'
          groupedStreams.add(streamClone)
          return
        }

        streamLanguages.forEach((language: sdk.Models.Language) => {
          const streamClone = stream.clone()
          streamClone.groupTitle = language.name
          groupedStreams.add(streamClone)
        })
      })

    groupedStreams = groupedStreams.sortBy((stream: Stream) => {
      if (stream.groupTitle === 'Undefined') return 'ZZ'
      return stream.groupTitle
    })

    const playlist = new Playlist(groupedStreams, { public: true, raw: false })
    const filepath = this.getFilepath('index.language.m3u')
    await this.storage.save(filepath, playlist.toString())
    this.logFile.append(
      JSON.stringify({
        locale: this.locale,
        namespace: 'languages',
        isIndex: true,
        filepath,
        count: playlist.streams.count()
      }) + EOL
    )
  }
}
