import i18n from '@/i18n'

/**
 * The app's keyboard shortcuts. App actions use Alt+Shift+letter, so they never
 * collide with the editor's formatting keys (Ctrl/Cmd) or with Bitwarden's
 * Ctrl+Shift+L. Search is Ctrl/Cmd+K, as in most apps.
 */
export type ShortcutAction = 'search' | 'newEntry' | 'lock' | 'sidebar' | 'focusMode' | 'help'

export const isMac = /mac|iphone|ipad/i.test(
  typeof navigator === 'undefined' ? '' : navigator.platform || navigator.userAgent,
)

// The letters also fit the German words: Eintrag, Seitenleiste, Fokus
const APP_LETTERS: Record<string, ShortcutAction> = {
  e: 'newEntry',
  l: 'lock',
  s: 'sidebar',
  f: 'focusMode',
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  )
}

/** The letter of a key press. macOS types a symbol with Option, so use the key's position there. */
function letterOf(e: KeyboardEvent): string {
  const key = e.key.toLowerCase()
  if (/^[a-z]$/.test(key)) return key
  return /^Key([A-Z])$/.exec(e.code)?.[1].toLowerCase() ?? ''
}

/** Which app shortcut a key press is, if any. */
export function matchShortcut(e: KeyboardEvent, mac = isMac): ShortcutAction | null {
  if (e.isComposing) return null

  const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
  if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') return 'search'

  if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey) {
    return APP_LETTERS[letterOf(e)] ?? null
  }

  // The focus mode key from before the shortcuts were unified
  if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === 'f') {
    return 'focusMode'
  }

  if (e.key === '?' && !e.ctrlKey && !e.altKey && !e.metaKey && !isTyping(e.target)) return 'help'
  return null
}

export const SHORTCUT_KEYS: Record<ShortcutAction, string> = {
  search: 'Mod+K',
  newEntry: 'Alt+Shift+E',
  lock: 'Alt+Shift+L',
  sidebar: 'Alt+Shift+S',
  focusMode: 'Alt+Shift+F',
  help: '?',
}

const MAC_KEYS: Record<string, string> = { Mod: '⌘', Ctrl: '⌃', Alt: '⌥', Shift: '⇧' }

/** Key names as printed on the user's keyboard, e.g. ['Strg', 'K'] in German. */
export function keyNames(combo: string, mac = isMac): string[] {
  const { t } = i18n.global
  return combo.split('+').map((key) => {
    if (mac && MAC_KEYS[key]) return MAC_KEYS[key]
    if (key === 'Mod' || key === 'Ctrl') return t('shortcuts.keys.ctrl')
    if (key === 'Shift') return t('shortcuts.keys.shift')
    return key
  })
}

/** Adds the keys to a tooltip, e.g. "Lock Diary (Alt+Shift+L)". */
export function withKeys(label: string, combo: string): string {
  return `${label} (${keyNames(combo).join(isMac ? '' : '+')})`
}
