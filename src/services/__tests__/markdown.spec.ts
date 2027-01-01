import { describe, expect, it } from 'vitest'
import type { Entry } from '@/types'
import type { Page } from '@/types/page'
import { BlobSink, type BackupAttachment } from '../backup'
import { MarkdownWriter, frontMatter, obsidianTag } from '../markdown'
import { unzip } from './unzip'

const labels = {
  entries: 'Einträge',
  collections: 'Sammlungen',
  files: 'Dateien',
  kinds: { journey: 'Reisen', person: 'Personen', other: 'Sonstiges' },
}
const file = (name: string, contentType: string): BackupAttachment => ({
  name,
  contentType,
  data: new Blob([name]),
})
const page = (id: string, fields: Partial<Page>): Page => ({
  _id: `pages/${id}`,
  kind: 'other',
  title: id,
  content: '',
  ...fields,
})

type Item = [Partial<Entry>, BackupAttachment[]?]

async function write(items: Item[], pages: Page[] = [], covers: BackupAttachment[] = []) {
  const sink = new BlobSink()
  const writer = new MarkdownWriter(sink, { title: 'Tagebuch', period: '2026', labels }, pages)
  for (const [i, [fields, attachments = []]] of items.entries()) {
    const time = fields.timestamp ?? new Date(2026, 8, 3, 9, 5).getTime()
    const entry = { _id: `entries/${i}`, title: '', content: '', timestamp: time, ...fields }
    await writer.addEntry(entry as Entry, time, attachments)
  }
  for (const p of writer.usedPages()) await writer.addPage(p, covers)
  await writer.finish()
  const files = await unzip(sink.result())
  return {
    names: [...files.keys()].map((n) => n.replace('Tagebuch 2026/', '')),
    text: (name: string) => new TextDecoder().decode(files.get(`Tagebuch 2026/${name}`)),
  }
}

describe('Markdown export', () => {
  it('writes an entry with its data, text and files', async () => {
    const { names, text } = await write(
      [
        [
          {
            title: 'Was: "jetzt"?',
            content: '<p>Hallo <strong>Welt</strong></p>',
            utcOffset: 120,
            tags: ['Albanien 2022-09', 'Hiking'],
            location: { latitude: 41.3, longitude: 19.8, address: 'Tirana, Albania', name: 'Café' },
            favorite: true,
            milestone: false,
            createdAt: Date.UTC(2026, 8, 4, 1, 2, 3),
            importedFrom: 'Journey',
            attachmentTitles: { 'b (1).webp': 'Am [Meer]' },
            photoView: { main: 'b (1).webp' },
          },
          [
            file('a.JPG', 'image/jpeg'),
            file('b (1).webp', 'image/webp'),
            file('memo', 'audio/mpeg'),
          ],
        ],
      ],
      [page('1', { kind: 'journey', title: 'Quer durch Albanien', tag: 'Albanien 2022-09' })],
    )
    expect(names).toEqual([
      'Dateien/2026/2026-09-03-a.jpg',
      'Dateien/2026/2026-09-03-b-1.webp',
      'Dateien/2026/2026-09-03-memo.mp3',
      'Einträge/2026/2026-09-03 Was jetzt.md',
      'Sammlungen/Reisen/Quer durch Albanien.md',
    ])
    expect(text('Einträge/2026/2026-09-03 Was jetzt.md')).toBe(`---
type: "entry"
title: "Was: \\"jetzt\\"?"
date: 2026-09-03
time: "09:05"
utc_offset: "+02:00"
tags:
  - "Albanien-2022-09"
  - "Hiking"
tag_names:
  - "Albanien 2022-09"
  - "Hiking"
collections:
  - "[[Quer durch Albanien]]"
place: "Café"
address: "Tirana, Albania"
coordinates:
  - "41.3"
  - "19.8"
favorite: true
cover: "[[2026-09-03-b-1.webp]]"
created: "2026-09-04T01:02:03.000Z"
imported_from: "Journey"
id: "entries/0"
---

Hallo **Welt**

![Am \\[Meer\\]](../../Dateien/2026/2026-09-03-b-1.webp)

![](../../Dateien/2026/2026-09-03-a.jpg)

![](../../Dateien/2026/2026-09-03-memo.mp3)
`)
  })

  it('names entries by their day, and every file only once', async () => {
    const { names, text } = await write([
      [{ timeUnknown: true }],
      [{ title: 'Tea' }, [file('x.jpg', 'image/jpeg')]],
      [{ title: 'tea' }, [file('X.jpg', 'image/jpeg')]],
      [{}],
    ])
    expect(names).toEqual([
      'Einträge/2026/2026-09-03.md',
      'Dateien/2026/2026-09-03-x.jpg',
      'Einträge/2026/2026-09-03 Tea.md',
      'Dateien/2026/2026-09-03-X-2.jpg',
      'Einträge/2026/2026-09-03 tea 2.md',
      'Einträge/2026/2026-09-03 2.md',
    ])
    expect(text('Einträge/2026/2026-09-03.md')).not.toContain('time:')
    expect(text('Einträge/2026/2026-09-03 tea 2.md')).toContain('2026-09-03-X-2.jpg)')
  })

  it('writes the collections of the entries and those they belong to', async () => {
    const { names, text } = await write(
      [[{ tags: ['Anna'] }]],
      [
        page('family', { title: 'Family' }),
        page('unused', { title: 'Unused', tag: 'x' }),
        page('anna', {
          kind: 'person',
          title: 'Anna / Mum',
          tag: 'Anna',
          content: '<p>About</p>',
          partOf: ['pages/family', 'pages/gone'],
          born: '--06-12',
          chapter: false,
          details: [{ label: 'Likes', value: 'tea: green' }],
          cover: 'cover-1',
        }),
      ],
      [file('cover-1', 'image/jpeg')],
    )
    expect(names.filter((n) => n.endsWith('.md'))).toEqual([
      'Einträge/2026/2026-09-03.md',
      'Sammlungen/Sonstiges/Family.md',
      'Sammlungen/Personen/Anna Mum.md',
    ])
    expect(text('Sammlungen/Personen/Anna Mum.md')).toBe(`---
type: "collection"
kind: "person"
title: "Anna / Mum"
collection_tag: "Anna"
part_of:
  - "[[Family]]"
born: "--06-12"
chapter: "no"
details:
  - "Likes: tea: green"
cover: "[[Anna-Mum-cover-1.jpg]]"
id: "pages/anna"
---

About

![](../../Dateien/Sammlungen/Anna-Mum-cover-1.jpg)
`)
  })

  it('makes tags Obsidian accepts', () => {
    expect(['Jonas Weber', '1984', 'a/b', 'R&D, etc.', '🏔 Berge', '?!'].map(obsidianTag)).toEqual([
      'Jonas-Weber',
      '_1984',
      'a/b',
      'R-D-etc',
      '🏔-Berge',
      '',
    ])
  })

  it('leaves out empty properties', () => {
    expect(frontMatter({ a: undefined, b: '', c: [], d: false, e: 0 })).toBe('---\ne: 0\n---\n')
  })
})
