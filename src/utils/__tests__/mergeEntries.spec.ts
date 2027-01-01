import { describe, expect, it } from 'vitest'
import type { Entry } from '@/types'
import { planMerge, suggestMain } from '../mergeEntries'

const at = (day: number, hour = 12) => new Date(2019, 4, day, hour).getTime()
const json = (text: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})
const make = (id: string, fields: Partial<Entry> = {}): Entry => ({
  _id: `entries/${id}`,
  _rev: `1-${id}`,
  date: '',
  timestamp: at(3),
  title: '',
  content: '',
  wordCount: 0,
  ...fields,
})
const file = (type: string) => ({ content_type: type, data: new Blob([]) })
const plan = (entries: Entry[], main = entries[0]) =>
  planMerge(entries, main._id, (e) => `day ${new Date(e.timestamp).getDate()}`)

describe('planMerge', () => {
  it('starts with the main entry and keeps the headlines of the others', () => {
    const main = make('b', { timestamp: at(3, 15), title: 'Main', content: '<p>main</p>' })
    const { entry, severalDays } = plan(
      [
        make('c', { timestamp: at(3, 20), title: 'A < B', content: '<p>late</p>' }),
        main,
        make('a', { timestamp: at(3, 9), title: ' Main ', content: '<p>early</p>' }),
      ],
      main,
    )
    expect(entry.title).toBe('Main')
    expect(entry.timestamp).toBe(at(3, 15))
    expect(entry.content).toBe('<p>main</p><p>early</p><h3>A &lt; B</h3><p>late</p>')
    expect(severalDays).toBe(false)
  })

  it('keeps how pictures are shown under their new names', () => {
    const spot = { x: 0.1, y: 0.9 }
    const pictures = (main: string) => ({
      _attachments: { 'a.jpg': file('image/jpeg'), 'b.jpg': file('image/jpeg') },
      photoView: { main, focus: { 'a.jpg': spot } },
    })
    const { entry } = plan([make('a', pictures('b.jpg')), make('b', pictures('a.jpg'))])
    expect(entry.photoView).toEqual({ main: 'b.jpg', focus: { 'a.jpg': spot, 'a-2.jpg': spot } })
    expect(plan([make('a'), make('b')]).entry.photoView).toBeUndefined()
  })

  it('keeps the titles of files that get a new name', () => {
    const recording = (title: string) => ({
      _attachments: { 'memo.mp3': file('audio/mpeg') },
      attachmentTitles: { 'memo.mp3': title },
    })
    const { entry } = plan([make('a', recording('First')), make('b', recording('Second'))])
    expect(entry.attachmentTitles).toEqual({ 'memo.mp3': 'First', 'memo-2.mp3': 'Second' })
    expect(plan([make('a'), make('b')]).entry.attachmentTitles).toBeUndefined()
  })

  it('writes down the day of text from another day', () => {
    const { entry, severalDays } = plan([
      make('a', { title: 'Main', content: '<p>1</p>' }),
      make('b', { timestamp: at(4), title: 'Next', content: '<p>2</p>' }),
      make('c', { timestamp: at(5), content: '<p>3</p>' }),
      make('d', { timestamp: at(6) }),
    ])
    expect(entry.content).toBe('<p>1</p><h3>Next (day 4)</h3><p>2</p><h3>day 5</h3><p>3</p>')
    expect(severalDays).toBe(true)
  })

  it('takes a headline from another entry if the main one has none', () => {
    const { entry } = plan([make('a'), make('b', { title: 'Interview' })])
    expect(entry.title).toBe('Interview')
    expect(entry.content).toBe('')
  })

  it('keeps the editor document only if every text has one', () => {
    const a = make('a', { content: '<p>a</p>', contentJSON: json('a') })
    const b = make('b', { content: '<p>b</p>', contentJSON: json('b') })
    const empty = make('c', { content: '<p></p>' })
    expect(plan([a, b, empty]).entry.contentJSON?.content).toEqual([
      ...json('a').content,
      ...json('b').content,
    ])
    expect(plan([a, make('d', { content: '<p>old</p>' })]).entry.contentJSON).toBeUndefined()
  })

  it('gives every file a name of its own', () => {
    const { attachments } = plan(
      ['a', 'b', 'c'].map((id) =>
        make(id, { _attachments: { 'audio.mp3': file('audio/mpeg'), noext: file('image/png') } }),
      ),
    )
    expect(attachments.map((a) => a.newName)).toEqual([
      'audio.mp3',
      'noext',
      'audio-2.mp3',
      'noext-2',
      'audio-3.mp3',
      'noext-3',
    ])
  })

  it('unites tags and marks, and stays restricted', () => {
    const place = { latitude: 1, longitude: 1, address: 'Home' }
    const { entry, droppedPlaces } = plan([
      make('a', { tags: ['x', 'y'] }),
      make('b', { tags: ['y', 'z'], favorite: true, milestone: true, shortOk: true, location: place }),
      make('c', {
        restricted: true,
        location: { latitude: 2, longitude: 2, address: 'Away' },
      }),
    ])
    expect(entry).toMatchObject({
      tags: ['x', 'y', 'z'],
      favorite: true,
      milestone: true,
      shortOk: true,
      restricted: true,
      location: place,
      mergedFrom: { 'entries/a': '1-a', 'entries/b': '1-b', 'entries/c': '1-c' },
    })
    expect(droppedPlaces.map((p) => p.address)).toEqual(['Away'])
  })

  it('does not double what an interrupted merge left behind, unless it was changed', () => {
    const a = make('a', { title: 'A', content: '<p>a</p>', _attachments: { x: file('image/png') } })
    const b = make('b', { content: '<p>b</p>' })
    const first = plan([a, b])
    const merged = make('m', { ...first.entry, _attachments: { x: file('image/png') } })
    const again = plan([a, b, merged])
    expect(again.entry.content).toBe('<p>a</p><p>b</p>')
    expect(again.attachments).toHaveLength(1)
    expect(plan([{ ...b, _rev: '2-b' }, merged]).entry.content).toContain('<p>b</p><p>a</p><p>b</p>')
  })
})

describe('suggestMain', () => {
  it('prefers a headline, then more text, then the oldest', () => {
    const audio = make('audio', { timestamp: at(1) })
    const text = make('text', { timestamp: at(2), content: '<p>some words</p>' })
    const titled = make('titled', { title: 'Trip' })
    expect(suggestMain([titled, text, audio])).toBe(titled)
    expect(suggestMain([audio, text])).toBe(text)
    expect(suggestMain([make('later'), audio])).toBe(audio)
  })
})
