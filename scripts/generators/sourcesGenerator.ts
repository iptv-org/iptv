import { BaseGenerator, BaseGeneratorProps } from './baseGenerator'
import { Collection, Dictionary } from '@freearhey/core'
import { Storage, File } from '@freearhey/storage-js'
import { PUBLIC_DIR, EOL } from '../constants'
import { Stream, Playlist } from '../models'
import { Generator } from './generator'

type SourcesGeneratorProps = BaseGeneratorProps

export class SourcesGenerator extends BaseGenerator implements Generator {
  streams: Collection<Stream>
  storage: Storage
  logFile: File

  constructor({ streams, logFile, locale }: SourcesGeneratorProps) {
    super()

    this.streams = streams.clone()
    this.storage = new Storage(PUBLIC_DIR)
    this.logFile = logFile
    this.locale = locale
  }

  async generate() {
    const files: Dictionary<Stream[]> = this.streams
      .filter((stream: Stream) => stream.isSFW())
      .groupBy((stream: Stream) => stream.getFilename())

    for (const filename of files.keys()) {
      if (!filename) continue

      const streams = new Collection<Stream>(files.get(filename)).map((stream: Stream) => {
        const groupTitle = stream
          .getCategories()
          .map(category => category.name)
          .sort()
          .join(';')
        if (groupTitle) stream.groupTitle = groupTitle

        return stream
      })
      const playlist = new Playlist(streams, { public: true, raw: false })
      const filepath = this.getFilepath(`sources/${filename}`)
      await this.storage.save(filepath, playlist.toString())
      this.logFile.append(
        JSON.stringify({
          locale: this.locale,
          namespace: 'sources',
          filepath,
          count: playlist.streams.count()
        }) + EOL
      )
    }
  }
}
