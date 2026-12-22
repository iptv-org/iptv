import { CategoriesTable, CountriesList, LanguagesTable, RegionsList } from '../../lists'
import { DOCS_DIR, LOGS_DIR, ROOT_DIR, GH_PAGES_URL } from '../../constants'
import { LogParser, LogItem } from '../../core'
import { Storage } from '@freearhey/storage-js'
import { Logger } from '@freearhey/core'
import { loadData, data } from '../../api'
import * as path from 'path'

type DocFile = {
  page: string // e.g. 'readme.md', 'playlists.md', 'faq.md'
  locale: string // e.g. 'en', 'fr', 'pt-PT'
  filepath: string // relative to ROOT_DIR, e.g. 'README.md' or 'docs/fr/playlists.md'
}

function replaceBlock(content: string, tag: string, replacement: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(
    `<!-- (?:@auto-generated )?${escaped}:start -->[\\s\\S]*?<!-- (?:@auto-generated )?${escaped}:end -->`,
    'g'
  )
  return content.replace(
    regex,
    `<!-- @auto-generated ${tag}:start -->\r\n\r\n${replacement}\r\n\r\n<!-- @auto-generated ${tag}:end -->`
  )
}

function getLocaleDisplayName(localeCode: string): string {
  try {
    const display = new Intl.DisplayNames([localeCode], { type: 'language' }).of(localeCode)
    if (display) {
      return display.charAt(0).toUpperCase() + display.slice(1)
    }
  } catch {
    // do nothing
  }
  return data.localesKeyByCode.get(localeCode)?.name || localeCode
}

async function main() {
  const logger = new Logger()

  logger.info('loading data from api...')
  await loadData()

  const rootStorage = new Storage(ROOT_DIR)
  const docsStorage = new Storage(DOCS_DIR)
  const logsStorage = new Storage(LOGS_DIR)

  const parser = new LogParser()
  const generatorsLog = await logsStorage.load('generators.log')
  const parsedLogs = parser.parse(generatorsLog)

  const entries = await docsStorage.list('*')
  const localeDirs = entries.filter(entry => {
    if (!data.localesKeyByCode.has(entry)) {
      logger.warn(`skipping unknown locale folder: docs/${entry}`)
      return false
    }
    return true
  })

  const files: DocFile[] = [
    { page: 'readme.md', locale: 'en', filepath: 'README.md' },
    { page: 'contributing.md', locale: 'en', filepath: 'CONTRIBUTING.md' }
  ]

  for (const locale of localeDirs) {
    const mdFiles = await docsStorage.list(`${locale}/**/*.md`)
    for (const filepath of mdFiles) {
      const normalized = filepath.replace(/\\/g, '/')
      const relToLocale = path.posix.relative(locale, normalized)
      files.push({
        page: relToLocale.toLowerCase(),
        locale,
        filepath: `docs/${normalized}`
      })
    }
  }

  const translationsByPage = new Map<string, DocFile[]>()
  for (const file of files) {
    const list = translationsByPage.get(file.page) || []
    list.push(file)
    translationsByPage.set(file.page, list)
  }

  for (const list of translationsByPage.values()) {
    list.sort((a, b) => a.locale.localeCompare(b.locale))
  }

  const lists = {
    categories: new CategoriesTable(),
    languages: new LanguagesTable(),
    countries: new CountriesList(),
    regions: new RegionsList()
  }

  const indexUrls: Record<string, string> = {
    categories: `${GH_PAGES_URL}<locale>/index.category.m3u`,
    languages: `${GH_PAGES_URL}<locale>/index.language.m3u`,
    countries: `${GH_PAGES_URL}<locale>/index.country.m3u`,
    regions: `${GH_PAGES_URL}<locale>/index.region.m3u`,
    sources: `${GH_PAGES_URL}<locale>/sources/<FILENAME>.m3u`
  }

  const hasLocalizedPlaylist = (namespace: string, locale: string): boolean => {
    if (locale === 'en') return false
    if (namespace === 'sources') {
      return parsedLogs.some(
        (logItem: LogItem) => logItem.namespace === 'sources' && logItem.locale === locale
      )
    }
    const indexFilename = indexUrls[namespace].split('/').pop()!
    return parsedLogs.some(
      (logItem: LogItem) =>
        logItem.locale === locale && logItem.filepath.endsWith(`/${indexFilename}`)
    )
  }

  for (const file of files) {
    if (!(await rootStorage.exists(file.filepath))) continue

    logger.info(`updating ${file.filepath}...`)
    let content = await rootStorage.load(file.filepath)

    // Update <!-- locales:start --> bar
    const siblings = translationsByPage.get(file.page) || []
    const localeLinks = siblings.map(target => {
      const label = getLocaleDisplayName(target.locale)
      if (target.locale === file.locale) {
        return `**${label}**`
      }
      const relPath = path.posix.relative(path.posix.dirname(file.filepath), target.filepath)
      return `[${label}](${relPath})`
    })
    if (localeLinks.length > 1) {
      content = replaceBlock(content, 'locales', localeLinks.join(' • '))
    }

    if (file.page === 'playlists.md') {
      // Update <!-- playlists/<namespace>/url:start --> bar
      for (const [namespace] of Object.entries(indexUrls)) {
        const localePath = hasLocalizedPlaylist(namespace, file.locale)
          ? `/locales/${file.locale}`
          : ''
        const indexUrl = indexUrls[namespace].replace('<locale>', localePath)
        content = replaceBlock(
          content,
          `playlists/${namespace}/url`,
          `\`\`\`\r\n${indexUrl}\r\n\`\`\``
        )
      }
      // Update <!-- playlists/<namespace>/list:start --> bar
      for (const [namespace, listBuilder] of Object.entries(lists)) {
        const html = await listBuilder.create(file.locale)
        content = replaceBlock(content, `playlists/${namespace}/list`, html)
      }
    }

    await rootStorage.save(file.filepath, content)
  }
}

main()
