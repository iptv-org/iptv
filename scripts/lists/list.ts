import { Collection } from '@freearhey/core'

export interface List {
  create(locale: string): void
}

export type ListItem = {
  index?: string
  name: string
  count: number
  link: string
  children?: Collection<ListItem>
}
