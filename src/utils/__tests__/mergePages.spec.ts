import { describe, expect, it } from 'vitest'
import type { Page } from '@/types/page'
import { canMergePages, mergedBody } from '../mergePages'

const page = (id: string, more: Partial<Page> = {}): Page => ({
  _id: `pages/${id}`,
  kind: 'person',
  title: id,
  tag: id,
  content: '',
  ...more,
})
const json = (text: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

describe('mergedBody', () => {
  it('keeps its own name and dates and takes what it lacks', () => {
    const into = page('Anna', { born: '1990', start: '2010', self: undefined })
    const from = page('Annie', { born: '1991', died: '2020', end: '2015', cover: 'x', self: true })
    expect(mergedBody(into, from)).toEqual({
      kind: 'person',
      title: 'Anna',
      tag: 'Anna',
      content: '',
      born: '1990',
      died: '2020',
      // Not "2010 to 2015", which neither of them says
      start: '2010',
      self: true,
    })
  })

  it('belongs to what either of them belonged to, but not to itself', () => {
    const into = page('Anna', { partOf: ['pages/Family', 'pages/Annie'] })
    const from = page('Annie', { partOf: ['pages/Family', 'pages/Anna', 'pages/Work'] })
    expect(mergedBody(into, from).partOf).toEqual(['pages/Family', 'pages/Work'])
    expect(mergedBody(page('Anna', { partOf: ['pages/Annie'] }), page('Annie'))).not.toHaveProperty(
      'partOf',
    )
  })

  it('joins the texts and details once, however often it runs', () => {
    const into = page('Anna', {
      content: '<p>a</p>',
      contentJSON: json('a'),
      details: [{ label: 'Likes', value: 'tea' }],
    })
    const from = page('Annie', {
      content: '<p>b</p>',
      contentJSON: json('b'),
      details: [
        { label: 'Likes', value: 'tea' },
        { label: 'Likes', value: 'hiking' },
      ],
    })
    const once = mergedBody(into, from)
    expect(once.content).toBe('<p>a</p><p>b</p>')
    expect(once.contentJSON?.content).toHaveLength(2)
    expect(once.details?.map((d) => d.value)).toEqual(['tea', 'hiking'])
    expect(mergedBody({ ...into, ...once }, from)).toEqual(once)
  })

  it('drops the editor JSON when only one text has it, so no text is lost', () => {
    const into = page('Anna', { content: '<p>a</p>', contentJSON: json('a') })
    const body = mergedBody(into, page('Annie', { content: '<p>b</p>' }))
    expect(body.content).toBe('<p>a</p><p>b</p>')
    expect(body.contentJSON).toBeUndefined()
  })

  it('stays hidden if either was', () => {
    expect(mergedBody(page('a'), page('b', { restricted: true })).restricted).toBe(true)
    expect(mergedBody(page('a', { restricted: true }), page('b')).restricted).toBe(true)
  })
})

it('merges only collections of the same kind', () => {
  expect(canMergePages(page('a'), page('b'))).toBe(true)
  expect(canMergePages(page('a'), page('b', { kind: 'journey' }))).toBe(false)
  expect(canMergePages(page('a'), page('a'))).toBe(false)
})
