import { describe, expect, it } from 'vitest'
import { addImmichId, readImmichId } from '../immichMark'

const ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'
// Start, an APP0 segment of 4 bytes, start of scan
const bytes = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xda, 0, 2, 9, 9]
const jpeg = () => new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })

describe('immichMark', () => {
  it('adds the id and leaves the rest of the picture as it is', async () => {
    const marked = await addImmichId(jpeg(), ID)
    expect(marked.type).toBe('image/jpeg')
    expect(await readImmichId(marked)).toBe(ID)
    const after = [...new Uint8Array(await marked.arrayBuffer())]
    expect([...after.slice(0, 2), ...after.slice(-(bytes.length - 2))]).toEqual(bytes)
  })

  it('finds nothing in other pictures and files', async () => {
    expect(await readImmichId(jpeg())).toBeNull()
    expect(await readImmichId(new Blob(['RIFF....WEBP']))).toBeNull()
    expect(await readImmichId(new Blob([]))).toBeNull()
  })

  it('takes no id that could change the link', async () => {
    expect(await readImmichId(await addImmichId(jpeg(), '../admin?x=1'))).toBeNull()
  })
})
