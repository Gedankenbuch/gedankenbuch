/**
 * Turns entries into their encrypted stored form and back.
 *
 * Encrypted in an entry: title, content, contentJSON, location, tag names,
 * how its pictures are shown, what was kept of an entry imported from Journey, and every
 * attachment's title, name, type and bytes. Readable to the server: the
 * document id, date, timestamp and time zone, when it was written and changed, the favorite, restricted, milestone
 * and "short on purpose" flags, the word count, keyed tag tokens (which entries share a tag),
 * the ids of the entries it was merged from, and ciphertext sizes. The date, flags and word
 * count stay readable because the list,
 * filters and statistics are database index queries.
 */
import type { Entry, EntryLocation, MediaAttachment, PhotoView } from '@/types'
import type { JSONContent } from '@tiptap/core'
import {
  decryptAttachmentName,
  decryptJson,
  encryptJson,
  isEncryptedAttachmentName,
  tagToken,
  type Keyring,
} from './e2e'

type SealedFields = {
  title: string
  content: string
  contentJSON?: JSONContent
  location?: EntryLocation
  tags: string[]
  photoView?: PhotoView
  attachmentTitles?: Record<string, string>
}

/** Thrown when an entry can't be decrypted, so callers never save over it. */
export class EntryDecryptError extends Error {
  readonly reason: unknown
  constructor(id: string, reason?: unknown) {
    super(`Entry ${id} could not be decrypted`)
    this.name = 'EntryDecryptError'
    this.reason = reason
  }
}

/**
 * Returns the stored form of an entry. `_attachments` is left out: attachment
 * changes go through the attachment calls, and the database keeps the
 * stored stubs.
 */
export async function sealEntry(keyring: Keyring, entry: Entry): Promise<Entry> {
  const tags = (entry.tags ?? []).filter((t) => t !== '')
  const fields: SealedFields = {
    title: entry.title ?? '',
    content: entry.content ?? '',
    contentJSON: entry.contentJSON,
    location: entry.location,
    tags,
    // Has the names of the pictures, which are secret
    photoView: entry.photoView,
    attachmentTitles: entry.attachmentTitles,
  }
  const sealed: Entry = {
    ...entry,
    title: '',
    content: '',
    contentJSON: undefined,
    location: undefined,
    photoView: undefined,
    attachmentTitles: undefined,
    tags: await Promise.all(tags.map((t) => tagToken(keyring, t))),
    encryptedTags: tags.length ? await encryptJson(keyring, entry._id, tags, 'tags') : undefined,
    encryptedData: await encryptJson(keyring, entry._id, fields),
    journeyEntry: undefined,
    encryptedJourney: entry.journeyEntry
      ? await encryptJson(keyring, entry._id, entry.journeyEntry, 'journey')
      : undefined,
    isEncrypted: true,
  }
  delete sealed._attachments
  return sealed
}

/**
 * Returns the readable form of a stored entry. Attachments are listed under
 * their real names, with `storedName` pointing at the encrypted attachment.
 * Throws EntryDecryptError if anything fails to decrypt.
 */
export async function openEntry(keyring: Keyring, doc: Entry): Promise<Entry> {
  try {
    let out: Entry = doc
    if (doc.isEncrypted) {
      if (!doc.encryptedData) throw new Error('Missing ciphertext')
      const fields = await decryptJson<SealedFields>(keyring, doc._id, doc.encryptedData)
      out = {
        ...doc,
        title: fields.title,
        content: fields.content,
        contentJSON: fields.contentJSON,
        location: fields.location,
        tags: fields.tags ?? [],
        photoView: fields.photoView,
        attachmentTitles: fields.attachmentTitles,
        isEncrypted: false,
        encryptedData: undefined,
        encryptedTags: undefined,
        // Still readable on entries encrypted before it was included
        journeyEntry: doc.encryptedJourney
          ? await decryptJson<Entry['journeyEntry']>(
              keyring,
              doc._id,
              doc.encryptedJourney,
              'journey',
            )
          : doc.journeyEntry,
        encryptedJourney: undefined,
      }
    }
    if (doc._attachments) {
      out = { ...out, _attachments: await openAttachmentList(keyring, doc._id, doc._attachments) }
    }
    return out
  } catch (e) {
    throw new EntryDecryptError(doc._id, e)
  }
}

export async function openAttachmentList(
  keyring: Keyring,
  docId: string,
  atts: Record<string, MediaAttachment>,
): Promise<Record<string, MediaAttachment>> {
  const out: Record<string, MediaAttachment> = {}
  for (const [stored, att] of Object.entries(atts)) {
    if (!isEncryptedAttachmentName(stored)) {
      out[stored] = att
      continue
    }
    const { name, contentType } = await decryptAttachmentName(keyring, docId, stored)
    out[name] = { ...att, content_type: contentType, storedName: stored }
  }
  return out
}

/** Tag names of a stored entry, for the tag list. */
export async function openEntryTags(keyring: Keyring, doc: Entry): Promise<string[]> {
  if (!doc.isEncrypted) return doc.tags ?? []
  if (!doc.encryptedTags) return []
  return decryptJson<string[]>(keyring, doc._id, doc.encryptedTags, 'tags')
}

/** True if any part of a stored entry is still in plain text. */
export function needsEncryption(doc: Entry): boolean {
  if (!doc.isEncrypted || doc.journeyEntry) return true
  return Object.keys(doc._attachments ?? {}).some((n) => !isEncryptedAttachmentName(n))
}

/** True if any part of a stored entry is encrypted. */
export function hasEncryptedParts(doc: Entry): boolean {
  if (doc.isEncrypted) return true
  return Object.keys(doc._attachments ?? {}).some(isEncryptedAttachmentName)
}
