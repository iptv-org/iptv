import * as sdk from '@iptv-org/sdk'
import { Table } from './table'
import { data } from '../api'

export class LanguagesTable extends Table {
  constructor() {
    super({
      namespace: 'languages',
      headerKey: 'Language',
      defaultHeader: 'Language',
      resolveName(languageCode: string, locale: string) {
        const language: sdk.Models.Language | undefined = data.languagesKeyByCode.get(languageCode)
        if (!language) return undefined

        return data.i18n.t(`languages:${language.code}/name`, {
          lng: locale,
          defaultValue: language.name
        })
      }
    })
  }
}
