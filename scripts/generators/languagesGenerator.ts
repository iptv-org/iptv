import { BaseGenerator, BaseGeneratorProps } from './baseGenerator'
import { Storage } from '@freearhey/storage-js'
import { PUBLIC_DIR, EOL } from '../constants'
import { Playlist, Stream } from '../models'
import { Collection } from '@freearhey/core'
import { Generator } from './generator'
import * as sdk from '@iptv-org/sdk'

type LanguagesGeneratorProps = BaseGeneratorProps

export class LanguagesGenerator extends BaseGenerator implements Generator {
  constructor({ streams, logFile, locale }: LanguagesGeneratorProps) {
    super()

    this.streams = streams.clone()
    this.storage = new Storage(PUBLIC_DIR)
    this.logFile = logFile
    this.locale = locale
  }

  async generate(): Promise<void> {
    const streams: Collection<Stream> = this.streams.filter((stream: Stream) => stream.isSFW())

    const languages = new Collection<sdk.Models.Language>()
    streams.forEach((stream: Stream) => {
      stream.getLanguages().forEach((language: sdk.Models.Language) => {
        languages.add(language)
      })
    })

    languages
      .filter(Boolean)
      .uniqBy((language: sdk.Models.Language) => language.code)
      .sortBy((language: sdk.Models.Language) => language.name)
      .forEach(async (language: sdk.Models.Language) => {
        const languageStreams = streams.filter((stream: Stream) => stream.hasLanguage(language))

        if (languageStreams.isEmpty()) return

        const playlist = new Playlist(languageStreams, { public: true, raw: false })
        const filepath = this.getFilepath(`languages/${language.code}.m3u`)
        await this.storage.save(filepath, playlist.toString())
        this.logFile.append(
          JSON.stringify({
            locale: this.locale,
            namespace: 'languages',
            filepath,
            count: playlist.streams.count()
          }) + EOL
        )
      })

    const undefinedStreams = streams.filter((stream: Stream) => stream.getLanguages().isEmpty())
    if (undefinedStreams.isEmpty()) return

    const playlist = new Playlist(undefinedStreams, { public: true, raw: false })
    const filepath = this.getFilepath('languages/undefined.m3u')
    await this.storage.save(filepath, playlist.toString())
    this.logFile.append(
      JSON.stringify({
        locale: this.locale,
        namespace: 'languages',
        filepath,
        count: playlist.streams.count()
      }) + EOL
    )
  }
}
