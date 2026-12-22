import { LOGS_DIR, GH_PAGES_URL } from '../constants'
import { Storage, File } from '@freearhey/storage-js'
import { LogParser, LogItem } from '../core'
import { Collection } from '@freearhey/core'
import { List, ListItem } from './list'
import * as sdk from '@iptv-org/sdk'
import { data } from '../api'

export class CategoriesTable implements List {
  async create(locale: string = 'en'): Promise<string> {
    const parser = new LogParser()
    const logsStorage = new Storage(LOGS_DIR)
    const generatorsLog = await logsStorage.load('generators.log')
    const parsed = parser.parse(generatorsLog)

    const rootCategories = parsed.filter(
      (logItem: LogItem) =>
        logItem.namespace === 'categories' && !logItem.locale && !logItem.isIndex
    )
    const localeCategories =
      locale === 'en'
        ? []
        : parsed.filter(
            (logItem: LogItem) =>
              logItem.namespace === 'categories' && logItem.locale === locale && !logItem.isIndex
          )

    let items = new Collection<ListItem>()
    rootCategories.forEach((rootItem: LogItem) => {
      const targetItem =
        localeCategories.find((item: LogItem) => item.filepath.endsWith(`/${rootItem.filepath}`)) ||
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
      const categoryId = file.name()
      const category: sdk.Models.Category | undefined = data.categoriesKeyById.get(categoryId)

      if (!category) return

      const categoryName = data.i18n.t(`categories:${category.id}/name`, {
        lng: locale,
        defaultValue: category.name
      })

      items.add({
        index: categoryName,
        name: categoryName,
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
