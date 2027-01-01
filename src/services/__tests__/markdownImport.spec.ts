import { describe, expect, it } from 'vitest'
import { generate } from 'xksuid'
import type { Entry } from '@/types'
import type { Page } from '@/types/page'
import { entryDate } from '@/utils/entryTime'
import { readZip } from '@/utils/unzip'
import { BlobSink, type BackupAttachment } from '../backup'
import { MarkdownWriter } from '../markdown'
import { parseNoteDate, planImport, splitNote, type Diary, type VaultFile } from '../markdownImport'

const nothing: Diary = { ids: new Set(), tags: [], pages: [] }

const vault = (files: Record<string, string>): VaultFile[] =>
  Object.entries(files).map(([path, content]) => ({
    path,
    read: () => Promise.resolve(new Blob([content])),
  }))

describe("importing the diary's own export", () => {
  const time = new Date(2026, 8, 3, 9, 5).getTime()
  const entry: Entry = {
    _id: 'entries/3OCQj7IMIoEcUwos61G7nfsePIP',
    date: new Date(time).toISOString(),
    timestamp: time,
    utcOffset: 0 - new Date(time).getTimezoneOffset(),
    createdAt: 1_788_000_000_000,
    modifiedAt: 1_788_000_100_000,
    importedFrom: 'Journey',
    title: 'Was: "jetzt"?',
    content: '<p>Hallo <strong>Welt</strong></p><p></p><p>#kein Tag</p>',
    wordCount: 3,
    favorite: true,
    milestone: true,
    restricted: true,
    tags: ['Albanien 2022-09', 'x'],
    location: { latitude: 41.3, longitude: 19.8, address: 'Tirana, Albania', name: 'Café' },
    attachmentTitles: { 'b-1.jpg': 'Am [Meer]' },
    photoView: { main: 'b-1.jpg' },
  }
  const day: Entry = {
    _id: 'entries/3OEXWF20SNqQzAsySR3KwdISCsy',
    date: '',
    timestamp: new Date(2026, 8, 4, 12).getTime(),
    utcOffset: entry.utcOffset,
    timeUnknown: true,
    title: '',
    content: '',
    wordCount: 0,
    favorite: false,
    restricted: false,
    tags: [],
  }
  day.date = new Date(day.timestamp).toISOString()
  const pages: Page[] = [
    { _id: 'pages/a1', kind: 'other', title: 'Family', content: '' },
    {
      _id: 'pages/b2',
      kind: 'person',
      title: 'Anna / Mum',
      content: '<p>About</p>',
      tag: 'x',
      partOf: ['pages/a1'],
      group: 'Home',
      self: true,
      born: '--06-12',
      start: '1994',
      ongoing: true,
      chapter: false,
      details: [{ label: 'Likes', value: 'tea: green' }],
      cover: 'cover-1',
      restricted: true,
    },
  ]
  const picture = (name: string): BackupAttachment => ({
    name,
    contentType: 'image/jpeg',
    data: new Blob([name]),
  })

  async function exported(): Promise<VaultFile[]> {
    const sink = new BlobSink()
    const labels = {
      entries: 'E',
      collections: 'C',
      files: 'F',
      kinds: { person: 'P', other: 'O' },
    }
    const writer = new MarkdownWriter(sink, { title: 'Diary', period: '2026', labels }, pages)
    await writer.addEntry(entry, entry.timestamp, [picture('a.jpg'), picture('b-1.jpg')])
    await writer.addEntry(day, day.timestamp, [])
    for (const page of pages) await writer.addPage(page, page.cover ? [picture(page.cover)] : [])
    await writer.finish()
    return readZip(sink.result())
  }

  const defined = (value: unknown) => JSON.parse(JSON.stringify(value))

  it('brings everything back', async () => {
    const plan = await planImport([await exported()], nothing)
    expect(plan.entries.map((e) => defined(e.entry))).toEqual([entry, day])
    expect(plan.entries[0].folder).toBeNull()
    const { files } = plan.entries[0]
    expect(files.map((f) => [f.name, f.contentType, f.ready])).toEqual([
      ['b-1.jpg', 'image/jpeg', true],
      ['a.jpg', 'image/jpeg', true],
    ])
    expect(await (await files[1].file.read()).text()).toBe('a.jpg')
    const cover = 'cover-1.jpg'
    expect(plan.pages.map((p) => defined(p.page)).sort((a, b) => (a._id < b._id ? -1 : 1))).toEqual(
      [pages[0], { ...pages[1], cover }],
    )
    expect(plan.pages.flatMap((p) => p.files.map((f) => f.name))).toEqual([cover])
    expect([plan.undated, plan.leftOut, plan.existing]).toEqual([[], [], 0])
  })

  it('keeps the order of entries of the same minute', async () => {
    const start = new Date(2026, 8, 3, 9, 5).getTime()
    const notes = [40, 7].map((s) => {
      const id = `entries/${generate(false, start + s * 1000)}`
      return [`${s}.md`, `---\ntype: entry\nid: ${id}\ndate: 2026-09-03\ntime: "09:05"\n---\n${s}`]
    })
    const plan = await planImport([vault(Object.fromEntries(notes))], nothing)
    expect(plan.entries.map((e) => e.entry.content)).toEqual(['<p>7</p>', '<p>40</p>'])
  })

  it('leaves out what the diary has', async () => {
    const files = await exported()
    const own = { ...pages[1], _id: 'pages/other' }
    const plan = await planImport([files, files], {
      ids: new Set([entry._id, own._id]),
      tags: [],
      pages: [own],
    })
    expect(plan.entries.map((e) => e.entry._id)).toEqual([day._id])
    expect(plan.existing).toBe(1)
    // Another collection has the tag already
    expect(plan.pages.map((p) => p.page.title)).toEqual(['Family'])
  })
})

describe('importing notes of other apps', () => {
  const files = {
    'My vault/.obsidian/app.json': '{}',
    'My vault/.trash/2026-01-01.md': 'gone',
    'My vault/Daily/2026-09-03.md':
      '---\ntags: [trip, jonas-weber]\nlocation: "41.3, 19.8"\n---\n# Tea at sea\n\nText #new\n\n![[sea.png|200]] ![[scan.pdf]] ![[gone.jpg]] ![[Recording 1.webm]]',
    'My vault/Daily/2026-09-03 Second.md': '# Second\ntwo',
    'My vault/Work/Plan.md': '---\ndate: 2026-09-02T22:15\ntitle: Plan B\n---\nthree',
    'My vault/Ideas.md': 'no date',
    'My vault/files/sea.png': 'png',
    'My vault/files/scan.pdf': 'pdf',
    'My vault/files/Recording 1.webm': 'sound',
  }
  const diary: Diary = { ids: new Set(), tags: ['Trip', 'Jonas Weber'], pages: [] }

  it('makes entries of those with a date', async () => {
    const plan = await planImport([vault(files)], diary)
    expect(plan.entries.map((e) => [e.entry.title, e.folder])).toEqual([
      ['Plan B', 'Work'],
      ['Second', 'Daily'],
      ['Tea at sea', 'Daily'],
    ])
    const [plan_, second, tea] = plan.entries.map((e) => e.entry)
    expect(entryDate(plan_)).toEqual(new Date(2026, 8, 2, 22, 15))
    expect(plan_.timeUnknown).toBeUndefined()
    expect(second.content).toBe('<p>two</p>')
    expect(tea).toMatchObject({
      timeUnknown: true,
      importedFrom: 'Obsidian',
      content: '<p>Text #new</p>',
      tags: ['Trip', 'Jonas Weber', 'new'],
      location: { latitude: 41.3, longitude: 19.8, address: '41.3, 19.8' },
    })
    expect(tea.createdAt).toBeUndefined()
    expect(entryDate(tea).getDate()).toBe(3)
    expect(plan.entries[2].files.map((f) => [f.name, f.contentType, f.ready])).toEqual([
      ['sea.png', 'image/png', false],
      ['Recording 1.webm', 'audio/webm', false],
    ])
    expect(plan.undated).toEqual(['My vault/Ideas.md'])
    expect(plan.leftOut).toEqual(['scan.pdf', 'gone.jpg'])
  })

  it('knows the same notes again, from a ZIP or a folder', async () => {
    const first = await planImport([vault(files)], diary)
    const ids = new Set(first.entries.map((e) => e.entry._id))
    expect(ids.size).toBe(3)
    for (const id of ids) expect(id).toMatch(/^entries\/[0-9A-Za-z]{27}$/)
    const packed = Object.fromEntries(
      Object.entries(files).map(([path, text]) => [path.replace('My vault/', ''), text]),
    )
    const again = await planImport([vault(packed)], { ...diary, ids })
    expect([again.entries.length, again.existing]).toEqual([0, 3])
  })

  it('reads dates in several forms', () => {
    expect(parseNoteDate('2026-09-03')).toEqual({ day: '2026-09-03' })
    expect(parseNoteDate('[[2026-09-03]]')).toEqual({ day: '2026-09-03' })
    expect(parseNoteDate('2026-09-03 9:05')).toMatchObject({ day: '2026-09-03', time: '09:05' })
    expect(parseNoteDate('2026-09-03T09:05:10.123+02:00')).toEqual({
      day: '2026-09-03',
      time: '09:05:10',
      offset: 120,
    })
    expect(parseNoteDate('2026-09-03T09:05:10Z')).toMatchObject({ offset: null })
    expect(parseNoteDate('3.9.2026')).toMatchObject({ day: '2026-09-03' })
    for (const other of ['2026-02-30', 'tomorrow', '', undefined, 2026]) {
      expect(parseNoteDate(other)).toBeNull()
    }
  })

  it('keeps properties it cannot read as text', () => {
    expect(splitNote('---\na: [\n---\ntext')).toEqual({
      properties: {},
      body: '---\na: [\n---\ntext',
    })
    expect(splitNote('---\r\na: 1\r\n---\r\ntext')).toEqual({ properties: { a: 1 }, body: 'text' })
    expect(splitNote('---\n---\ntext').body).toBe('text')
  })
})
