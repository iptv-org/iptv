import { LOGS_DIR, GH_PAGES_URL } from '../constants'
import { Storage } from '@freearhey/storage-js'
import { Collection } from '@freearhey/core'
import { LogParser, LogItem } from '../core'
import { List, ListItem } from './list'
import * as sdk from '@iptv-org/sdk'
import { data } from '../api'

export class CountriesList implements List {
  async create(locale: string = 'en'): Promise<string> {
    const parser = new LogParser()
    const logsStorage = new Storage(LOGS_DIR)
    const generatorsLog = await logsStorage.load('generators.log')
    const parsed = parser.parse(generatorsLog)

    const localePath = locale === 'en' ? '' : `/locales/${locale}`
    const baseUrl = `${GH_PAGES_URL}${localePath}`

    const logCountries = parsed.filter(
      (logItem: LogItem) => logItem.namespace === 'countries' && !logItem.locale
    )
    const logSubdivisions = parsed.filter(
      (logItem: LogItem) => logItem.namespace === 'subdivisions' && !logItem.locale
    )
    const logCities = parsed.filter(
      (logItem: LogItem) => logItem.namespace === 'cities' && !logItem.locale
    )

    let items = new Collection<ListItem>()
    data.countries.forEach((country: sdk.Models.Country) => {
      const countryCode = country.code
      const countryName = data.i18n.t(`countries:${countryCode}/name`, {
        lng: locale,
        defaultValue: country.name
      })
      const countriesLogItem = logCountries.find(
        (logItem: LogItem) => logItem.filepath === `countries/${countryCode.toLowerCase()}.m3u`
      )

      const countryItem: ListItem = {
        index: countryName,
        count: 0,
        link: `${baseUrl}/countries/${countryCode.toLowerCase()}.m3u`,
        name: `${country.flag} ${countryName}`,
        children: new Collection<ListItem>()
      }

      if (countriesLogItem) {
        countryItem.count = countriesLogItem.count
      }

      const countrySubdivisions = data.subdivisions.filter(
        (subdivision: sdk.Models.Subdivision) => subdivision.country === countryCode
      )
      const countryCities = data.cities.filter(
        (city: sdk.Models.City) => city.country === countryCode
      )

      if (countrySubdivisions.isNotEmpty()) {
        countrySubdivisions.forEach((subdivision: sdk.Models.Subdivision) => {
          const subdivisionCode = subdivision.code
          const subdivisionName = data.i18n.t(`subdivisions:${subdivisionCode}/name`, {
            lng: locale,
            defaultValue: subdivision.name
          })
          const subdivisionsLogItem = logSubdivisions.find(
            (logItem: LogItem) =>
              logItem.filepath === `subdivisions/${subdivisionCode.toLowerCase()}.m3u`
          )

          const subdivisionItem: ListItem = {
            index: subdivisionName,
            name: subdivisionName,
            count: 0,
            link: `${baseUrl}/subdivisions/${subdivisionCode.toLowerCase()}.m3u`,
            children: new Collection<ListItem>()
          }

          if (subdivisionsLogItem) {
            subdivisionItem.count = subdivisionsLogItem.count
          }

          countryCities.forEach((city: sdk.Models.City) => {
            if (city.subdivision !== subdivisionCode) return
            const citiesLogItem = logCities.find(
              (logItem: LogItem) => logItem.filepath === `cities/${city.code.toLowerCase()}.m3u`
            )

            if (!citiesLogItem) return

            const cityName = data.i18n.t(`cities:${city.code}/name`, {
              lng: locale,
              defaultValue: city.name
            })

            subdivisionItem.children.add({
              index: cityName,
              name: cityName,
              count: citiesLogItem.count,
              link: `${baseUrl}/${citiesLogItem.filepath}`,
              children: new Collection<ListItem>()
            })
          })

          if (subdivisionItem.count > 0 || subdivisionItem.children.isNotEmpty()) {
            countryItem.children.add(subdivisionItem)
          }
        })
      } else if (countryCities.isNotEmpty()) {
        countryCities.forEach((city: sdk.Models.City) => {
          const citiesLogItem = logCities.find(
            (logItem: LogItem) => logItem.filepath === `cities/${city.code.toLowerCase()}.m3u`
          )

          if (!citiesLogItem) return

          const cityName = data.i18n.t(`cities:${city.code}/name`, {
            lng: locale,
            defaultValue: city.name
          })

          countryItem.children.add({
            index: cityName,
            name: cityName,
            count: citiesLogItem.count,
            link: `${baseUrl}/${citiesLogItem.filepath}`,
            children: new Collection<ListItem>()
          })
        })
      }

      if (countryItem.count > 0 || countryItem.children.isNotEmpty()) {
        items.add(countryItem)
      }
    })

    const internationalLogItem = logCountries.find(
      (logItem: LogItem) => logItem.filepath === 'countries/int.m3u'
    )

    if (internationalLogItem) {
      const intlLabel = data.i18n.t('International', { lng: locale, defaultValue: 'International' })
      items.add({
        index: 'ZZ',
        name: `🌐 ${intlLabel}`,
        count: internationalLogItem.count,
        link: `${baseUrl}/${internationalLogItem.filepath}`,
        children: new Collection<ListItem>()
      })
    }

    const undefinedLogItem = logCountries.find(
      (logItem: LogItem) => logItem.filepath === 'countries/undefined.m3u'
    )

    if (undefinedLogItem) {
      const undefinedLabel = data.i18n.t('Undefined', { lng: locale, defaultValue: 'Undefined' })
      items.add({
        index: 'ZZZ',
        name: undefinedLabel,
        count: undefinedLogItem.count,
        link: `${baseUrl}/${undefinedLogItem.filepath}`,
        children: new Collection<ListItem>()
      })
    }

    items = items.sortBy((item: ListItem) => item.index)

    return items
      .map((country: ListItem) => {
        let row = `- ${country.name} <code>${country.link}</code>`

        country.children
          .sortBy((sub: ListItem) => sub.index)
          .forEach((sub: ListItem) => {
            row += `\r\n  - ${sub.name} <code>${sub.link}</code>`

            sub.children
              .sortBy((city: ListItem) => city.index)
              .forEach((city: ListItem) => {
                row += `\r\n    - ${city.name} <code>${city.link}</code>`
              })
          })

        return row
      })
      .join('\r\n')
  }
}
