import { LOGS_DIR, GH_PAGES_URL } from '../constants'
import { Storage, File } from '@freearhey/storage-js'
import { LogParser, LogItem } from '../core'
import { Collection } from '@freearhey/core'
import { List, ListItem } from './list'
import * as sdk from '@iptv-org/sdk'
import { data } from '../api'

export class LanguagesTable implements List {
  async create(locale: string) {
    const parser = new LogParser()
    const logsStorage = new Storage(LOGS_DIR)
    const generatorsLog = await logsStorage.load('generators.log')

    const localePath = locale === 'en' ? '' : `/locales/${locale}`

    let items = new Collection<ListItem>()
    parser
      .parse(generatorsLog)
      .filter((logItem: LogItem) => logItem.namespace === 'languages' && !logItem.locale)
      .forEach((logItem: LogItem) => {
        if (logItem.filepath.includes('undefined')) {
          items.add({
            index: 'ZZ',
            name: data.i18n.t('Undefined', { lng: locale }),
            count: logItem.count,
            link: `<code>${GH_PAGES_URL}${localePath}/${logItem.filepath}</code>`
          })

          return
        }

        const file = new File(logItem.filepath)
        const languageCode = file.name()
        const language: sdk.Models.Language | undefined = data.languagesKeyByCode.get(languageCode)

        if (!language) return

        const languageName = data.i18n.t(`languages:${language.code}/name`, { lng: locale })

        items.add({
          index: languageName,
          name: languageName,
          count: logItem.count,
          link: `<code>${GH_PAGES_URL}${localePath}/${logItem.filepath}</code>`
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
