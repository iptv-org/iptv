import { DOCS_DIR, LOGS_DIR, ROOT_DIR, GH_PAGES_URL } from '../../constants'
import { CategoriesTable, LanguagesTable } from '../../tables'
import { CountriesList, RegionsList } from '../../lists'
import { Storage } from '@freearhey/storage-js'
import { loadData, data } from '../../api'
import { Logger } from '@freearhey/core'
import { LogParser } from '../../core'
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

const displayNameCache = new Map<string, string>()
function getLocaleDisplayName(localeCode: string): string {
  const cached = displayNameCache.get(localeCode)
  if (cached) return cached

  let label = data.localesKeyByCode.get(localeCode)?.name || localeCode
  try {
    const display = new Intl.DisplayNames([localeCode], { type: 'language' }).of(localeCode)
    if (display) {
      label = display.charAt(0).toUpperCase() + display.slice(1)
    }
  } catch {
    // fallback to data.localesKeyByCode
  }

  displayNameCache.set(localeCode, label)
  return label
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

  // Pre-index localized availability in O(N) once instead of scanning parsedLogs repeatedly
  const localizedFiles = new Set<string>()
  const localizedSourceLocales = new Set<string>()
  for (const logItem of parsedLogs) {
    if (!logItem.locale) continue
    if (logItem.namespace === 'sources' && !logItem.isIndex) {
      localizedSourceLocales.add(logItem.locale)
    } else {
      const filename = logItem.filepath.split('/').pop()!
      localizedFiles.add(`${logItem.locale}:${filename}`)
    }
  }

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

  const localeFileLists = await Promise.all(
    localeDirs.map(async locale => {
      const mdFiles = await docsStorage.list(`${locale}/**/*.md`)
      return mdFiles.map(filepath => {
        const normalized = filepath.replace(/\\/g, '/')
        const relToLocale = path.posix.relative(locale, normalized)
        return {
          page: relToLocale.toLowerCase(),
          locale,
          filepath: `docs/${normalized}`
        }
      })
    })
  )
  files.push(...localeFileLists.flat())

  const translationsByPage = new Map<string, DocFile[]>()
  for (const file of files) {
    const list = translationsByPage.get(file.page) || []
    list.push(file)
    translationsByPage.set(file.page, list)
  }

  for (const list of translationsByPage.values()) {
    list.sort((a, b) => a.locale.localeCompare(b.locale))
  }

  const tables = {
    categories: new CategoriesTable(),
    languages: new LanguagesTable()
  }

  const lists = {
    countries: new CountriesList(),
    regions: new RegionsList()
  }

  const indexUrls: Record<string, string> = {
    main: `${GH_PAGES_URL}<locale>/index.m3u`,
    categories: `${GH_PAGES_URL}<locale>/index.category.m3u`,
    languages: `${GH_PAGES_URL}<locale>/index.language.m3u`,
    countries: `${GH_PAGES_URL}<locale>/index.country.m3u`,
    regions: `${GH_PAGES_URL}<locale>/index.region.m3u`,
    sources: `${GH_PAGES_URL}<locale>/sources/<FILENAME>.m3u`
  }

  const hasLocalizedPlaylist = (namespace: string, locale: string): boolean => {
    if (locale === 'en') return false
    if (namespace === 'sources') return localizedSourceLocales.has(locale)
    const indexFilename = indexUrls[namespace].split('/').pop()!
    return localizedFiles.has(`${locale}:${indexFilename}`)
  }

  await Promise.all(
    files.map(async file => {
      if (!(await rootStorage.exists(file.filepath))) return

      const originalContent = await rootStorage.load(file.filepath)
      let content = originalContent

      // Update <!-- locales:start --> bar
      if (content.includes('locales:start')) {
        const siblings = translationsByPage.get(file.page) || []
        if (siblings.length > 1) {
          const localeLinks = siblings.map(target => {
            const label = getLocaleDisplayName(target.locale)
            if (target.locale === file.locale) {
              return `**${label}**`
            }
            const relPath = path.posix.relative(path.posix.dirname(file.filepath), target.filepath)
            return `[${label}](${relPath})`
          })
          content = replaceBlock(content, 'locales', localeLinks.join(' • '))
        }
      }

      // Update <!-- playlists/<namespace>/index:start --> bar
      for (const [namespace, template] of Object.entries(indexUrls)) {
        const tag = `playlists/${namespace}/index`
        if (!content.includes(`${tag}:start`)) continue

        const localePath = hasLocalizedPlaylist(namespace, file.locale)
          ? `/locales/${file.locale}`
          : ''
        const indexUrl = template.replace('<locale>', localePath)
        content = replaceBlock(content, tag, `\`\`\`\r\n${indexUrl}\r\n\`\`\``)
      }

      // Update <!-- playlists/<namespace>/table:start --> bar
      for (const [namespace, tableBuilder] of Object.entries(tables)) {
        const tag = `playlists/${namespace}/table`
        if (!content.includes(`${tag}:start`)) continue

        const html = await tableBuilder.create(file.locale)
        content = replaceBlock(content, tag, html)
      }

      // Update <!-- playlists/<namespace>/list:start --> bar
      for (const [namespace, listBuilder] of Object.entries(lists)) {
        const tag = `playlists/${namespace}/list`
        if (!content.includes(`${tag}:start`)) continue

        const html = await listBuilder.create(file.locale)
        content = replaceBlock(content, tag, html)
      }

      if (content !== originalContent) {
        logger.info(`updating ${file.filepath}...`)
        await rootStorage.save(file.filepath, content)
      }
    })
  )
}

main()
