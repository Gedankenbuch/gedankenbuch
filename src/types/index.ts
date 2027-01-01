import type { JSONContent } from '@tiptap/core'

export interface Entry {
  _id: string
  date: string
  timestamp: number
  /**
   * How many minutes the clock where it was written was ahead of UTC. Entries
   * without it are on the clock of `timezone` or, without that too, on the
   * diary's home time, see `src/utils/entryTime.ts`.
   */
  utcOffset?: number
  /** Name of the time zone it was written in, on entries imported from Journey */
  timezone?: string
  /** Only the day is known. `timestamp` is then around noon, which must not be shown. */
  timeUnknown?: boolean
  /** When it was written, whatever day it is about; see `src/utils/entryHistory.ts` */
  createdAt?: number
  /** When the user last changed what it says */
  modifiedAt?: number
  /** Name of the app it was imported from, as it is shown to the user */
  importedFrom?: string
  title: string
  content: string
  /**
   * ProseMirror JSON representation of the entry content.
   * This enables restoring the exact editor state.
   */
  contentJSON?: JSONContent
  wordCount: number
  favorite?: boolean
  /** An important moment, which the life view shows by name */
  milestone?: boolean
  /** Meant to have little or no text, so it isn't listed as almost empty */
  shortOk?: boolean
  tags?: string[]
  location?: EntryLocation
  /** The original of an entry imported from Journey, kept for reference. The app doesn't read it. */
  journeyEntry?: Record<string, unknown>
  /** When true, the entry content is hidden until globally unlocked */
  restricted?: boolean
  /**
   * The entries this one was merged from, which are gone: their ids and last
   * revisions. Links to them lead here.
   */
  mergedFrom?: Record<string, string>
  photoView?: PhotoView
  /** What the user calls the files of the entry, by attachment name */
  attachmentTitles?: Record<string, string>
  _rev?: string
  _attachments?: Record<string, MediaAttachment>
  /** Encrypted title, content, contentJSON, location and tags ("v2:" + base64 of iv + cipher) */
  encryptedData?: string
  /** Encrypted tag names, so the tag list can be built without the full entry */
  encryptedTags?: string
  /** Encrypted `journeyEntry`, apart so that app versions that don't know it keep it */
  encryptedJourney?: string
  isEncrypted?: boolean
}

/** A spot of a picture, as shares (0 to 1) of its width and height */
export interface PhotoFocus {
  x: number
  y: number
}

/** How the user wants the pictures of an entry shown, by attachment name */
export interface PhotoView {
  /** The picture that stands for the entry; the first one if not given */
  main?: string
  /** What stays in view where a picture is cropped; found automatically if not given */
  focus?: Record<string, PhotoFocus>
}

export interface MediaAttachment {
  content_type: string
  data: Blob
  /** Set on decrypted entries: the encrypted name the attachment is stored under */
  storedName?: string
}

export interface EntryLocation {
  latitude: number
  longitude: number
  address: string
  name?: string
}

/** A named location (e.g. "Home") that can be applied to entries with one tap. */
export interface SavedPlace {
  id: string
  label: string
  location: EntryLocation
}

export const ENTRY_NAMESPACE = 'entries/'

/** Earliest time a Date can be, for queries that take entries of any time. */
export const MIN_TIMESTAMP = -8.64e15

export interface EntryUpdatedEvent {
  entry: Entry
  /** As it was before, if known */
  before?: Entry
}

export const ENTRY_UPDATED_EVENT = 'entry-updated'
