/**
 * Exports the diary as a folder of Markdown files, packed as a ZIP, that
 * Obsidian opens as a vault: a file per entry and per collection, with their
 * data as properties (YAML) at the top.
 *
 *   <title>/<entries>/2026/2026-12-31 Title.md
 *   <title>/<collections>/<journeys>/Norway by car.md
 *   <title>/<files>/2026/2026-12-31-photo.jpg
 *
 * The names of folders are in the user's language, those of the properties
 * always the same, so that an import can rely on them. Entries link to their
 * collections, and Obsidian lists them there as backlinks.
 *
 * Unlike a backup, the result is readable by anyone who has the file.
 */
import type { Entry } from '@/types'
import type { Page } from '@/types/page'
import { audioTypeOf } from '@/utils/audioAttachment'
import { reachable } from '@/utils/collectionTree'
import { offsetOf } from '@/utils/entryTime'
import { localDateKey } from '@/utils/localDate'
import { ZipWriter } from '@/utils/zip'
import type { BackupAttachment, BackupSink } from './backup'
import { bookFileName } from './book'
import { htmlToMarkdown } from './htmlToMarkdown'

export interface MarkdownLabels {
  entries: string
  collections: string
  /** Folder of pictures and recordings */
  files: string
  /** Folders of the collections, by kind */
  kinds: Record<string, string>
}

export interface MarkdownOptions {
  title: string
  /** e.g. "2024 – 2026" */
  period: string
  labels: MarkdownLabels
}

type Property = string | number | boolean | string[] | undefined

/** Properties at the top of a file. Empty ones are left out. */
export function frontMatter(properties: Record<string, Property>): string {
  // JSON's texts are also valid in YAML, whatever they contain
  const text = (value: string | number | boolean) => JSON.stringify(value)
  const lines = Object.entries(properties).flatMap(([name, value]) => {
    if (value === undefined || value === '' || value === false) return []
    if (!Array.isArray(value)) return `${name}: ${text(value)}`
    return value.length ? [`${name}:`, ...value.map((v) => `  - ${text(v)}`)] : []
  })
  return `---\n${lines.join('\n')}\n---\n`
}

/**
 * A tag in the form Obsidian knows: no spaces or punctuation apart from "_",
 * "-" and "/", and not only digits. Empty if nothing is left.
 */
export function obsidianTag(tag: string): string {
  const clean = tag
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}\p{Extended_Pictographic}\p{Join_Control}_/-]+/gu, '-')
    .replace(/^[-/]+|[-/]+$/g, '')
  return /^\d+$/.test(clean) ? `_${clean}` : clean
}

/** Text as (part of) a file name on any system, which Obsidian can also link to. */
function fileName(text: string, maxLength = 80): string {
  const clean = text
    .normalize('NFC')
    .replace(/[\\/:*?"<>|#^[\]\p{Cc}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return Array.from(clean)
    .slice(0, maxLength)
    .join('')
    .replace(/^[. ]+|[. ]+$/g, '')
}

/** Names Windows keeps for devices */
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i

const PICTURES: Record<string, string> = { jpeg: 'jpg', 'svg+xml': 'svg' }
const RECORDINGS: Record<string, string> = { mpeg: 'mp3', mp4: 'm4a', 'x-m4a': 'm4a' }

function extensionOf(att: BackupAttachment): string {
  const audio = audioTypeOf(att.name, att.contentType)
  const subtype = (audio ?? att.contentType).split(';')[0].split('/')[1] ?? ''
  const ext = (audio ? RECORDINGS : PICTURES)[subtype] ?? subtype
  return ext.replace(/[^a-z0-9]/gi, '') || 'bin'
}

const offsetText = (minutes: number) => {
  const total = Math.round(Math.abs(minutes))
  const two = (n: number) => String(n).padStart(2, '0')
  return `${minutes < 0 ? '-' : '+'}${two(Math.floor(total / 60))}:${two(total % 60)}`
}

const isoTime = (timestamp: number | undefined) =>
  timestamp === undefined ? undefined : new Date(timestamp).toISOString()

const wikiLink = (name: string) => `[[${name}]]`

/** Every part ends with a line break, and an empty line separates them. */
const joinParts = (...parts: string[]) => parts.filter(Boolean).join('\n')

const withLineEnd = (text: string) => (text ? `${text}\n` : '')

/** Writes the files into `sink`. Add all entries, then `usedPages`, then call `finish`. */
export class MarkdownWriter {
  private zip: ZipWriter
  private root: string
  /** Every file name in lower case, as links in Obsidian go by name only */
  private taken = new Set<string>()
  private pageNames = new Map<string, string>()
  private used = new Set<string>()

  /** `pages` are all collections that may be named in the export. */
  constructor(
    sink: BackupSink,
    private options: MarkdownOptions,
    private pages: Page[],
  ) {
    this.zip = new ZipWriter(sink)
    this.root = `${bookFileName(options.title, options.period, 'html').slice(0, -4)}/`
    for (const page of pages) {
      const name = fileName(page.title) || fileName(page.tag ?? '') || options.labels.collections
      this.pageNames.set(page._id, this.unique(RESERVED.test(name) ? `${name}_` : name, '.md'))
    }
  }

  /** The name without its ending, with a number if there is one like it already. */
  private unique(name: string, ending: string): string {
    for (let n = 1; ; n++) {
      const candidate = n === 1 ? name : `${name} ${n}`
      const key = (candidate + ending).toLowerCase()
      if (this.taken.has(key)) continue
      this.taken.add(key)
      return candidate
    }
  }

  /** Adds the files and returns their names, by attachment name. */
  private async addFiles(
    attachments: BackupAttachment[],
    folder: string,
    prefix: string,
  ): Promise<Map<string, string>> {
    const names = new Map<string, string>()
    for (const att of attachments) {
      const [, base, ending] = /^(.*?)(\.[a-z0-9]{1,5})?$/is.exec(att.name)!
      const ext = ending?.toLowerCase() ?? `.${extensionOf(att)}`
      // Without spaces and brackets, links to them work everywhere
      const clean = fileName(base, 60).replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-')
      const name =
        this.unique(`${prefix}-${clean}`.replace(/-+$/, ''), ext).replace(/ /g, '-') + ext
      await this.zip.add(
        `${this.root}${folder}/${name}`,
        new Uint8Array(await att.data.arrayBuffer()),
      )
      names.set(att.name, name)
    }
    return names
  }

  private embed(name: string, folder: string, title = ''): string {
    const alt = title.replace(/[\\[\]|<*_`]/g, '\\$&')
    return `![${alt}](${encodeURI(`../../${folder}/${name}`)})\n`
  }

  /** `time` is when it was on the clock where it was written, see `entryTime`. */
  async addEntry(entry: Entry, time: number, attachments: BackupAttachment[]): Promise<void> {
    const { labels } = this.options
    const day = localDateKey(time)
    const year = day.slice(0, -6)
    const clock = new Date(time)
    const minutes = `${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}`

    const folder = `${labels.files}/${year}`
    const files = await this.addFiles(attachments, folder, day)
    const main = files.get(entry.photoView?.main ?? '')
    // The one shown first in the diary also comes first here
    const ordered = [...files].sort(([, a], [, b]) => Number(b === main) - Number(a === main))

    const collections = this.pages.filter((p) => p.tag && entry.tags?.includes(p.tag))
    collections.forEach((p) => this.used.add(p._id))
    const names = entry.tags ?? []
    const tags = [...new Set(names.map(obsidianTag).filter(Boolean))]
    const { location } = entry

    const properties = frontMatter({
      type: 'entry',
      title: entry.title,
      date: day,
      time: entry.timeUnknown ? undefined : minutes,
      utc_offset: offsetText(offsetOf({ ...entry, timestamp: entry.timestamp ?? time })),
      tags,
      // As they are in the diary, if Obsidian doesn't allow one of them
      tag_names: names.some((name, i) => name !== tags[i]) ? names : undefined,
      collections: collections.map((p) => wikiLink(this.pageNames.get(p._id)!)),
      place: location?.name,
      address: location?.address,
      coordinates: location && [String(location.latitude), String(location.longitude)],
      favorite: entry.favorite,
      milestone: entry.milestone,
      locked: entry.restricted,
      cover: main && wikiLink(main),
      created: isoTime(entry.createdAt),
      modified: isoTime(entry.modifiedAt),
      imported_from: entry.importedFrom,
      id: entry._id,
    }).replace(/^date: "(.*)"$/m, 'date: $1')

    const title = fileName(entry.title ?? '')
    const name = this.unique(title ? `${day} ${title}` : day, '.md')
    await this.zip.add(
      `${this.root}${labels.entries}/${year}/${name}.md`,
      joinParts(
        properties,
        withLineEnd(htmlToMarkdown(entry.content ?? '')),
        ...ordered.map(([att, file]) => this.embed(file, folder, entry.attachmentTitles?.[att])),
      ),
    )
  }

  /** The collections of the entries added so far, and those they belong to. */
  usedPages(): Page[] {
    const byId = new Map(this.pages.map((p) => [p._id, p]))
    const ids = reachable([...this.used], (id) => byId.get(id)?.partOf ?? [])
    return this.pages.filter((p) => ids.has(p._id))
  }

  async addPage(page: Page, attachments: BackupAttachment[]): Promise<void> {
    const { labels } = this.options
    const name = this.pageNames.get(page._id)!
    const folder = `${labels.files}/${labels.collections}`
    const files = await this.addFiles(attachments, folder, fileName(name).replace(/ /g, '-'))
    const cover = files.get(page.cover ?? '')
    const properties = frontMatter({
      type: 'collection',
      kind: page.kind,
      title: page.title,
      collection_tag: page.tag,
      part_of: (page.partOf ?? [])
        .map((id) => this.pageNames.get(id))
        .filter((n): n is string => !!n)
        .map(wikiLink),
      group: page.group,
      me: page.self,
      born: page.born,
      died: page.died,
      start: page.start,
      end: page.end,
      ongoing: page.ongoing,
      // Unlike the others, "false" says something here: never show it as a chapter
      chapter: page.chapter === undefined ? undefined : page.chapter ? 'yes' : 'no',
      details: page.details?.map(({ label, value }) => `${label}: ${value}`),
      locked: page.restricted,
      cover: cover && wikiLink(cover),
      id: page._id,
    })
    await this.zip.add(
      `${this.root}${labels.collections}/${labels.kinds[page.kind] ?? labels.kinds.other}/${name}.md`,
      joinParts(
        properties,
        withLineEnd(htmlToMarkdown(page.content ?? '')),
        ...[...files.values()].map((file) => this.embed(file, folder)),
      ),
    )
  }

  finish(): Promise<void> {
    return this.zip.finish()
  }
}
