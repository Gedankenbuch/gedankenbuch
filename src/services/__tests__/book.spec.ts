import { describe, it, expect } from 'vitest'
import type { Entry } from '@/types'
import { BlobSink } from '../backup'
import { BookWriter, bookFileName, entryContentToXhtml, monthKey, type BookFormat } from '../book'
import { unzip } from './unzip'

const labels = {
  contents: 'Contents',
  cover: 'Cover',
  photo: 'Photo',
  tags: 'Tags',
  previous: 'Previous month',
  next: 'Next month',
  audioOmitted: 'Audio only in the app',
}
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])

const entry = (date: Date, fields: Partial<Entry>): Entry => ({
  _id: `entries/${date.getTime()}`,
  date: date.toISOString(),
  timestamp: date.getTime(),
  title: '',
  content: '',
  wordCount: 0,
  ...fields,
})

async function makeBook(format: BookFormat) {
  const entries = [
    entry(new Date(2025, 10, 30, 23, 30), { title: 'A & B <c>', content: 'bare <b>text</b>' }),
    entry(new Date(2025, 11, 1, 0, 30), {
      content: '<p>early</p>',
      tags: ['x', 'y'],
      attachmentTitles: { 'a.jpg': 'Sea & sky', 'v.webm': 'First words' },
    }),
    entry(new Date(2025, 11, 1, 9, 0), { content: '<p>later</p>', favorite: true }),
    entry(new Date(2026, 0, 5), { content: '<p>new year</p>', timeUnknown: true }),
  ]
  const sink = new BlobSink()
  const book = await BookWriter.create(sink, {
    format,
    title: 'My diary',
    period: '2025–2026',
    locale: 'en',
    timeFormat: '24h',
    labels,
    cover: format === 'epub' ? JPEG : null,
    months: [...new Set(entries.map((e) => monthKey(e.timestamp)))],
  })
  for (const [i, e] of entries.entries()) {
    const attachments =
      i === 1
        ? [
            { name: 'a.jpg', contentType: 'image/jpeg', data: new Blob([JPEG]) },
            { name: 'v.webm', contentType: 'audio/webm;codecs=opus', data: new Blob(['sound']) },
            { name: 'odd.xyz', contentType: 'image/xyz', data: new Blob(['?']) },
          ]
        : []
    await book.addEntry(e, attachments)
  }
  const result = await book.finish()
  const files = await unzip(sink.result())
  const text = (name: string) => new TextDecoder().decode(files.get(name))
  return { files, text, result }
}

function expectWellFormed(xml: string) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  expect(doc.querySelector('parsererror')?.textContent).toBeUndefined()
  return doc
}

describe('book export', () => {
  it('writes an EPUB with one chapter per month', async () => {
    const { files, text, result } = await makeBook('epub')
    expect([...files.keys()][0]).toBe('mimetype')
    expect(text('mimetype')).toBe('application/epub+zip')
    for (const name of files.keys()) {
      if (/\.(xhtml|opf|ncx|xml)$/.test(name)) expectWellFormed(text(name))
    }
    expect([...files.keys()].filter((n) => n.includes('chapters/'))).toEqual([
      'OEBPS/chapters/2025-11.xhtml',
      'OEBPS/chapters/2025-12.xhtml',
      'OEBPS/chapters/2026-01.xhtml',
    ])
    expect(text('OEBPS/chapters/2025-11.xhtml')).toContain('A &amp; B &lt;c&gt;')

    const december = text('OEBPS/chapters/2025-12.xhtml')
    expect(december).toContain('<h1>December 2025</h1>')
    // Two entries on one day share its heading
    expect(december.match(/<h2>/g)).toHaveLength(1)
    expect(december.indexOf('early')).toBeLessThan(december.indexOf('later'))
    expect(december).toContain('Tags: x, y')
    expect(december).toContain('<p class="meta">00:30 · ')
    expect(december).toContain('../images/00001.jpg')
    expect(december).toContain('alt="Sea &amp; sky"/><figcaption>Sea &amp; sky</figcaption>')
    expect(december).toContain(labels.audioOmitted)
    expect(files.get('OEBPS/images/00001.jpg')).toEqual(JPEG)
    expect(result.skippedAttachments).toBe(1)

    // Every file is listed in the manifest, and nothing else is
    const opf = expectWellFormed(text('OEBPS/content.opf'))
    const listed = [...opf.getElementsByTagName('item')].map((i) => i.getAttribute('href'))
    const packed = [...files.keys()]
      .filter((n) => n.startsWith('OEBPS/') && !n.endsWith('.opf'))
      .map((n) => n.slice('OEBPS/'.length))
    expect(listed.sort()).toEqual(packed.sort())
    // Contents are grouped by year
    expect(text('OEBPS/nav.xhtml')).toContain('<span>2025</span>')
  })

  it('leaves out the time of an entry that has none', async () => {
    const { text } = await makeBook('epub')
    const meta = (month: string) =>
      /<p class="meta">([^<]*)/.exec(text(`OEBPS/chapters/${month}.xhtml`))?.[1]
    expect(meta('2025-11')).toBe('23:30')
    expect(meta('2026-01')).toBeUndefined()
  })

  it('writes linked web pages with audio', async () => {
    const { files, text } = await makeBook('html')
    const root = 'My diary 2025–2026/'
    expect(text(`${root}index.html`)).toContain('href="chapters/2025-11.html"')
    const december = text(`${root}chapters/2025-12.html`)
    expect(december).toContain('href="2025-11.html"')
    expect(december).toContain('href="2026-01.html"')
    expect(december).toContain('First words<br/>')
    expect(december).toContain('src="../audio/00001.webm"')
    expect(new TextDecoder().decode(files.get(`${root}audio/00001.webm`))).toBe('sound')
  })

  it('turns entry HTML into safe, well-formed XHTML', () => {
    const xhtml = entryContentToXhtml(
      'one<br>two &nbsp;\u0001<script>alert(1)</script><h1 style="color:red">Head</h1>' +
        '<p onclick="x()"><a href="javascript:x()">bad</a> <a href="https://example.com/?a=1&b=2">good</a></p><p></p>',
    )
    const doc = expectWellFormed(xhtml)
    expect(xhtml).toContain('<p>one<br />two')
    expect(xhtml).not.toMatch(/script|onclick|style/)
    expect(xhtml).not.toContain('\u0001')
    expect(doc.querySelectorAll('h4')).toHaveLength(1)
    expect([...doc.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      'https://example.com/?a=1&b=2',
    ])
  })

  it('makes file names safe', () => {
    expect(bookFileName('Me / you: a "diary"', '2026', 'epub')).toBe('Me you a diary 2026.epub')
    expect(bookFileName('Tagebuch', '2026', 'html')).toBe('Tagebuch 2026.zip')
  })
})
