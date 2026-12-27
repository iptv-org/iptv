import { LOGS_DIR, PUBLIC_DIR, STREAMS_DIR } from '../../constants'
import { Storage, File } from '@freearhey/storage-js'
import { PlaylistParser } from '../../core'
import { loadData, data } from '../../api'
import { Logger } from '@freearhey/core'
import uniqueId from 'lodash.uniqueid'
import { Stream } from '../../models'
import * as sdk from '@iptv-org/sdk'
import path from 'node:path'
import {
  IndexCategoryGenerator,
  IndexLanguageGenerator,
  IndexCountryGenerator,
  SubdivisionsGenerator,
  CategoriesGenerator,
  CountriesGenerator,
  LanguagesGenerator,
  RegionsGenerator,
  SourcesGenerator,
  CitiesGenerator,
  IndexGenerator
} from '../../generators'

async function main() {
  const logger = new Logger()
  const logFile = new File('generators.log')

  logger.info('loading data from api...')
  await loadData()

  logger.info('loading streams...')
  const streamsStorage = new Storage(STREAMS_DIR)
  const parser = new PlaylistParser({
    storage: streamsStorage
  })
  const files = await streamsStorage.list('**/*.m3u')
  let streams = await parser.parse(files)
  streams = streams.map((stream: Stream) => {
    const streamId = stream.getId()
    if (!streamId) return stream
    const guides = data.guidesGroupedByStreamId.get(streamId) || []
    stream.setGuides(guides)
    return stream
  })
  const totalStreams = streams.count()
  logger.info(`found ${totalStreams} streams`)

  logger.info('copy internal playlist to raw/...')
  await Storage.copy(STREAMS_DIR, path.join(PUBLIC_DIR, 'raw'))

  logger.info('create unique names...')
  const channelCountries = new Map<string | undefined, Set<string | undefined>>()
  streams.forEach((stream: Stream) => {
    const channel = stream.getChannel()
    if (!channelCountries.has(channel?.name)) {
      channelCountries.set(channel?.name, new Set())
    }
    channelCountries.get(channel?.name)!.add(channel?.getCountry()?.name)
  })
  for (const stream of streams.all()) {
    const countries = channelCountries.get(stream.getChannel()?.name)
    stream.hasUniqueName = countries ? countries.size === 1 : false
  }

  logger.info('sorting streams...')
  streams = streams.sortBy(
    [
      (stream: Stream) => {
        const channel = stream.getChannel()
        return `${channel?.name} (${channel?.getCountry()?.name})`
      },
      (stream: Stream) => (stream.getFeed()?.is_main ? 1 : 0),
      (stream: Stream) => stream.getFeed()?.name,
      (stream: Stream) => (stream.isGeoBlocked ? -1 : 0),
      (stream: Stream) => (stream.isNot247 ? -1 : 0),
      (stream: Stream) => stream.getVerticalResolution()
    ],
    ['asc', 'desc', 'asc', 'desc', 'desc', 'desc']
  )

  logger.info('filtering streams...')
  streams = streams
    .filter((stream: Stream) => stream.hasChannel() && stream.hasFeed())
    .uniqBy((stream: Stream) => stream.getId() || uniqueId())

  const { categories, countries, subdivisions, cities, regions } = data

  logger.info('generating categories/...')
  await new CategoriesGenerator({ categories, streams, logFile }).generate()

  logger.info('generating languages/...')
  await new LanguagesGenerator({ streams, logFile }).generate()

  logger.info('generating countries/...')
  await new CountriesGenerator({ countries, streams, logFile }).generate()

  logger.info('generating subdivisions/...')
  await new SubdivisionsGenerator({ subdivisions, streams, logFile }).generate()

  logger.info('generating cities/...')
  await new CitiesGenerator({ cities, streams, logFile }).generate()

  logger.info('generating regions/...')
  await new RegionsGenerator({ streams, regions, logFile }).generate()

  logger.info('generating sources/...')
  await new SourcesGenerator({ streams, logFile }).generate()

  logger.info('generating index.m3u...')
  await new IndexGenerator({ streams, logFile }).generate()

  logger.info('generating index.category.m3u...')
  await new IndexCategoryGenerator({ streams, logFile }).generate()

  logger.info('generating index.country.m3u...')
  await new IndexCountryGenerator({ streams, logFile }).generate()

  logger.info('generating index.language.m3u...')
  await new IndexLanguageGenerator({ streams, logFile }).generate()

  const localeStorage = new Storage('locales')

  const availableLocales = data.locales.filter(
    (locale: sdk.Models.Locale) => locale.namespaces.length > 0
  )

  for (const locale of availableLocales.all()) {
    const hasLocaleFile = await localeStorage.exists(`${locale.code}.json`)
    if (!hasLocaleFile) continue

    logger.info(`generating locales/${locale.code}/...`)
    data.locale = locale.code
    await data.i18n.changeLanguage(locale.code)

    await new CategoriesGenerator({ categories, streams, logFile, locale: locale.code }).generate()
    await new CitiesGenerator({ cities, streams, logFile, locale: locale.code }).generate()
    await new CountriesGenerator({ countries, streams, logFile, locale: locale.code }).generate()
    await new LanguagesGenerator({ streams, logFile, locale: locale.code }).generate()
    await new SubdivisionsGenerator({
      subdivisions,
      streams,
      logFile,
      locale: locale.code
    }).generate()
    await new RegionsGenerator({ streams, regions, logFile, locale: locale.code }).generate()
    await new SourcesGenerator({ streams, logFile, locale: locale.code }).generate()
    await new IndexCategoryGenerator({ streams, logFile, locale: locale.code }).generate()
    await new IndexCountryGenerator({ streams, logFile, locale: locale.code }).generate()
    await new IndexLanguageGenerator({ streams, logFile, locale: locale.code }).generate()
    await new IndexGenerator({ streams, logFile, locale: locale.code }).generate()
  }

  logger.info('saving generators.log...')
  const logStorage = new Storage(LOGS_DIR)
  logStorage.saveFile(logFile)
}

main()
