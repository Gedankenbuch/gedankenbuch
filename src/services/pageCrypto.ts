/**
 * Turns pages into their stored form and back, with the same keys and
 * ciphertext format as entries (see e2e.ts). Everything a page says is
 * encrypted, its kind and tag included: the server sees only the document
 * id and sizes. That is possible because pages are few enough to be read
 * all at once, so no database query needs their fields.
 */
import type { MediaAttachment } from '@/types'
import type { Page, PageBody, StoredPage } from '@/types/page'
import {
  ENCRYPTED_ATTACHMENT_TYPE,
  decryptAttachmentData,
  decryptJson,
  encryptAttachment,
  encryptJson,
  isEncryptedAttachmentName,
  type Keyring,
} from './e2e'
import { openAttachmentList } from './entryCrypto'
import { uniqueAttachmentName } from '@/utils/uniqueAttachmentName'

/** Reads an attachment of a page under its stored name. */
export type ReadAttachment = (docId: string, storedName: string) => Promise<Blob>

export function pageBody(page: Page): PageBody {
  const { _id, _rev, _attachments, ...body } = page
  void _id
  void _rev
  void _attachments
  return body
}

/** Stored form of a page, without attachments. */
export async function sealPage(keyring: Keyring | null, page: Page): Promise<StoredPage> {
  const stored: StoredPage = { _id: page._id }
  if (page._rev) stored._rev = page._rev
  // Through JSON either way, so what is stored doesn't depend on encryption
  const body = JSON.parse(JSON.stringify(pageBody(page))) as PageBody
  if (keyring) stored.sealed = await encryptJson(keyring, page._id, body)
  else stored.body = body
  return stored
}

export function pageHasEncryptedParts(doc: StoredPage): boolean {
  return !!doc.sealed || Object.keys(doc._attachments ?? {}).some(isEncryptedAttachmentName)
}

export function pageNeedsEncryption(doc: StoredPage): boolean {
  return !doc.sealed || Object.keys(doc._attachments ?? {}).some((n) => !isEncryptedAttachmentName(n))
}

/** Readable form of a stored page. Throws if any part can't be read. */
export async function openPage(keyring: Keyring | null, doc: StoredPage): Promise<Page> {
  if (!keyring && pageHasEncryptedParts(doc)) throw new Error(`Page ${doc._id} is encrypted`)
  const body = doc.sealed ? await decryptJson<PageBody>(keyring!, doc._id, doc.sealed) : doc.body
  if (!body) throw new Error(`Page ${doc._id} has no content`)
  const page: Page = { ...body, _id: doc._id, _rev: doc._rev }
  if (doc._attachments) {
    page._attachments = keyring
      ? await openAttachmentList(keyring, doc._id, doc._attachments)
      : doc._attachments
  }
  return page
}

/** Stored form of one new attachment, as a `[name, attachment]` pair. */
export async function sealPageAttachment(
  keyring: Keyring | null,
  docId: string,
  name: string,
  contentType: string,
  data: Blob,
): Promise<[string, MediaAttachment]> {
  if (!keyring) return [name, { content_type: contentType, data }]
  const sealed = await encryptAttachment(keyring, docId, name, contentType, data)
  return [sealed.storedName, { content_type: ENCRYPTED_ATTACHMENT_TYPE, data: sealed.data }]
}

/** Decrypted bytes of an attachment, by the name `openPage` lists it under. */
export async function readPageAttachment(
  keyring: Keyring | null,
  page: Page,
  name: string,
  read: ReadAttachment,
): Promise<Blob | null> {
  const att = page._attachments?.[name]
  if (!att) return null
  if (!att.storedName) return read(page._id, name)
  if (!keyring) throw new Error(`Page ${page._id} is encrypted`)
  const raw = await read(page._id, att.storedName)
  return decryptAttachmentData(keyring, page._id, att.storedName, att.content_type, raw)
}

/** Encrypts whatever part of a stored page is still in plain text. */
export async function encryptStoredPage(
  keyring: Keyring,
  doc: StoredPage,
  read: ReadAttachment,
): Promise<StoredPage> {
  const stored = await sealPage(keyring, await openPage(keyring, doc))
  const atts: Record<string, MediaAttachment> = {}
  for (const [name, att] of Object.entries(doc._attachments ?? {})) {
    if (isEncryptedAttachmentName(name)) {
      atts[name] = att
      continue
    }
    const data = await read(doc._id, name)
    const [storedName, sealed] = await sealPageAttachment(
      keyring,
      doc._id,
      name,
      att.content_type,
      data,
    )
    atts[storedName] = sealed
  }
  if (Object.keys(atts).length) stored._attachments = atts
  return stored
}

/** Decrypts a stored page completely. */
export async function decryptStoredPage(
  keyring: Keyring,
  doc: StoredPage,
  read: ReadAttachment,
): Promise<StoredPage> {
  const page = await openPage(keyring, doc)
  const stored = await sealPage(null, page)
  const atts: Record<string, MediaAttachment> = {}
  for (const [name, att] of Object.entries(page._attachments ?? {})) {
    if (!att.storedName) {
      atts[name] = att
      continue
    }
    const data = await readPageAttachment(keyring, page, name, read)
    atts[uniqueAttachmentName(name, Object.keys(atts))] = {
      content_type: att.content_type,
      data: data!,
    }
  }
  if (Object.keys(atts).length) stored._attachments = atts
  return stored
}
