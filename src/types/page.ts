import type { JSONContent } from '@tiptap/core'
import type { MediaAttachment } from './index'

export const PAGE_NAMESPACE = 'pages/'

/** Kinds this version can create. Stored pages may have others, see PageBody. */
export const PAGE_KINDS = ['journey', 'person', 'other'] as const
export type PageKind = (typeof PAGE_KINDS)[number]

/** A labelled line on a page, such as "Likes: hiking". */
export interface PageDetail {
  label: string
  value: string
}

/**
 * What a page says. A page is about something rather than about a day (a
 * person, a journey), so unlike an entry it has no date.
 *
 * Fields this version doesn't know, and kinds it doesn't know, can come from
 * a newer version on another device. They are kept when the page is saved.
 */
export interface PageBody {
  /** One of PAGE_KINDS, or a kind from a newer version */
  kind: string
  title: string
  /** HTML, like an entry's content */
  content: string
  contentJSON?: JSONContent
  /** Every entry with this tag belongs to the page */
  tag?: string
  /** The tag that stays although it doesn't follow the convention, see utils/tagConvention.ts */
  tagKept?: string
  /**
   * Ids of the pages this one belongs to, of any kind. They also show its
   * entries, see utils/collectionTree.ts. A page can be missing: deleted, or
   * not synced yet.
   */
  partOf?: string[]
  /** The heading it is listed under in the overview, see utils/pageGroups.ts */
  group?: string
  /** A person's birthday; see utils/partialDate.ts for the format */
  born?: string
  /** The day a person died, in the same format */
  died?: string
  /**
   * The period it is about, as partial dates with a year. Only `start` means
   * that day, month or year, but a journey lasts until its last entry then.
   * The life view shows it as a bar; a journey without one takes the dates of
   * its entries. For a person, it is the time
   * they were part of the diary keeper's life, as in a relationship.
   */
  start?: string
  end?: string
  /** The period hasn't ended yet, so there is no `end` */
  ongoing?: boolean
  /**
   * Whether the life view shows the period as a chapter. Unset: if it lasted
   * for more than a year.
   */
  chapter?: boolean
  /**
   * Set on the page of the person who keeps the diary, which shows their whole
   * life. Two devices can each set it; `me` in the pages store picks one.
   */
  self?: boolean
  details?: PageDetail[]
  /** Name of the attachment shown as the page's picture */
  cover?: string
  /** When true, only the title is shown until entries are unlocked */
  restricted?: boolean
}

/** A page as it is stored. Either `body` or `sealed` is set. */
export interface StoredPage {
  _id: string
  _rev?: string
  _attachments?: Record<string, MediaAttachment>
  body?: PageBody
  /** The encrypted body, when end-to-end encryption is on */
  sealed?: string
}

/** A page in readable form. */
export interface Page extends PageBody {
  _id: string
  _rev?: string
  /** Attachments under their real names */
  _attachments?: Record<string, MediaAttachment>
}
