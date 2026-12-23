import { LOGS_DIR, GH_PAGES_URL } from '../constants'
import { Storage, File } from '@freearhey/storage-js'
import { LogParser, LogItem } from '../core'
import { Collection } from '@freearhey/core'
import { data } from '../api'

export type TableRow = {
  index: string
  name: string
  count: number
  link: string
}

export type TableOptions = {
  namespace: string
  headerKey: string
  defaultHeader: string
  resolveName: (id: string, locale: string) => string | undefined
}

export class Table {
  private options: TableOptions

  constructor(options: TableOptions) {
    this.options = options
  }

  async create(locale: string = 'en'): Promise<string> {
    const parser = new LogParser()
    const logsStorage = new Storage(LOGS_DIR)
    const generatorsLog = await logsStorage.load('generators.log')
    const parsed = parser.parse(generatorsLog)

    const rootItems = parsed.filter(
      (logItem: LogItem) =>
        logItem.namespace === this.options.namespace && !logItem.locale && !logItem.isIndex
    )
    const localeItems =
      locale === 'en'
        ? []
        : parsed.filter(
            (logItem: LogItem) =>
              logItem.namespace === this.options.namespace &&
              logItem.locale === locale &&
              !logItem.isIndex
          )

    let items = new Collection<TableRow>()
    rootItems.forEach((rootItem: LogItem) => {
      const targetItem =
        localeItems.find((item: LogItem) => item.filepath.endsWith(`/${rootItem.filepath}`)) ||
        rootItem

      if (rootItem.filepath.includes('undefined')) {
        items.add({
          index: 'ZZ',
          name: data.i18n.t('iptv:Undefined', { lng: locale, defaultValue: 'Undefined' }),
          count: targetItem.count,
          link: `<code>${GH_PAGES_URL}/${targetItem.filepath}</code>`
        })

        return
      }

      const file = new File(rootItem.filepath)
      const id = file.name()
      const name = this.options.resolveName(id, locale)

      if (!name) return

      items.add({
        index: name,
        name,
        count: targetItem.count,
        link: `<code>${GH_PAGES_URL}/${targetItem.filepath}</code>`
      })
    })

    items = items.sortBy((item: TableRow) => item.index)

    const col1 = data.i18n.t(`iptv:${this.options.headerKey}`, {
      lng: locale,
      defaultValue: this.options.defaultHeader
    })
    const col2 = data.i18n.t('iptv:Channels', { lng: locale, defaultValue: 'Channels' })
    const col3 = data.i18n.t('iptv:Playlist', { lng: locale, defaultValue: 'Playlist' })

    const rows = items.map(
      (item: TableRow) =>
        `    <tr><td>${item.name}</td><td align="right">${item.count}</td><td nowrap>${item.link}</td></tr>`
    )

    return [
      '<table>',
      '  <thead>',
      `    <tr><th align="left">${col1}</th><th align="left">${col2}</th><th align="left">${col3}</th></tr>`,
      '  </thead>',
      '  <tbody>',
      ...rows.all(),
      '  </tbody>',
      '</table>'
    ].join('\r\n')
  }
}
