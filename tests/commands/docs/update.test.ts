import { describe, beforeEach, it, expect } from 'vitest'
import { pathToFileURL } from 'node:url'
import { execSync } from 'child_process'
import * as glob from 'glob'
import fs from 'fs-extra'

const ENV_VAR =
  'cross-env DATA_DIR=tests/__data__/input/data LOCALES_DIR=tests/__data__/input/docs_update/locales LOGS_DIR=tests/__data__/input/docs_update/temp/logs ROOT_DIR=tests/__data__/output DOCS_DIR=tests/__data__/output/docs'

beforeEach(() => {
  fs.emptyDirSync('tests/__data__/output')
  fs.copySync('tests/__data__/input/docs_update', 'tests/__data__/output')
})

describe('docs:update', () => {
  it('can update docs', () => {
    const cmd = `${ENV_VAR} npm run docs:update`
    const stdout = execSync(cmd, { encoding: 'utf8' })
    if (process.env.DEBUG === 'true') console.log(cmd, stdout)

    const files = ['README.md', 'CONTRIBUTING.md']
    glob.sync('tests/__data__/expected/docs_update/docs/**/*.md').forEach(filepath => {
      const fileUrl = pathToFileURL(filepath).toString()
      const pathToRemove = pathToFileURL('tests/__data__/expected/docs_update/').toString()
      const newFilepath = fileUrl.replace(pathToRemove, '')
      files.push(newFilepath)
    })

    files.forEach((filepath: string) => {
      expect(content(`tests/__data__/output/${filepath}`), filepath).toEqual(
        content(`tests/__data__/expected/docs_update/${filepath}`)
      )
    })
  })
})

function content(filepath: string) {
  return fs.readFileSync(pathToFileURL(filepath), { encoding: 'utf8' })
}
