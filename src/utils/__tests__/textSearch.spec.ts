import { describe, it, expect } from 'vitest'
import { foldText, highlight, htmlToSearchText, parseQuery, snippet } from '../textSearch'

const marked = (segments: { text: string; match: boolean }[]) =>
  segments.filter((s) => s.match).map((s) => s.text)
const joined = (segments: { text: string }[]) => segments.map((s) => s.text).join('')

describe('textSearch', () => {
  it('ignores case, accents and typographic quotes', () => {
    expect(foldText('Über CAFÉ Straße')).toBe('uber cafe strasse')
    expect(foldText('It’s „so“')).toBe('it\'s "so"')
  })

  it('splits a query into words and quoted phrases', () => {
    expect(parseQuery('  Meer „Alter Hafen“ meer ')).toEqual(['meer', 'alter hafen'])
    expect(parseQuery('"not closed')).toEqual(['not closed'])
    expect(parseQuery(' "" " ')).toEqual([])
  })

  it('keeps words of neighbouring blocks apart but not of inline tags', () => {
    expect(htmlToSearchText('<h1>One</h1><p>Two<br>th<b>re</b>e &amp; four</p>')).toBe(
      'One Two three & four',
    )
  })

  it('marks matches in the original text when folding changes its length', () => {
    expect(marked(highlight('Große Straße, GRÜN', ['strasse', 'grun']))).toEqual(['Straße', 'GRÜN'])
    expect(marked(highlight('Straße', ['stras']))).toEqual(['Straß'])
    // e + combining accent
    expect(marked(highlight('cafe\u0301 bar', ['cafe']))).toEqual(['cafe\u0301'])
    expect(marked(highlight('🎉 Party 🎉', ['party']))).toEqual(['Party'])
  })

  it('merges overlapping matches', () => {
    expect(marked(highlight('seaside', ['sea', 'easi']))).toEqual(['seasi'])
  })

  it('cuts a snippet around the first match', () => {
    const text = 'word '.repeat(200) + 'Leuchtturm ' + 'more '.repeat(200)
    const parts = snippet(text, ['leuchtturm'])
    expect(marked(parts)).toEqual(['Leuchtturm'])
    expect(joined(parts).length).toBeLessThan(170)
    expect(joined(parts)).toMatch(/^…word .* more…$/)
    expect(joined(snippet('short text', ['short']))).toBe('short text')
  })
})
