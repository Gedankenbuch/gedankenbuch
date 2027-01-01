import { beforeAll, describe, expect, it } from 'vitest'
import { emojiForCode, emojiForSmiley, loadEmojis, searchEmojis } from '../emoji'

const found = (query: string, limit?: number) => searchEmojis(query, limit).map((e) => e.char)

describe('emoji lookup', () => {
  beforeAll(() => loadEmojis())

  it('knows the usual text codes', () => {
    expect(emojiForCode('smile')).toBe('😄')
    expect(emojiForCode('Heart')).toBe('❤️')
    expect(emojiForCode('+1')).toBe('👍')
    expect(emojiForCode('notanemoji')).toBeUndefined()
  })

  it('gives a code shared by two emojis to the better known one', () => {
    expect(emojiForCode('dog')).toBe('🐶')
    expect(emojiForCode('umbrella')).toBe('☔')
  })

  it('knows classic smileys', () => {
    expect(emojiForSmiley(':-)')).toBe('🙂')
    expect(emojiForSmiley('<3')).toBe('❤️')
    expect(emojiForSmiley('constructor')).toBeUndefined()
  })

  it('finds emojis by code, English name and German name', () => {
    expect(found('smile')[0]).toBe('😄')
    expect(found('coffee')).toContain('☕')
    expect(found('kaffee')).toContain('☕')
    expect(found('Müde')).toContain('😴')
    expect(found('mude')).toContain('😴')
    expect(found('herz')).toContain('❤️')
  })

  it('puts names before keywords and everyday emojis first', () => {
    // "geschlossen" is a keyword of several faces
    expect(found('gesch')[0]).toBe('🎁')
    expect(found('herz').slice(0, 3)).toContain('❤️')
  })

  it('limits the list and finds nothing for unknown words', () => {
    expect(found('sm', 3)).toHaveLength(3)
    expect(found('qqqq')).toEqual([])
  })
})
