import { DATA_DIR, LOCALES_DIR } from './constants'
import { Storage } from '@freearhey/storage-js'
import { Collection } from '@freearhey/core'
import cliProgress from 'cli-progress'
import * as sdk from '@iptv-org/sdk'
import * as path from 'path'

let searchIndex
let data: sdk.Types.Store

async function loadData() {
  const dataManager = new sdk.DataManager({ dataDir: DATA_DIR })
  await dataManager.loadFromDisk()
  dataManager.processData()

  data = dataManager.getProcessedData()

  const localesStorage = new Storage(LOCALES_DIR)
  const localeFiles = await localesStorage.list('*.json')

  await Promise.all(
    localeFiles.map(async filename => {
      const localeCode = path.basename(filename, '.json')
      const raw = await localesStorage.load(filename)
      data.i18n.addResourceBundle(localeCode, 'iptv', JSON.parse(raw), true, true)
    })
  )

  const searchableData = sdk.store.channels.map((channel: sdk.Models.Channel) =>
    channel.getSearchable()
  )
  searchIndex = sdk.SearchEngine.createIndex<sdk.Types.ChannelSearchableData>(searchableData.all())
}

async function downloadData() {
  function formatBytes(bytes: number) {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
  }

  const files = [
    'blocklist',
    'categories',
    'channels',
    'cities',
    'countries',
    'feeds',
    'guides',
    'languages',
    'locales',
    'logos',
    'regions',
    'streams',
    'subdivisions',
    'timezones'
  ]

  const multiBar = new cliProgress.MultiBar({
    stopOnComplete: true,
    hideCursor: true,
    forceRedraw: true,
    barsize: 36,
    format(options, params, payload) {
      const filename = payload.filename.padEnd(18, ' ')
      const barsize = options.barsize || 40
      const percent = (params.progress * 100).toFixed(2)
      const speed = payload.speed ? formatBytes(payload.speed) + '/s' : 'N/A'
      const total = payload.bytes || formatBytes(params.total)
      const completeSize = Math.round(params.progress * barsize)
      const incompleteSize = barsize - completeSize
      const bar =
        options.barCompleteString && options.barIncompleteString
          ? options.barCompleteString.substr(0, completeSize) +
            options.barGlue +
            options.barIncompleteString.substr(0, incompleteSize)
          : '-'.repeat(barsize)

      return `${filename} [${bar}] ${percent}% | ETA: ${params.eta}s | ${total} | ${speed}`
    }
  })

  const dataManager = new sdk.DataManager({ dataDir: DATA_DIR })

  const requests: Promise<unknown>[] = []
  for (const basename of files) {
    const filename = `${basename}.json`
    const progressBar = multiBar.create(0, 0, { filename })
    const request = dataManager.downloadFileToDisk(basename, {
      onDownloadProgress({ total, loaded, rate }) {
        if (total) progressBar.setTotal(total)
        progressBar.update(loaded, { speed: rate })
      }
    })

    requests.push(request)
  }

  const results = await Promise.allSettled(requests)
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') return

    console.error(`Failed to download ${files[index]}.json: ${result.reason}`)
    process.exitCode = 1
  })

  const dataStorage = new Storage(DATA_DIR)
  if (await dataStorage.exists('locales.json')) {
    const rawLocales = await dataStorage.load('locales.json')
    const locales = JSON.parse(rawLocales) as { code: string; namespaces?: string[] }[]

    const allLocaleRequests: Promise<unknown>[] = []
    const allLocaleFiles: string[] = []

    for (const locale of locales) {
      if (!locale.namespaces?.length) continue

      const namespaces = locale.namespaces
      let completed = 0
      const loadedByFile = new Array<number>(namespaces.length).fill(0)
      const ratesByFile = new Array<number>(namespaces.length).fill(0)

      const localeBar = multiBar.create(namespaces.length, 0, {
        filename: `locales/${locale.code}/*`,
        bytes: '0 B',
        speed: 0
      })

      namespaces.forEach((ns, idx) => {
        const basename = `locales/${locale.code}/${ns}`
        allLocaleFiles.push(basename)

        const request = dataManager
          .downloadFileToDisk(basename, {
            onDownloadProgress({ loaded, rate }) {
              loadedByFile[idx] = loaded
              ratesByFile[idx] = rate || 0
              const totalLoaded = loadedByFile.reduce((sum, b) => sum + b, 0)
              const totalRate = ratesByFile.reduce((sum, r) => sum + r, 0)
              localeBar.update(completed, {
                bytes: formatBytes(totalLoaded),
                speed: totalRate
              })
            }
          })
          .then(() => {
            completed++
            ratesByFile[idx] = 0
            const totalLoaded = loadedByFile.reduce((sum, b) => sum + b, 0)
            localeBar.update(completed, {
              bytes: formatBytes(totalLoaded),
              speed: 0
            })
          })

        allLocaleRequests.push(request)
      })
    }

    if (allLocaleRequests.length > 0) {
      const localeResults = await Promise.allSettled(allLocaleRequests)
      localeResults.forEach((result, index) => {
        if (result.status === 'fulfilled') return

        console.error(`Failed to download ${allLocaleFiles[index]}.json: ${result.reason}`)
        process.exitCode = 1
      })
    }
  }

  if (multiBar.isActive) multiBar.stop()
}

function searchChannels(query: string): Collection<sdk.Models.Channel> {
  if (!searchIndex) return new Collection<sdk.Models.Channel>()

  const results = searchIndex.search(query)

  const channels = new Collection<sdk.Models.Channel>()

  new Collection<sdk.Types.ChannelSearchableData>(results).forEach(
    (item: sdk.Types.ChannelSearchableData) => {
      const channel = data.channelsKeyById.get(item.id)
      if (channel) channels.add(channel)
    }
  )

  return channels
}

export { data, loadData, downloadData, searchChannels }
