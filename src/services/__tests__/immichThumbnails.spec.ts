import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getPhotoImage } from '../immich'
import { forgetThumbnails, getThumbnail } from '../immichThumbnails'

vi.mock('../immich', () => ({ getPhotoImage: vi.fn() }))

const auth = { url: 'https://immich.example', apiKey: 'key' }
const signal = () => new AbortController().signal
const asked = () => vi.mocked(getPhotoImage).mock.calls.map(([, id]) => id)
const nextTask = () => new Promise((resolve) => setTimeout(resolve))

describe('getThumbnail', () => {
  let answer: (() => void)[]

  beforeEach(() => {
    forgetThumbnails()
    answer = []
    vi.mocked(getPhotoImage)
      .mockReset()
      .mockImplementation(
        (_, id) => new Promise((resolve) => answer.push(() => resolve(new Blob([id])))),
      )
  })

  it('loads the nearest first, a limited number at once, and skips what is no longer needed', async () => {
    const gone = new AbortController()
    const all = Array.from({ length: 20 }, (_, i) =>
      getThumbnail(auth, `p${i}`, 20 - i, i === 1 ? gone.signal : signal()),
    )
    await nextTask()
    expect(asked()).toEqual(Array.from({ length: 16 }, (_, i) => `p${19 - i}`))

    const skipped = expect(all[1]).rejects.toThrow()
    gone.abort()
    await skipped
    while (answer.length) {
      answer.splice(0).forEach((done) => done())
      await nextTask()
    }
    await Promise.all(all.filter((_, i) => i !== 1))
    expect(asked().slice(16)).toEqual(['p3', 'p2', 'p0'])
  })

  it('asks for a thumbnail once, until it has to forget it', async () => {
    const load = async () => {
      const image = getThumbnail(auth, 'a', 0, signal())
      await nextTask()
      answer.splice(0).forEach((done) => done())
      await image
    }
    await load()
    await load()
    expect(asked()).toEqual(['a'])
    forgetThumbnails()
    await load()
    expect(asked()).toEqual(['a', 'a'])
  })

  it('goes on after a failure', async () => {
    vi.mocked(getPhotoImage).mockRejectedValue(new Error('offline'))
    const results = await Promise.allSettled(
      Array.from({ length: 40 }, (_, i) => getThumbnail(auth, `p${i}`, i, signal())),
    )
    expect(results.every((r) => r.status === 'rejected')).toBe(true)
    expect(getPhotoImage).toHaveBeenCalledTimes(40)
  })
})
