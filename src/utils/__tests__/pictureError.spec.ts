import { describe, expect, it } from 'vitest'
import { pictureErrorKey } from '../pictureError'

describe('pictureErrorKey', () => {
  it.each([
    'Pica: cannot create canvas',
    "Pica: cannot use getImageData on canvas, make sure fingerprinting protection isn't enabled",
  ])('explains the browser protection for "%s"', (message) => {
    expect(pictureErrorKey(new Error(message))).toBe('picture.blockedByBrowser')
  })

  it('gives the general message for anything else', () => {
    expect(pictureErrorKey(new Error('decode failed'))).toBe('picture.failed')
    expect(pictureErrorKey('nope')).toBe('picture.failed')
  })
})
