import { LOGS_DIR, GH_PAGES_URL } from '../constants'
import { Storage } from '@freearhey/storage-js'
import { LogParser, LogItem } from '../core'
import { Collection } from '@freearhey/core'
import { List, ListItem } from './list'
import * as sdk from '@iptv-org/sdk'
import { data } from '../api'

export class RegionsList implements List {
  async create(locale: string = 'en'): Promise<string> {
    const parser = new LogParser()
    const logsStorage = new Storage(LOGS_DIR)
    const generatorsLog = await logsStorage.load('generators.log')
    const parsed = parser.parse(generatorsLog)

    const localePath = locale === 'en' ? '' : `/locales/${locale}`
    const baseUrl = `${GH_PAGES_URL}${localePath}`

    const logRegions = parsed.filter(
      (logItem: LogItem) => logItem.namespace === 'regions' && !logItem.locale
    )

    let items = new Collection<ListItem>()
    data.regions.forEach((region: sdk.Models.Region) => {
      const logItem = logRegions.find(
        (logItem: LogItem) => logItem.filepath === `regions/${region.code.toLowerCase()}.m3u`
      )

      if (!logItem) return

      const regionName = data.i18n.t(`regions:${region.code}/name`, {
        lng: locale,
        defaultValue: region.name
      })

      items.add({
        name: regionName,
        count: logItem.count,
        link: `${baseUrl}/${logItem.filepath}`
      })
    })

    items = items.sortBy((item: ListItem) => item.name)

    return items.map((item: ListItem) => `- ${item.name} <code>${item.link}</code>`).join('\r\n')
  }
}
