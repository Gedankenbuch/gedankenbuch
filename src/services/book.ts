/**
 * Exports the diary as a book with one chapter per month. The chapters are
 * plain XHTML pages, packaged either as an e-book (EPUB 3, with an EPUB 2
 * table of contents for older readers) or as a ZIP of web pages that any
 * browser opens offline.
 *
 * Unlike a backup, the result is readable by anyone who has the file.
 */
import { audioTypeOf, isAudioAttachment } from '@/utils/audioAttachment'
import DOMPurify from 'dompurify'
import type { Entry } from '@/types'
import { ZipWriter } from '@/utils/zip'
import { locationLabel } from '@/utils/locationLabel'
import { timeLocale, type TimeFormat } from '@/utils/timeFormat'
import type { BackupAttachment, BackupSink } from './backup'

export type BookFormat = 'epub' | 'html'

export interface BookLabels {
  contents: string
  cover: string
  photo: string
  tags: string
  previous: string
  next: string
  /** Shown in e-books, which can't play the app's recordings reliably. */
  audioOmitted: string
}

export interface BookOptions {
  format: BookFormat
  title: string
  /** e.g. "2024 – 2026" */
  period: string
  locale: string
  timeFormat: TimeFormat
  labels: BookLabels
  /** JPEG, or null for a book without a cover picture */
  cover?: Uint8Array<ArrayBuffer> | null
  /** Month keys (see `monthKey`) that will have entries, oldest first */
  months: string[]
}

export const BOOK_MIME: Record<BookFormat, string> = {
  epub: 'application/epub+zip',
  html: 'application/zip',
}

/** "2026-12" for a point in time, in the device's time zone like the timeline. */
export function monthKey(timestamp: number): string {
  const d = new Date(timestamp)
  return `${String(d.getFullYear()).padStart(4, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function bookFileName(title: string, period: string, format: BookFormat): string {
  const name = `${title} ${period}`
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return `${name}.${format === 'epub' ? 'epub' : 'zip'}`
}

/** Characters XML 1.0 does not allow, not even escaped. */
const NOT_XML = /[^\t\n\r\P{Cc}]|[\ufffe\uffff]/gu

function esc(text: string): string {
  return text
    .replace(NOT_XML, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const BLOCKS = 'p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote,pre,hr,div,table'
// prettier-ignore
export const ALLOWED_TAGS = [
  'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'hr', 'div',
  'table', 'thead', 'tbody', 'tr', 'td', 'th', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'del',
  'code', 'a', 'span', 'sub', 'sup', 'mark',
]

/** Entry HTML as well-formed XHTML that fits below an entry heading (h3). */
export function entryContentToXhtml(html: string): string {
  const fragment = DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ['href', 'start'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  })
  const doc = fragment!.ownerDocument
  const root = doc.createElement('div')
  root.className = 'text'

  // Early entries are bare text without paragraphs
  let paragraph: HTMLElement | null = null
  for (const node of Array.from(fragment!.childNodes)) {
    if (node instanceof Element ? node.matches(BLOCKS) : !node.textContent?.trim()) {
      paragraph = node instanceof Element ? null : paragraph
      if (paragraph) paragraph.append(node)
      else root.append(node)
      continue
    }
    if (!paragraph) root.append((paragraph = doc.createElement('p')))
    paragraph.append(node)
  }

  for (const h of Array.from(root.querySelectorAll('h1,h2,h3,h4,h5,h6'))) {
    const lower = doc.createElement(`h${Math.min(Number(h.tagName[1]) + 3, 6)}`)
    lower.append(...Array.from(h.childNodes))
    h.replaceWith(lower)
  }
  for (const a of Array.from(root.querySelectorAll('a'))) {
    let url: URL | null = null
    try {
      url = new URL(a.getAttribute('href') ?? '')
    } catch {
      // Relative links lead nowhere outside the app
    }
    if (url && ['http:', 'https:', 'mailto:'].includes(url.protocol)) {
      a.setAttribute('href', url.href)
    } else a.replaceWith(...Array.from(a.childNodes))
  }
  for (const p of Array.from(root.querySelectorAll('p'))) {
    // Blank lines the writer left on purpose
    if (!p.hasChildNodes()) p.append(doc.createElement('br'))
  }
  return new XMLSerializer().serializeToString(root).replace(NOT_XML, '')
}

type PictureType = { ext: string; mime: string }

/** Picture formats every e-book reader has to support, by their first bytes. */
function pictureType(b: Uint8Array): PictureType | null {
  if (b[0] === 0xff && b[1] === 0xd8) return { ext: 'jpg', mime: 'image/jpeg' }
  if (b[0] === 0x89 && b[1] === 0x50) return { ext: 'png', mime: 'image/png' }
  if (b[0] === 0x47 && b[1] === 0x49) return { ext: 'gif', mime: 'image/gif' }
  return null
}

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Uint8Array<ArrayBuffer> | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      async (blob) => resolve(blob && new Uint8Array(await blob.arrayBuffer())),
      'image/jpeg',
      0.85,
    )
  })
}

/** Converts e.g. WebP to JPEG. Null if the browser can't read the picture. */
async function convertToJpeg(data: Blob): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    const bitmap = await createImageBitmap(data)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    return await canvasToJpeg(canvas)
  } catch {
    return null
  }
}

/** Draws a plain typographic cover for the reader's library. */
export async function drawCover(
  title: string,
  period: string,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const [w, h] = [1200, 1800]
  canvas.width = w
  canvas.height = h
  ctx.fillStyle = '#23282f'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = '#c9a45c'
  ctx.lineWidth = 4
  ctx.strokeRect(70, 70, w - 140, h - 140)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#f6f1e6'

  const family = '"IBM Plex Serif", Georgia, serif'
  const maxWidth = w - 300
  let size = 130
  let lines: string[] = []
  for (; size >= 50; size -= 10) {
    ctx.font = `600 ${size}px ${family}`
    lines = []
    for (const word of title.split(/\s+/)) {
      const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word
      if (lines.length && ctx.measureText(joined).width <= maxWidth)
        lines[lines.length - 1] = joined
      else lines.push(word)
    }
    if (lines.length <= 5 && lines.every((l) => ctx.measureText(l).width <= maxWidth)) break
  }
  let y = 720 - ((lines.length - 1) * size * 1.2) / 2
  for (const line of lines) {
    ctx.fillText(line, w / 2, y, maxWidth)
    y += size * 1.2
  }
  ctx.fillStyle = '#c9a45c'
  ctx.fillRect(w / 2 - 80, y - size * 0.55, 160, 4)
  ctx.font = `400 64px ${family}`
  ctx.fillText(period, w / 2, y + 70, maxWidth)
  return canvasToJpeg(canvas)
}

const STYLE = `h1, h2, h3, h4, h5, h6 { line-height: 1.25; break-after: avoid; page-break-after: avoid; }
h1 { text-align: center; margin: 2em 0 1.5em; }
h2 { font-size: 1.1em; font-weight: normal; font-style: italic; margin: 2.5em 0 1em; padding-bottom: 0.3em; border-bottom: 1px solid #b8a88a; }
h3 { font-size: 1.3em; margin: 0 0 0.2em; }
article { margin: 0 0 2em; }
article + article { margin-top: 2em; }
.meta { font-size: 0.8em; opacity: 0.75; margin: 0 0 1em; }
.text p { margin: 0 0 0.8em; }
blockquote { margin: 1em 0 1em 1em; padding-left: 1em; border-left: 3px solid #b8a88a; font-style: italic; }
pre { white-space: pre-wrap; }
figure { margin: 1em 0; text-align: center; break-inside: avoid; page-break-inside: avoid; }
figcaption { font-size: 0.85em; margin-top: 0.4em; }
img { max-width: 100%; max-height: 90vh; height: auto; }
.cover { margin: 0; text-align: center; }
nav ol { list-style: none; padding-left: 1em; }
nav li { margin: 0.4em 0; }
`

const WEB_STYLE = `:root { color-scheme: light dark; }
body { max-width: 42rem; margin: 0 auto; padding: 1rem 1.25rem 4rem; font: 1.125rem/1.65 Georgia, serif; overflow-wrap: break-word; }
img { border-radius: 4px; }
audio { width: 100%; }
.period { text-align: center; margin-top: -1em; }
.pager { display: flex; justify-content: space-between; gap: 1em; font-size: 0.9em; }
@media print { .pager { display: none; } }
`

type Picture = PictureType & { path: string }

/** Writes a book into `sink`. Add entries oldest first, then call `finish`. */
export class BookWriter {
  private zip: ZipWriter
  /** Folder of the book's files inside the archive */
  private root: string
  private ext: string
  private pictures: Picture[] = []
  private audioCount = 0
  private month = ''
  private day = ''
  private body = ''
  private skipped = 0
  private written: string[] = []

  private constructor(
    sink: BackupSink,
    private options: BookOptions,
  ) {
    this.zip = new ZipWriter(sink)
    const epub = options.format === 'epub'
    this.root = epub
      ? 'OEBPS/'
      : `${bookFileName(options.title, options.period, 'html').slice(0, -4)}/`
    this.ext = epub ? 'xhtml' : 'html'
  }

  static async create(sink: BackupSink, options: BookOptions): Promise<BookWriter> {
    const book = new BookWriter(sink, options)
    const { zip, root } = book
    if (options.format === 'epub') {
      // Has to be the first file, so readers can recognise the format
      await zip.add('mimetype', BOOK_MIME.epub)
      await zip.add(
        'META-INF/container.xml',
        `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`,
      )
      await zip.add(`${root}style.css`, STYLE)
      if (options.cover) {
        await zip.add(`${root}cover.jpg`, options.cover)
        await zip.add(
          `${root}cover.xhtml`,
          book.page(
            options.title,
            `<section epub:type="cover" class="cover"><img src="cover.jpg" alt="${esc(options.labels.cover)}"/></section>`,
          ),
        )
      }
    } else {
      await zip.add(`${root}style.css`, STYLE + WEB_STYLE)
    }
    return book
  }

  private get isEpub() {
    return this.options.format === 'epub'
  }

  private page(title: string, body: string, up = ''): string {
    const lang = esc(this.options.locale)
    const ns = this.isEpub ? ' xmlns:epub="http://www.idpf.org/2007/ops"' : ''
    const head = this.isEpub ? '<?xml version="1.0" encoding="UTF-8"?>\n' : ''
    const viewport = this.isEpub
      ? ''
      : '<meta name="viewport" content="width=device-width, initial-scale=1"/>\n'
    return `${head}<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml"${ns} lang="${lang}" xml:lang="${lang}">
<head>
<meta charset="utf-8"/>
${viewport}<title>${esc(title)}</title>
<link rel="stylesheet" type="text/css" href="${up}style.css"/>
</head>
<body>
${body}
</body>
</html>
`
  }

  private format(timestamp: number, options: Intl.DateTimeFormatOptions): string {
    const locale = timeLocale(this.options.locale, this.options.timeFormat)
    return new Intl.DateTimeFormat(locale, options).format(new Date(timestamp))
  }

  private monthTitle(key: string): string {
    const [year, month] = key.split('-').map(Number)
    return this.format(new Date(year, month - 1, 1).getTime(), { month: 'long', year: 'numeric' })
  }

  private chapterPath(key: string): string {
    return `chapters/${key}.${this.ext}`
  }

  async addEntry(entry: Entry, attachments: BackupAttachment[]): Promise<void> {
    const { labels } = this.options
    const month = monthKey(entry.timestamp)
    if (month !== this.month) {
      await this.finishChapter()
      this.month = month
      this.day = ''
    }
    const day = this.format(entry.timestamp, { weekday: 'long', day: 'numeric', month: 'long' })
    if (day !== this.day) {
      this.day = day
      this.body += `<h2>${esc(day)}</h2>\n`
    }

    const media: string[] = []
    let omittedAudio = 0
    for (const att of attachments) {
      const isAudio = isAudioAttachment(att.name, att.contentType)
      const title = entry.attachmentTitles?.[att.name]
      if (isAudio && this.isEpub) omittedAudio++
      else if (isAudio) media.push(await this.addAudio(att, title))
      else media.push(await this.addPicture(att, title))
    }
    if (omittedAudio) media.push(`<p class="meta">${esc(labels.audioOmitted)}</p>\n`)

    const place = locationLabel(entry.location)
    const meta = [
      entry.timeUnknown
        ? ''
        : this.format(entry.timestamp, { hour: '2-digit', minute: '2-digit' }),
      place,
      entry.tags?.length ? `${labels.tags}: ${entry.tags.join(', ')}` : '',
      entry.favorite ? '★' : '',
    ].filter((s): s is string => !!s)

    this.body += `<article>
${entry.title ? `<h3>${esc(entry.title)}</h3>\n` : ''}${meta.length ? `<p class="meta">${meta.map(esc).join(' · ')}</p>\n` : ''}${media.join('')}${entryContentToXhtml(entry.content ?? '')}
</article>
`
  }

  private async addPicture(att: BackupAttachment, title?: string): Promise<string> {
    let bytes: Uint8Array<ArrayBuffer> | null = new Uint8Array(await att.data.arrayBuffer())
    let type = pictureType(bytes)
    if (!type) {
      bytes = await convertToJpeg(new Blob([bytes], { type: att.contentType }))
      type = { ext: 'jpg', mime: 'image/jpeg' }
    }
    if (!bytes) {
      this.skipped++
      return ''
    }
    const path = `images/${String(this.pictures.length + 1).padStart(5, '0')}.${type.ext}`
    await this.zip.add(this.root + path, bytes)
    this.pictures.push({ ...type, path })
    const caption = title ? `<figcaption>${esc(title)}</figcaption>` : ''
    return `<figure><img src="../${path}" alt="${esc(title ?? this.options.labels.photo)}"/>${caption}</figure>\n`
  }

  private async addAudio(att: BackupAttachment, title?: string): Promise<string> {
    const type = audioTypeOf(att.name, att.contentType) ?? 'audio/mpeg'
    const subtype = type.split(';')[0].split('/')[1]
    const ext =
      { mpeg: 'mp3', mp4: 'm4a', 'x-m4a': 'm4a' }[subtype] ?? subtype
    const path = `audio/${String(++this.audioCount).padStart(5, '0')}.${ext.replace(/[^a-z0-9]/gi, '')}`
    await this.zip.add(this.root + path, new Uint8Array(await att.data.arrayBuffer()))
    const caption = title ? `${esc(title)}<br/>` : ''
    return `<p>${caption}<audio controls="controls" src="../${path}"></audio></p>\n`
  }

  private async finishChapter(): Promise<void> {
    if (!this.month) return
    const title = this.monthTitle(this.month)
    let body = `<h1>${esc(title)}</h1>\n${this.body}`
    if (!this.isEpub) {
      const { months, labels } = this.options
      const at = months.indexOf(this.month)
      const link = (key: string | undefined, label: string) =>
        key
          ? `<a href="${key}.html" title="${esc(label)}">${esc(this.monthTitle(key))}</a>`
          : '<span></span>'
      const pager = `<nav class="pager">${link(months[at - 1], labels.previous)}
<a href="../index.html">${esc(labels.contents)}</a>
${link(months[at + 1], labels.next)}</nav>\n`
      body = pager + body + pager
    }
    await this.zip.add(this.root + this.chapterPath(this.month), this.page(title, body, '../'))
    this.written.push(this.month)
    this.body = ''
  }

  /** Months grouped by year, the way both tables of contents show them. */
  private years(): [string, string[]][] {
    const years = new Map<string, string[]>()
    for (const m of this.written) {
      const year = m.split('-')[0]
      years.set(year, [...(years.get(year) ?? []), m])
    }
    return [...years]
  }

  private contentsList(): string {
    const list = (months: string[]) =>
      `<ol>${months
        .map((m) => `<li><a href="${this.chapterPath(m)}">${esc(this.monthTitle(m))}</a></li>`)
        .join('\n')}</ol>`
    const years = this.years()
    if (years.length <= 1) return list(this.written)
    return `<ol>${years
      .map(([year, months]) => `<li><span>${Number(year)}</span>\n${list(months)}</li>`)
      .join('\n')}</ol>`
  }

  /** Completes the book. Returns how many attachments could not be included. */
  async finish(): Promise<{ skippedAttachments: number }> {
    await this.finishChapter()
    const { title, period, labels } = this.options
    if (this.isEpub) {
      await this.finishEpub()
    } else {
      await this.zip.add(
        `${this.root}index.html`,
        this.page(
          title,
          `<h1>${esc(title)}</h1>\n<p class="period">${esc(period)}</p>
<nav><h2>${esc(labels.contents)}</h2>\n${this.contentsList()}</nav>`,
        ),
      )
    }
    await this.zip.finish()
    return { skippedAttachments: this.skipped }
  }

  private async finishEpub(): Promise<void> {
    const { title, period, locale, labels, cover } = this.options
    const id = `urn:uuid:${crypto.randomUUID()}`
    const fullTitle = esc(`${title} ${period}`.trim())

    await this.zip.add(
      `${this.root}nav.xhtml`,
      this.page(
        labels.contents,
        `<nav epub:type="toc" id="toc"><h1>${esc(labels.contents)}</h1>\n${this.contentsList()}</nav>`,
      ),
    )

    let order = 0
    const years = this.years()
    const point = (label: string, src: string, children = '') =>
      `<navPoint id="n${++order}" playOrder="${order}"><navLabel><text>${esc(label)}</text></navLabel><content src="${src}"/>${children}</navPoint>\n`
    const points = (months: string[]) =>
      months.map((m) => point(this.monthTitle(m), this.chapterPath(m))).join('')
    const navMap =
      years.length <= 1
        ? points(this.written)
        : years
            .map(([year, months]) => {
              // A year has no page of its own: it opens its first month, and entries
              // with the same target must share one playOrder.
              const n = order + 1
              const children = points(months)
              return `<navPoint id="y${year}" playOrder="${n}"><navLabel><text>${Number(year)}</text></navLabel><content src="${this.chapterPath(months[0])}"/>\n${children}</navPoint>\n`
            })
            .join('')
    await this.zip.add(
      `${this.root}toc.ncx`,
      `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="${esc(locale)}">
<head><meta name="dtb:uid" content="${id}"/><meta name="dtb:depth" content="${years.length > 1 ? 2 : 1}"/><meta name="dtb:totalPageCount" content="0"/><meta name="dtb:maxPageNumber" content="0"/></head>
<docTitle><text>${fullTitle}</text></docTitle>
<navMap>
${navMap}</navMap>
</ncx>
`,
    )

    const coverItems = cover
      ? `<item id="cover-image" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>
<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>
`
      : ''
    await this.zip.add(
      `${this.root}content.opf`,
      `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="${esc(locale)}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="book-id">${id}</dc:identifier>
<dc:title>${fullTitle}</dc:title>
<dc:language>${esc(locale)}</dc:language>
<meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta>
${cover ? '<meta name="cover" content="cover-image"/>\n' : ''}</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
<item id="style" href="style.css" media-type="text/css"/>
${coverItems}${this.written
        .map(
          (m) =>
            `<item id="m${m}" href="${this.chapterPath(m)}" media-type="application/xhtml+xml"/>\n`,
        )
        .join('')}${this.pictures
        .map((p, i) => `<item id="i${i + 1}" href="${p.path}" media-type="${p.mime}"/>\n`)
        .join('')}</manifest>
<spine toc="ncx">
${cover ? '<itemref idref="cover"/>\n' : ''}<itemref idref="nav"/>
${this.written.map((m) => `<itemref idref="m${m}"/>\n`).join('')}</spine>
</package>
`,
    )
  }
}
