import { afterEach, describe, expect, it, vi } from 'vitest'
import db from '../db'

const { toBlob } = vi.hoisted(() => ({ toBlob: vi.fn() }))
vi.mock('image-blob-reduce', () => ({ default: () => ({ toBlob }) }))

const photo = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })

describe('db.prepareAttachment', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const blocked = new Error('Pica: cannot use getImageData on canvas')
  const reduced = new Blob(['small'], { type: 'image/jpeg' })
  const picture = { width: 3200, height: 1600, close: vi.fn() }
  const drawImage = vi.fn()

  /** A browser whose canvas gives back this color for rgb(60, 120, 180) */
  function browserReading(color: number[]) {
    toBlob.mockRejectedValueOnce(blocked)
    vi.stubGlobal('createImageBitmap', async () => picture)
    const data = Uint8ClampedArray.from(Array(256).fill(color).flat())
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: vi.fn(),
      getImageData: () => ({ data }),
      drawImage,
    } as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(reduced))
  }

  it('lets the browser reduce a picture when it only adds a little noise', async () => {
    browserReading([61, 120, 179, 255])
    expect(await db.prepareAttachment(photo)).toEqual({ contentType: 'image/jpeg', data: reduced })
    expect(drawImage).toHaveBeenCalledWith(picture, 0, 0, 1600, 800)
    expect(picture.close).toHaveBeenCalled()
  })

  it('saves nothing when the browser replaces the picture', async () => {
    browserReading([255, 255, 255, 255])
    await expect(db.prepareAttachment(photo)).rejects.toBe(blocked)
  })

  it('reports a file that is not a picture', async () => {
    toBlob.mockRejectedValueOnce(new Error('Broken file'))
    await expect(db.prepareAttachment(photo)).rejects.toThrow('Broken file')
  })
})
