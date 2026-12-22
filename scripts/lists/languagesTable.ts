import { LOGS_DIR, GH_PAGES_URL } from '../constants'
import { Storage, File } from '@freearhey/storage-js'
import { LogParser, LogItem } from '../core'
import { Collection } from '@freearhey/core'
import { List, ListItem } from './list'
import * as sdk from '@iptv-org/sdk'
import { data } from '../api'

export class LanguagesTable implements List {
  async create(locale: string = 'en') {
    const parser = new LogParser()
    const logsStorage = new Storage(LOGS_DIR)
    const generatorsLog = await logsStorage.load('generators.log')
    const parsed = parser.parse(generatorsLog)

    const rootLanguages = parsed.filter(
      (logItem: LogItem) => logItem.namespace === 'languages' && !logItem.locale && !logItem.isIndex
    )
    const localeLanguages =
      locale === 'en'
        ? []
        : parsed.filter(
            (logItem: LogItem) =>
              logItem.namespace === 'languages' && logItem.locale === locale && !logItem.isIndex
          )

    let items = new Collection<ListItem>()
    rootLanguages.forEach((rootItem: LogItem) => {
      const targetItem =
        localeLanguages.find((item: LogItem) => item.filepath.endsWith(`/${rootItem.filepath}`)) ||
        rootItem

      if (rootItem.filepath.includes('undefined')) {
        items.add({
          index: 'ZZ',
          name: data.i18n.t('Undefined', { lng: locale }),
          count: targetItem.count,
          link: `<code>${GH_PAGES_URL}/${targetItem.filepath}</code>`
        })

        return
      }

      const file = new File(rootItem.filepath)
      const languageCode = file.name()
      const language: sdk.Models.Language | undefined = data.languagesKeyByCode.get(languageCode)

      if (!language) return

      const languageName = data.i18n.t(`languages:${language.code}/name`, {
        lng: locale,
        defaultValue: language.name
      })

      items.add({
        index: languageName,
        name: languageName,
        count: targetItem.count,
        link: `<code>${GH_PAGES_URL}/${targetItem.filepath}</code>`
      })
    })

    items = items.sortBy((item: ListItem) => item.index)

    const output: string[] = []
    items.forEach((item: ListItem) => {
      output.push(
        `<tr><td>${item.name}</td><td align="right">${item.count}</td><td nowrap>${item.link}</td></tr>`
      )
    })

    return output.join('\r\n')
  }
}
