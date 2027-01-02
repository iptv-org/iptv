import { Collection } from '@freearhey/core'
import { GH_PAGES_URL } from '../constants'
import { List, ListItem } from './list'
import * as sdk from '@iptv-org/sdk'
import { data } from '../api'

export class CountriesList extends List {
  constructor() {
    super({
      buildItems(locale, findLogItem) {
        const items = new Collection<ListItem>()

        const subdivisionsByCountry = data.subdivisions.groupBy(
          (subdivision: sdk.Models.Subdivision) => subdivision.country
        )
        const citiesByCountry = data.cities.groupBy((city: sdk.Models.City) => city.country)

        data.countries.forEach((country: sdk.Models.Country) => {
          const countryCode = country.code
          const countryName = data.i18n.t(`countries:${countryCode}/name`, {
            lng: locale,
            defaultValue: country.name
          })
          const countryRelPath = `countries/${countryCode.toLowerCase()}.m3u`
          const countriesLogItem = findLogItem('countries', countryRelPath)

          const countryItem: ListItem = {
            index: countryName,
            count: countriesLogItem ? countriesLogItem.count : 0,
            link: `${GH_PAGES_URL}/${countriesLogItem ? countriesLogItem.filepath : countryRelPath}`,
            name: `${country.flag} ${countryName}`,
            children: new Collection<ListItem>()
          }

          const countrySubdivisions = subdivisionsByCountry.get(countryCode) || []
          const countryCities = citiesByCountry.get(countryCode) || []

          if (countrySubdivisions.length > 0) {
            countrySubdivisions.forEach((subdivision: sdk.Models.Subdivision) => {
              const subdivisionCode = subdivision.code
              const subdivisionName = data.i18n.t(`subdivisions:${subdivisionCode}/name`, {
                lng: locale,
                defaultValue: subdivision.name
              })
              const subdivisionRelPath = `subdivisions/${subdivisionCode.toLowerCase()}.m3u`
              const subdivisionsLogItem = findLogItem('subdivisions', subdivisionRelPath)

              const subdivisionItem: ListItem = {
                index: subdivisionName,
                name: subdivisionName,
                count: subdivisionsLogItem ? subdivisionsLogItem.count : 0,
                link: `${GH_PAGES_URL}/${
                  subdivisionsLogItem ? subdivisionsLogItem.filepath : subdivisionRelPath
                }`,
                children: new Collection<ListItem>()
              }

              countryCities.forEach((city: sdk.Models.City) => {
                if (city.subdivision !== subdivisionCode) return
                const citiesLogItem = findLogItem('cities', `cities/${city.code.toLowerCase()}.m3u`)
                if (!citiesLogItem) return

                const cityName = data.i18n.t(`cities:${city.code}/name`, {
                  lng: locale,
                  defaultValue: city.name
                })

                subdivisionItem.children!.add({
                  index: cityName,
                  name: cityName,
                  count: citiesLogItem.count,
                  link: `${GH_PAGES_URL}/${citiesLogItem.filepath}`
                })
              })

              if (subdivisionItem.count > 0 || subdivisionItem.children!.isNotEmpty()) {
                countryItem.children!.add(subdivisionItem)
              }
            })
          } else if (countryCities.length > 0) {
            countryCities.forEach((city: sdk.Models.City) => {
              const citiesLogItem = findLogItem('cities', `cities/${city.code.toLowerCase()}.m3u`)
              if (!citiesLogItem) return

              const cityName = data.i18n.t(`cities:${city.code}/name`, {
                lng: locale,
                defaultValue: city.name
              })

              countryItem.children!.add({
                index: cityName,
                name: cityName,
                count: citiesLogItem.count,
                link: `${GH_PAGES_URL}/${citiesLogItem.filepath}`
              })
            })
          }

          if (countryItem.count > 0 || countryItem.children!.isNotEmpty()) {
            items.add(countryItem)
          }
        })

        const internationalLogItem = findLogItem('countries', 'countries/int.m3u')
        if (internationalLogItem) {
          const intlLabel = data.i18n.t('iptv:International', {
            lng: locale,
            defaultValue: 'International'
          })
          items.add({
            index: 'ZZ',
            name: `🌐 ${intlLabel}`,
            count: internationalLogItem.count,
            link: `${GH_PAGES_URL}/${internationalLogItem.filepath}`
          })
        }

        const undefinedLogItem = findLogItem('countries', 'countries/undefined.m3u')
        if (undefinedLogItem) {
          const undefinedLabel = data.i18n.t('iptv:Undefined', {
            lng: locale,
            defaultValue: 'Undefined'
          })
          items.add({
            index: 'ZZZ',
            name: undefinedLabel,
            count: undefinedLogItem.count,
            link: `${GH_PAGES_URL}/${undefinedLogItem.filepath}`
          })
        }

        return items
      }
    })
  }
}
