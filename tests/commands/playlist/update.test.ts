import { describe, beforeEach, it, expect } from 'vitest'
import { pathToFileURL } from 'node:url'
import { execSync } from 'child_process'
import * as fs from 'fs-extra'
import { glob } from 'glob'

const ENV_VAR =
  'cross-env DATA_DIR=tests/__data__/input/data STREAMS_DIR=tests/__data__/output/streams LOGS_DIR=tests/__data__/output/logs'

beforeEach(() => {
  fs.emptyDirSync('tests/__data__/output')
  fs.copySync('tests/__data__/input/playlist_update/streams', 'tests/__data__/output/streams')
})

describe('playlist:update', () => {
  it('keeps the main feed in the stream ID when an edit gives only the channel ID', () => {
    execSync(`${ENV_VAR} npm run playlist:update --silent`, { encoding: 'utf8' })

    expect(content('tests/__data__/output/streams/uk.m3u'), 'uk.m3u').toContain(
      '#EXTINF:-1 tvg-id="BBCNews.uk@SD",BBC News (720p) [Not 24/7]'
    )
  })

  it('can update playlists', async () => {
    let cmd = `${ENV_VAR} npm run playlist:update`
    if (!process.env.DEBUG) cmd += ' --silent'
    const stdout = execSync(cmd, { encoding: 'utf8' })
    if (process.env.DEBUG === 'true') console.log(cmd, stdout)

    const files = glob
      .sync('tests/__data__/expected/playlist_update/streams/*.m3u')
      .map(filepath => {
        const fileUrl = pathToFileURL(filepath).toString()
        const pathToRemove = pathToFileURL(
          'tests/__data__/expected/playlist_update/streams/'
        ).toString()

        return fileUrl.replace(pathToRemove, '')
      })

    files.forEach(filepath => {
      expect(content(`tests/__data__/output/streams/${filepath}`), filepath).toBe(
        content(`tests/__data__/expected/playlist_update/streams/${filepath}`)
      )
    })

    expect(content('tests/__data__/output/logs/playlist_update.log'), 'playlist_update.log').toBe(
      content('tests/__data__/expected/playlist_update/playlist_update.log')
    )
  })
})

function content(filepath: string) {
  return fs.readFileSync(pathToFileURL(filepath), { encoding: 'utf8' })
}
