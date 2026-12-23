import * as sdk from '@iptv-org/sdk'
import { Table } from './table'
import { data } from '../api'

export class CategoriesTable extends Table {
  constructor() {
    super({
      namespace: 'categories',
      headerKey: 'Category',
      defaultHeader: 'Category',
      resolveName(categoryId: string, locale: string) {
        const category: sdk.Models.Category | undefined = data.categoriesKeyById.get(categoryId)
        if (!category) return undefined

        return data.i18n.t(`categories:${category.id}/name`, {
          lng: locale,
          defaultValue: category.name
        })
      }
    })
  }
}
