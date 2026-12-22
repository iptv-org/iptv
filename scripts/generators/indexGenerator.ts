import { BaseGenerator, BaseGeneratorProps } from './baseGenerator'
import { Storage } from '@freearhey/storage-js'
import { PUBLIC_DIR, EOL } from '../constants'
import { Stream, Playlist } from '../models'
import { Generator } from './generator'

type IndexGeneratorProps = BaseGeneratorProps

export class IndexGenerator extends BaseGenerator implements Generator {
  constructor({ streams, logFile, locale }: IndexGeneratorProps) {
    super()

    this.streams = streams.clone()
    this.storage = new Storage(PUBLIC_DIR)
    this.logFile = logFile
    this.locale = locale
  }

  async generate(): Promise<void> {
    const sfwStreams = this.streams
      .filter((stream: Stream) => stream.isSFW())
      .map((stream: Stream) => {
        const groupTitle = stream
          .getCategories()
          .map(category => category.name)
          .sort()
          .join(';')
        if (groupTitle) stream.groupTitle = groupTitle

        return stream
      })

    const playlist = new Playlist(sfwStreams, { public: true, raw: false })
    const filepath = this.getFilepath('index.m3u')
    await this.storage.save(filepath, playlist.toString())
    this.logFile.append(
      JSON.stringify({
        locale: this.locale,
        namespace: 'main',
        isIndex: true,
        filepath,
        count: playlist.streams.count()
      }) + EOL
    )
  }
}
