import { Collection } from '@freearhey/core'
import { GH_PAGES_URL } from '../constants'
import { List, ListItem } from './list'
import * as sdk from '@iptv-org/sdk'
import { data } from '../api'

export class RegionsList extends List {
  constructor() {
    super({
      buildItems(locale, findLogItem) {
        const items = new Collection<ListItem>()

        data.regions.forEach((region: sdk.Models.Region) => {
          const logItem = findLogItem('regions', `regions/${region.code.toLowerCase()}.m3u`)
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

        return items
      }
    })
  }
}
