import { describe, it, expect } from 'vitest'
import { isImageAttachment } from '../isImageAttachment'

describe('isImageAttachment', () => {
  it('detects images by content type', () => {
    expect(isImageAttachment('file.bin', 'image/jpeg')).toBe(true)
  })

  it('detects images by extension when content type is generic', () => {
    expect(isImageAttachment('photo.png', 'application/octet-stream')).toBe(true)
  })

  it('returns false for non-image attachments', () => {
    expect(isImageAttachment('doc.txt', 'text/plain')).toBe(false)
  })
})
