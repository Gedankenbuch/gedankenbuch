/**
 * Reads a folder of Markdown files into entries and collections: the diary's
 * own export (see `markdown.ts`), or the notes of Obsidian and similar apps
 * that have a date. Nothing is stored here, so the user can look at the plan
 * first.
 */
import { load } from 'js-yaml'
import { base62, debase62, generate, parse } from 'xksuid'
import { ENTRY_NAMESPACE, type Entry, type EntryLocation } from '@/types'
import { PAGE_NAMESPACE, type Page, type PageDetail } from '@/types/page'
import { audioTypeOf } from '@/utils/audioAttachment'
import { calculateWordCount } from '@/utils/calculateWordCount'
import { clockMoment } from '@/utils/entryTime'
import { parsePartialDate } from '@/utils/partialDate'
import { findTag } from '@/utils/tags'
import { obsidianTag } from './markdown'
import { markdownToHtml, type Embed } from './markdownToHtml'

/** A file in a ZIP or a folder, not read yet. */
export interface VaultFile {
  path: string
  read: () => Promise<Blob>
}

export interface ImportFile {
  file: VaultFile
  /** Name it gets in the diary */
  name: string
  contentType: string
  /** Comes from the diary's export, so it has its final size already */
  ready: boolean
}

export interface ImportedEntry {
  entry: Entry
  files: ImportFile[]
  /** Folder of the note, to choose by; null for the diary's own export */
  folder: string | null
}

export interface ImportedPage {
  page: Page
  files: ImportFile[]
}

export interface ImportPlan {
  /** Not in the diary yet, oldest first */
  entries: ImportedEntry[]
  pages: ImportedPage[]
  /** How many entries the diary has already */
  existing: number
  /** Notes that say nowhere which day they are about */
  undated: string[]
  /** Files that notes show, but that are missing or of a kind the diary can't hold */
  leftOut: string[]
}

export interface Diary {
  /** Ids of all entries and collections */
  ids: Set<string>
  tags: string[]
  pages: Page[]
}

type Properties = Record<string, unknown>

const PICTURE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  heic: 'image/heic',
  heif: 'image/heif',
}

const baseName = (path: string) => path.split('/').pop()!
const withoutEnding = (name: string) => name.replace(/\.md$/i, '')

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''

const list = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).map(text).filter(Boolean)

const isTrue = (value: unknown) => value === true || value === 'true' || value === 'yes'

/** The name in "[[Name]]" or "[[Name|shown]]" */
const linked = (value: unknown) =>
  text(value)
    .replace(/^\[\[|\]\]$/g, '')
    .split('|')[0]

/** Splits a note into its properties and its text. */
export function splitNote(note: string): { properties: Properties; body: string } {
  const whole = note.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
  const match = /^---[ \t]*\n(?:([\s\S]*?)\n)?---[ \t]*(?:\n|$)/.exec(whole)
  if (match) {
    try {
      const found = match[1] ? load(match[1]) : {}
      if (found && typeof found === 'object' && !Array.isArray(found)) {
        return { properties: found as Properties, body: whole.slice(match[0].length) }
      }
    } catch {
      // Kept as text, so nothing gets lost
    }
  }
  return { properties: {}, body: whole }
}

interface NoteTime {
  day: string
  /** HH:MM or HH:MM:SS */
  time?: string
  /** Minutes ahead of UTC; null for a time in UTC, which says nothing about the place */
  offset?: number | null
}

function isDay(day: string): boolean {
  return parsePartialDate(day)?.day !== undefined && !day.startsWith('--')
}

function parseOffset(value: string): number | undefined {
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(value)
  if (!match) return undefined
  return (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3]))
}

const TIME = /^(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/
const parseTime = (value: string) =>
  TIME.test(value) ? value.padStart(value.length < 6 ? 5 : 8, '0') : undefined

/** Reads "2026-09-03", "2026-09-03T09:05:00+02:00", "3.9.2026" and the like. */
export function parseNoteDate(value: unknown): NoteTime | null {
  const written = linked(value)
  const iso =
    /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ,]+(\d{1,2}:\d{2}(?::\d{2})?)(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(
      written,
    )
  const german = /^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})(?:[ ,]+(\d{1,2}:\d{2}(?::\d{2})?))?$/.exec(
    written,
  )
  if (!iso && !german) return null
  const [year, month, date] = iso ? iso.slice(1, 4) : [german![3], german![2], german![1]]
  const day = `${year}-${month.padStart(2, '0')}-${date.padStart(2, '0')}`
  if (!isDay(day)) return null
  const zone = iso?.[5]
  return {
    day,
    time: parseTime((iso ?? german)![4] ?? ''),
    offset: zone?.toUpperCase() === 'Z' ? null : zone ? parseOffset(zone) : undefined,
  }
}

const DAY_IN_NAME =
  /(?<!\d)(\d{4})[-_.](\d{2})[-_.](\d{2})(?!\d)|(?<!\d)((?:19|20)\d{2})(\d{2})(\d{2})(?!\d)/

/** The day in a file name such as "2026-09-03 Tea", and what else the name says. */
function splitName(name: string): { day: string | null; rest: string } {
  const match = DAY_IN_NAME.exec(name)
  const day = match && (match[1] ? match.slice(1, 4) : match.slice(4, 7)).join('-')
  if (!match || !day || !isDay(day)) return { day: null, rest: name }
  const before = name.slice(0, match.index).trim()
  const after = name.slice(match.index + match[0].length).trim()
  return { day, rest: [before, after].join(' ').replace(/^[\s\-–_,.]+|[\s\-–_,]+$/g, '') }
}

/** Fields that say when an entry is, at noon if only the day is known. */
function timeOf({ day, time, offset }: NoteTime, order: number) {
  // UTC says nothing about the place, so it is shown on the clock at home
  if (offset === null && time) return { timestamp: Date.parse(`${day}T${time}Z`) }
  const clock = `${day}T${time ?? '12:00'}`
  // Notes of one day without a time keep the order of their names
  const moment = clockMoment(clock.length < 17 ? `${clock}:00` : clock, offset ?? undefined)!
  return time ? moment : { ...moment, timestamp: moment.timestamp + order, timeUnknown: true }
}

/** The same id for the same note each time, so that importing it again changes nothing. */
async function noteId(seed: string, timestamp: number): Promise<string> {
  const bytes = debase62(generate(false, Math.max(timestamp, 0)))
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed))
  bytes.set(new Uint8Array(hash, 0, 16), 4)
  return ENTRY_NAMESPACE + base62(new DataView(bytes.buffer))
}

/**
 * Seconds past the minute, which the export leaves out. An entry's id holds the
 * time it was first given, so entries of the same minute keep their order.
 */
function secondsFrom(id: string, timestamp: number): number {
  try {
    const late = parse(id.slice(ENTRY_NAMESPACE.length)).ts.getTime() - timestamp
    // Ids are rounded to full seconds, so it can be the next minute already
    return late > 0 && late <= 60_000 ? Math.min(late, 59_999) : 0
  } catch {
    return 0
  }
}

function locationOf(properties: Properties): EntryLocation | undefined {
  const parts = [properties.coordinates, properties.location]
    .map((value) => (Array.isArray(value) ? value.map(text) : text(value).split(',')))
    .find((pair) => pair.length === 2 && pair.every((n) => /^\s*-?\d+(\.\d+)?\s*$/.test(n)))
  if (!parts) return undefined
  const [latitude, longitude] = parts.map(Number)
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return undefined
  const name = text(properties.place)
  const address = text(properties.address) || name || `${latitude}, ${longitude}`
  return { latitude, longitude, address, ...(name && { name }) }
}

const ownId = (properties: Properties, type: string, namespace: string): string | null => {
  const id = text(properties.id)
  return properties.type === type && id.startsWith(namespace) && /^[a-z]+\/[\w-]+$/.test(id)
    ? id
    : null
}

/** Finds the files that notes name, by path or, as in Obsidian, only by name. */
class Files {
  private byPath = new Map<string, VaultFile>()
  private byName = new Map<string, VaultFile>()

  constructor(files: VaultFile[]) {
    for (const file of files) {
      const key = file.path.toLowerCase()
      this.byPath.set(key, file)
      if (!this.byName.has(baseName(key))) this.byName.set(baseName(key), file)
    }
  }

  find(target: string, notePath: string): VaultFile | undefined {
    const wanted = target.normalize('NFC').toLowerCase()
    const steps = wanted.startsWith('/') ? [] : notePath.toLowerCase().split('/').slice(0, -1)
    for (const step of wanted.split('/')) {
      if (step === '..') steps.pop()
      else if (step && step !== '.') steps.push(step)
    }
    return (
      this.byPath.get(steps.join('/')) ??
      this.byPath.get(wanted.replace(/^\/+/, '')) ??
      this.byName.get(baseName(wanted))
    )
  }
}

function typeOfFile(name: string, own: boolean): string | null {
  const ending = name.split('.').pop()!.toLowerCase()
  if (PICTURE_TYPES[ending]) return PICTURE_TYPES[ending]
  const audio = audioTypeOf(name)
  if (audio) return audio
  // Usually videos, but the diary and Obsidian also record sound in them
  if ((own || /^recording/i.test(name)) && /^(webm|mp4)$/.test(ending)) return `audio/${ending}`
  return own ? 'application/octet-stream' : null
}

/** A note of the vault, read as far as the date. */
interface Note {
  file: VaultFile
  name: string
  properties: Properties
  body: string
}

/**
 * Works out what the files hold that the diary doesn't. Every source is one ZIP
 * or folder, as notes only link to files in their own.
 */
export async function planImport(
  sources: VaultFile[][],
  diary: Diary,
  onProgress?: (done: number, total: number) => void,
): Promise<ImportPlan> {
  const plan: ImportPlan = { entries: [], pages: [], existing: 0, undated: [], leftOut: [] }
  const seen = new Set<string>()
  const byObsidianTag = new Map(diary.tags.map((tag) => [obsidianTag(tag).toLowerCase(), tag]))
  const total = sources.flat().filter((f) => /\.md$/i.test(f.path)).length
  let done = 0

  for (const source of sources) {
    const all = source.map((f) => ({ path: f.path.normalize('NFC'), read: f.read }))
    const app = all.some((f) => f.path.includes('.obsidian/')) ? 'Obsidian' : 'Markdown'
    // Settings, the trash and what macOS adds to a ZIP
    const visible = all.filter((f) => !/(^|\/)(\.|__MACOSX\/)/.test(f.path))
    const files = new Files(visible)
    const notes: Note[] = []
    for (const file of visible.filter((f) => /\.md$/i.test(f.path))) {
      const content = await (await file.read()).text()
      notes.push({ file, name: withoutEnding(baseName(file.path)), ...splitNote(content) })
      done++
      onProgress?.(done, total)
    }
    notes.sort((a, b) => (a.file.path < b.file.path ? -1 : 1))
    // The one folder that everything is in says nothing
    const roots = new Set(visible.map((f) => (f.path.includes('/') ? f.path.split('/')[0] : '')))
    const depth = roots.size === 1 && !roots.has('') ? 1 : 0

    const attach = (note: Note, embeds: Embed[], own: boolean, prefix: string) => {
      const found = new Map<VaultFile, ImportFile>()
      const titles: Record<string, string> = {}
      const names = new Set<string>()
      for (const { target, title } of embeds) {
        const file = files.find(target, note.file.path)
        const contentType = file && typeOfFile(baseName(file.path), own)
        if (!file || !contentType) {
          plan.leftOut.push(target)
          continue
        }
        let added = found.get(file)
        if (!added) {
          let name = baseName(file.path)
          if (own && name.startsWith(`${prefix}-`)) name = name.slice(prefix.length + 1)
          for (let n = 2; names.has(name); n++) name = `${n}-${baseName(file.path)}`
          names.add(name)
          found.set(file, (added = { file, name, contentType, ready: own }))
        }
        if (title) titles[added.name] = title
      }
      const cover = linked(note.properties.cover)
      const main = cover && files.find(cover, note.file.path)
      return { files: [...found.values()], titles, main: main ? found.get(main)?.name : undefined }
    }

    // Collections first, as entries go by the tags of those there are
    const pageIds = new Map<string, string>()
    const ownPages: { note: Note; id: string }[] = []
    for (const note of notes) {
      const id = ownId(note.properties, 'collection', PAGE_NAMESPACE)
      if (!id) continue
      const tag = text(note.properties.collection_tag)
      // A tag belongs to one collection only
      const same = tag && diary.pages.find((p) => p.tag === tag)
      pageIds.set(note.name.toLowerCase(), same ? same._id : id)
      if (!same && !diary.ids.has(id) && !seen.has(id)) ownPages.push({ note, id })
      seen.add(id)
    }
    for (const { note, id } of ownPages) {
      const { properties: p } = note
      const { html, embeds } = markdownToHtml(note.body, { emptyLines: true })
      const { files: pageFiles, main } = attach(note, embeds, true, note.name.replace(/ /g, '-'))
      const partOf = list(p.part_of)
        .map((name) => pageIds.get(linked(name).toLowerCase()))
        .filter((other): other is string => !!other && other !== id)
      const details = list(p.details).map((line): PageDetail => {
        const at = line.indexOf(':')
        return at === -1
          ? { label: '', value: line }
          : { label: line.slice(0, at).trim(), value: line.slice(at + 1).trim() }
      })
      const date = (value: unknown) => {
        const written = text(value)
        return parsePartialDate(written) ? written : undefined
      }
      const chapter = text(p.chapter)
      const page: Page = {
        _id: id,
        kind: text(p.kind) || 'other',
        title: text(p.title) || note.name,
        content: html,
        tag: text(p.collection_tag) || undefined,
        partOf: partOf.length ? partOf : undefined,
        group: text(p.group) || undefined,
        // The diary may have a page of its keeper already
        self: (isTrue(p.me) && !diary.pages.some((other) => other.self)) || undefined,
        born: date(p.born),
        died: date(p.died),
        start: date(p.start),
        end: date(p.end),
        ongoing: isTrue(p.ongoing) || undefined,
        chapter: chapter ? chapter === 'yes' : undefined,
        details: details.length ? details : undefined,
        cover: main,
        restricted: isTrue(p.locked) || undefined,
      }
      plan.pages.push({ page, files: pageFiles })
    }

    const perDay = new Map<string, number>()
    const perName = new Map<string, number>()
    for (const note of notes) {
      const { properties: p } = note
      if (ownId(p, 'collection', PAGE_NAMESPACE)) continue
      const id = ownId(p, 'entry', ENTRY_NAMESPACE)
      const own = !!id
      const inName = splitName(note.name)
      const when: NoteTime | null =
        parseNoteDate(p.date) ??
        (inName.day ? { day: inName.day } : null) ??
        parseNoteDate(p.created)
      if (!when) {
        plan.undated.push(note.file.path)
        continue
      }
      when.time ??= parseTime(text(p.time))
      when.offset ??= parseOffset(text(p.utc_offset))
      const order = perDay.get(when.day) ?? 0
      perDay.set(when.day, order + 1)
      const time = timeOf(when, order)
      if (id && when.time) time.timestamp += secondsFrom(id, time.timestamp)

      const seed = `${when.day}/${note.name.toLowerCase()}`
      const copy = perName.get(seed) ?? 0
      perName.set(seed, copy + 1)
      const _id = id ?? (await noteId(`${seed}/${copy}`, time.timestamp))
      if (seen.has(_id)) continue
      seen.add(_id)
      if (diary.ids.has(_id)) {
        plan.existing++
        continue
      }

      let { body } = note
      let title = text(p.title)
      if (!own) {
        title ||= inName.rest
        // Many notes begin with their title once more
        const heading = /^\s*# +(.+?)(?: +#+)? *(?:\n|$)/.exec(body)
        if (heading && (!title || [title, note.name].includes(heading[1]))) {
          title ||= heading[1].replace(/[*_`]/g, '')
          body = body.slice(heading[0].length)
        }
      }
      const { html, embeds, tags: written } = markdownToHtml(body, { emptyLines: own })
      const { files: entryFiles, titles, main } = attach(note, embeds, own, when.day)

      const listed = list(own ? (p.tag_names ?? p.tags) : (p.tags ?? p.tag))
      const tags = own
        ? listed
        : [...listed.flatMap((tag) => tag.split(/[\s,]+/)), ...written]
            .map((tag) => tag.replace(/^#/, ''))
            .filter(Boolean)
            // "Jonas-Weber" is how Obsidian writes the diary's tag "Jonas Weber"
            .map((tag) => findTag(tag, diary.tags) ?? byObsidianTag.get(tag.toLowerCase()) ?? tag)
      const created = Date.parse(text(p.created))
      const modified = Date.parse(text(p.modified))
      const importedFrom = own ? text(p.imported_from) : app
      const location = locationOf(p)
      const entry: Entry = {
        _id,
        date: new Date(time.timestamp).toISOString(),
        ...time,
        ...(own && created && { createdAt: created }),
        ...(own && modified && { modifiedAt: modified }),
        ...(importedFrom && { importedFrom }),
        title,
        content: html,
        wordCount: calculateWordCount(html),
        favorite: isTrue(p.favorite),
        ...(isTrue(p.milestone) && { milestone: true }),
        ...(location && { location }),
        tags: [...new Set(tags)],
        restricted: own && isTrue(p.locked),
        ...(main && { photoView: { main } }),
        ...(Object.keys(titles).length && { attachmentTitles: titles }),
      }
      const folder = note.file.path.split('/').slice(depth, -1)[0] ?? ''
      plan.entries.push({ entry, files: entryFiles, folder: own ? null : folder })
    }
  }
  plan.entries.sort((a, b) => a.entry.timestamp - b.entry.timestamp)
  return plan
}
