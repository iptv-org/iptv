import { Storage } from '@freearhey/storage-js'
import { LogParser, LogItem } from '../core'
import { Collection } from '@freearhey/core'
import { LOGS_DIR } from '../constants'

export type ListItem = {
  index: string
  name: string
  count: number
  link: string
  children?: Collection<ListItem>
}

export type LogItemFinder = (namespace: string, relFilepath: string) => LogItem | undefined

export type ListOptions = {
  buildItems: (locale: string, findLogItem: LogItemFinder) => Collection<ListItem>
}

export class List {
  private options: ListOptions

  constructor(options: ListOptions) {
    this.options = options
  }

  async create(locale: string = 'en'): Promise<string> {
    const parser = new LogParser()
    const logsStorage = new Storage(LOGS_DIR)
    const generatorsLog = await logsStorage.load('generators.log')
    const parsed = parser.parse(generatorsLog)

    const findLogItem: LogItemFinder = (namespace: string, relFilepath: string) => {
      if (locale !== 'en') {
        const localized = parsed.find(
          (logItem: LogItem) =>
            logItem.namespace === namespace &&
            logItem.locale === locale &&
            logItem.filepath.endsWith(`/${relFilepath}`) &&
            !logItem.isIndex
        )
        if (localized) return localized
      }

      return parsed.find(
        (logItem: LogItem) =>
          logItem.namespace === namespace &&
          !logItem.locale &&
          logItem.filepath === relFilepath &&
          !logItem.isIndex
      )
    }

    const renderItems = (items: Collection<ListItem>, depth: number = 0): string[] => {
      const sorted = items.sortBy((item: ListItem) => item.index)

      const indent = '  '.repeat(depth)
      const lines: string[] = []

      sorted.forEach((item: ListItem) => {
        lines.push(`${indent}- ${item.name} <code>${item.link}</code>`)
        if (item.children && item.children.isNotEmpty()) {
          lines.push(...renderItems(item.children, depth + 1))
        }
      })

      return lines
    }

    const items = this.options.buildItems(locale, findLogItem)
    return renderItems(items).join('\r\n')
  }
}
