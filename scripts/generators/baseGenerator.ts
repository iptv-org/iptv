import { Storage, File } from '@freearhey/storage-js'
import { Collection } from '@freearhey/core'
import { Stream } from '../models'

export type BaseGeneratorProps = {
  streams: Collection<Stream>
  logFile: File
  locale?: string
}

export class BaseGenerator {
  streams: Collection<Stream>
  storage: Storage
  logFile: File
  locale?: string

  getFilepath(relativePath: string): string {
    return this.locale ? `locales/${this.locale}/${relativePath}` : relativePath
  }
}
