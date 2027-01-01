import { describe, it, expect, vi } from 'vitest'
import { focusObjectPosition, smartObjectPosition } from '../imageAnalysis'
import smartcrop from 'smartcrop'

// Mock smartcrop
vi.mock('smartcrop', () => ({
  default: {
    crop: vi.fn()
  }
}))

const portrait = { naturalWidth: 600, naturalHeight: 1000 } as HTMLImageElement
const strip = { width: 600, height: 200 }
const position = (y: number) => {
  vi.mocked(smartcrop.crop).mockResolvedValue({
    topCrop: { x: 0, y, width: 600, height: 200 },
  } as never)
  return smartObjectPosition(portrait, strip)
}

describe('smartObjectPosition', () => {
  it('shows exactly the part that was found', async () => {
    expect(await position(0)).toBe('50% 0%')
    expect(await position(400)).toBe('50% 50%')
    expect(await position(800)).toBe('50% 100%')
  })

  it('stays in the middle if nothing can be found', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    vi.mocked(smartcrop.crop).mockRejectedValue(new Error('unreadable'))
    expect(await smartObjectPosition(portrait, strip)).toBeUndefined()
    expect(await smartObjectPosition(portrait, { width: 0, height: 0 })).toBeUndefined()
  })
})

describe('focusObjectPosition', () => {
  // Scaled to the width of the strip, 1000 high, so 800 is cut off
  const at = (y: number) => focusObjectPosition({ x: 0.1, y }, portrait, strip)

  it('brings the spot to the middle, as far as the picture goes', () => {
    expect(at(0.3)).toBe('50% 25%')
    expect(at(0.5)).toBe('50% 50%')
    expect(at(0.02)).toBe('50% 0%')
    expect(at(1)).toBe('50% 100%')
  })

  it('works sideways too', () => {
    const box = { width: 200, height: 1000 }
    expect(focusObjectPosition({ x: 0.5, y: 0 }, portrait, box)).toBe('50% 50%')
    expect(focusObjectPosition({ x: 0.25, y: 0 }, portrait, box)).toBe('13% 50%')
  })
})
