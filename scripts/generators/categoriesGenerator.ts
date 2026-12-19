import { BaseGenerator, type BaseGeneratorProps } from './baseGenerator'
import { Generator } from './generator'
import { Storage } from '@freearhey/storage-js'
import { PUBLIC_DIR, EOL } from '../constants'
import { Collection } from '@freearhey/core'
import { Stream, Playlist } from '../models'
import * as sdk from '@iptv-org/sdk'

type CategoriesGeneratorProps = BaseGeneratorProps & {
  categories: Collection<sdk.Models.Category>
}

export class CategoriesGenerator extends BaseGenerator implements Generator {
  categories: Collection<sdk.Models.Category>

  constructor({ streams, categories, logFile, locale }: CategoriesGeneratorProps) {
    super()

    this.streams = streams.clone()
    this.categories = categories
    this.storage = new Storage(PUBLIC_DIR)
    this.logFile = logFile
    this.locale = locale
  }

  async generate() {
    const streams = this.streams.filter((stream: Stream) => stream.isSFW())

    for (const category of this.categories.all()) {
      const categoryStreams = streams
        .filter((stream: Stream) => stream.hasCategory(category))
        .map((stream: Stream) => {
          const groupTitle = stream
            .getCategories()
            .map(category => category.name)
            .sort()
            .join(';')
          if (groupTitle) stream.groupTitle = groupTitle

          return stream
        })

      const playlist = new Playlist(categoryStreams, { public: true, raw: false })
      const filepath = this.getFilepath(`categories/${category.id}.m3u`)
      await this.storage.save(filepath, playlist.toString())
      this.logFile.append(
        JSON.stringify({
          locale: this.locale,
          namespace: 'categories',
          filepath,
          count: playlist.streams.count()
        }) + EOL
      )
    }

    const undefinedStreams = streams.filter((stream: Stream) => stream.getCategories().isEmpty())
    const playlist = new Playlist(undefinedStreams, { public: true, raw: false })
    const filepath = this.getFilepath('categories/undefined.m3u')
    await this.storage.save(filepath, playlist.toString())
    this.logFile.append(
      JSON.stringify({
        locale: this.locale,
        namespace: 'categories',
        filepath,
        count: playlist.streams.count()
      }) + EOL
    )
  }
}
