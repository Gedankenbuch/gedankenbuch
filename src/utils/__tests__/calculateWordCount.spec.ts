import { describe, it, expect } from 'vitest'
import { calculateWordCount } from '../calculateWordCount'

describe('calculateWordCount', () => {
  it('counts words in a simple string', () => {
    expect(calculateWordCount('hello world')).toBe(2)
  })

  it('ignores extra whitespace', () => {
    expect(calculateWordCount('  hello   world  ')).toBe(2)
  })

  it('returns zero for empty or whitespace-only strings', () => {
    expect(calculateWordCount('    ')).toBe(0)
  })
})
