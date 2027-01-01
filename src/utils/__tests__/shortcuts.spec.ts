import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { keyNames, matchShortcut } from '../shortcuts'

// The real translations: key names differ per language
vi.unmock('vue-i18n')
vi.unmock('@/i18n')

const press = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init)

describe('matchShortcut', () => {
  it('matches the app shortcuts', () => {
    const alt = { altKey: true, shiftKey: true }
    expect(matchShortcut(press({ key: 'E', ...alt }), false)).toBe('newEntry')
    expect(matchShortcut(press({ key: 'L', ...alt }), false)).toBe('lock')
    expect(matchShortcut(press({ key: 'S', ...alt }), false)).toBe('sidebar')
    expect(matchShortcut(press({ key: 'F', ...alt }), false)).toBe('focusMode')
  })

  it('searches with Ctrl+K, or Cmd+K on a Mac', () => {
    expect(matchShortcut(press({ key: 'k', ctrlKey: true }), false)).toBe('search')
    expect(matchShortcut(press({ key: 'k', metaKey: true }), true)).toBe('search')
    // Deletes to the end of the line in macOS text fields
    expect(matchShortcut(press({ key: 'k', ctrlKey: true }), true)).toBeNull()
  })

  it('knows the letter when macOS types a symbol with Option', () => {
    const e = press({ key: 'ﬂ', code: 'KeyL', altKey: true, shiftKey: true })
    expect(matchShortcut(e, true)).toBe('lock')
  })

  it("leaves strikethrough and Bitwarden's autofill alone", () => {
    expect(matchShortcut(press({ key: 'S', ctrlKey: true, shiftKey: true }), false)).toBeNull()
    expect(matchShortcut(press({ key: 'L', ctrlKey: true, shiftKey: true }), false)).toBeNull()
  })

  it('still accepts the old focus mode key', () => {
    expect(matchShortcut(press({ key: 'F', ctrlKey: true, shiftKey: true }), false)).toBe('focusMode')
  })

  it('shows help on ? unless typing', () => {
    const input = document.createElement('input')
    document.body.append(input)
    let inField: unknown
    let onPage: unknown
    input.addEventListener('keydown', (e) => (inField = matchShortcut(e, false)))
    input.dispatchEvent(press({ key: '?', shiftKey: true }))
    document.body.addEventListener('keydown', (e) => (onPage = matchShortcut(e, false)), {
      once: true,
    })
    document.body.dispatchEvent(press({ key: '?', shiftKey: true }))
    input.remove()
    expect(inField).toBeNull()
    expect(onPage).toBe('help')
  })
})

describe('keyNames', () => {
  afterEach(() => {
    i18n.global.locale.value = 'en'
  })

  it('uses the names on the keyboard', () => {
    expect(keyNames('Mod+Shift+S', false)).toEqual(['Ctrl', 'Shift', 'S'])
    expect(keyNames('Mod+Shift+S', true)).toEqual(['⌘', '⇧', 'S'])
    i18n.global.locale.value = 'de'
    expect(keyNames('Mod+Shift+S', false)).toEqual(['Strg', 'Umschalt', 'S'])
  })
})
