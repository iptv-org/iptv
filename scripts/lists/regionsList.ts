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

    const findLogItem = (relFilepath: string): LogItem | undefined => {
      if (locale !== 'en') {
        const localized = parsed.find(
          (logItem: LogItem) =>
            logItem.namespace === 'regions' &&
            logItem.locale === locale &&
            logItem.filepath.endsWith(`/${relFilepath}`) &&
            !logItem.isIndex
        )
        if (localized) return localized
      }

      return parsed.find(
        (logItem: LogItem) =>
          logItem.namespace === 'regions' &&
          !logItem.locale &&
          logItem.filepath === relFilepath &&
          !logItem.isIndex
      )
    }

    let items = new Collection<ListItem>()
    data.regions.forEach((region: sdk.Models.Region) => {
      const logItem = findLogItem(`regions/${region.code.toLowerCase()}.m3u`)

      if (!logItem) return

      const regionName = data.i18n.t(`regions:${region.code}/name`, {
        lng: locale,
        defaultValue: region.name
      })

      items.add({
        index: regionName,
        name: regionName,
        count: logItem.count,
        link: `${GH_PAGES_URL}/${logItem.filepath}`
      })
    })

    items = items.sortBy((item: ListItem) => item.index)

    return items.map((item: ListItem) => `- ${item.name} <code>${item.link}</code>`).join('\r\n')
  }
}
