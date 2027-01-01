import type { Entry } from '@/types'

const CONTENT = [
  'title',
  'content',
  'tags',
  'location',
  'timestamp',
  'timeUnknown',
  'attachmentTitles',
] as const satisfies (keyof Entry)[]

/** Whether changes touch what an entry says, not only how it is marked or shown. */
export const changesContent = (entry: Entry, changes: Partial<Entry>): boolean =>
  CONTENT.some(
    (key) => key in changes && JSON.stringify(changes[key]) !== JSON.stringify(entry[key]),
  )
