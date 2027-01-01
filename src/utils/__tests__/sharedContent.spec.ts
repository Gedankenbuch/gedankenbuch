import { afterEach, describe, expect, it, vi } from 'vitest'
import { pendingShares, sharedEntryText } from '../sharedContent'

const text = (share: { title?: string; text?: string; url?: string }) =>
  sharedEntryText({ title: '', text: '', url: '', ...share })

describe('sharedEntryText', () => {
  it('links the address in a shared text and leaves an empty line to write on', () => {
    expect(
      text({
        title: 'The Hobbit',
        text: 'The Hobbit\nby J.R.R. Tolkien: https://www.goodreads.com/book/show/5907?a=1&b=2.',
      }),
    ).toEqual({
      title: 'The Hobbit',
      content:
        '<p>by J.R.R. Tolkien: <a href="https://www.goodreads.com/book/show/5907?a=1&amp;b=2">https://www.goodreads.com/book/show/5907?a=1&amp;b=2</a>.</p><p></p>',
    })
  })

  it('does not use an address as the header', () => {
    expect(text({ title: 'https://example.com/a' })).toEqual({
      title: '',
      content: '<p><a href="https://example.com/a">https://example.com/a</a></p><p></p>',
    })
  })

  it('adds an address sent on its own once', () => {
    const { content } = text({ text: 'See https://example.com/a', url: 'https://example.com/a' })
    expect(content.match(/<a /g)).toHaveLength(1)
    expect(text({ url: 'https://example.com/a' }).content).toContain('<a href')
  })

  it('treats markup in a shared text as text', () => {
    expect(text({ text: '<img src=x onerror=alert(1)>' }).content).toBe(
      '<p>&lt;img src=x onerror=alert(1)&gt;</p><p></p>',
    )
  })

  it('has no text for a picture shared on its own', () => {
    expect(text({})).toEqual({ title: '', content: '' })
  })
})

describe('pendingShares', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stubCache(forms: Record<string, () => Promise<FormData>>) {
    const stored = new Map(Object.entries(forms))
    const cache = {
      keys: async () => [...stored.keys()],
      match: async (key: string) => ({ formData: stored.get(key) }),
      delete: async (key: string) => stored.delete(key),
    }
    vi.stubGlobal('caches', { has: async () => true, open: async () => cache })
    return stored
  }

  it('returns shares with their files and keeps them until removed', async () => {
    const form = new FormData()
    form.set('title', ' A photo ')
    form.set('files', new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    const stored = stubCache({ one: async () => form })
    const [share] = await pendingShares()
    expect(share).toMatchObject({ title: 'A photo', text: '', url: '' })
    expect(share!.files.map((f) => f.name)).toEqual(['a.jpg'])
    expect(stored.size).toBe(1)
    await share!.remove()
    expect(stored.size).toBe(0)
  })

  it('drops empty and unreadable ones', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const stored = stubCache({
      empty: async () => new FormData(),
      broken: () => Promise.reject(new Error('bad form')),
    })
    expect(await pendingShares()).toEqual([])
    expect(stored.size).toBe(0)
  })
})
