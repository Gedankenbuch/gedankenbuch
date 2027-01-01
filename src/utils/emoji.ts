import { foldText } from './textSearch'

/** An emoji with its text codes and its names, as offered while typing. */
export interface Emoji {
  char: string
  /** Text codes without colons, the best known first */
  codes: string[]
  label: { en: string; de: string }
}

interface SearchableEmoji extends Emoji {
  /** Names in both languages, prepared for comparing */
  labels: string[]
  /** Single words from the names in both languages */
  nameWords: Set<string>
  /** Single keywords in both languages */
  keywords: Set<string>
}

/** Classic smileys and the emoji each one stands for. */
const SMILEYS = new Map<string, string>(
  Object.entries({
    ':)': '🙂',
    ':-)': '🙂',
    ';)': '😉',
    ';-)': '😉',
    ':D': '😄',
    ':-D': '😄',
    ':P': '😛',
    ':-P': '😛',
    ':p': '😛',
    ':-p': '😛',
    ';P': '😜',
    ';-P': '😜',
    ':(': '🙁',
    ':-(': '🙁',
    ":'(": '😢',
    ":'-(": '😢',
    ":')": '😂',
    ":'-)": '😂',
    ':O': '😮',
    ':-O': '😮',
    ':o': '😮',
    ':-o': '😮',
    ':/': '😕',
    ':-/': '😕',
    ':|': '😐',
    ':-|': '😐',
    ':*': '😘',
    ':-*': '😘',
    '<3': '❤️',
    '</3': '💔',
    '^^': '😊',
  }),
)

/** Everyday emojis, listed before others that fit equally well */
const COMMON = new Set(SMILEYS.values())

let emojis: SearchableEmoji[] = []
let byCode = new Map<string, string>()
let loading: Promise<void> | null = null

function splitWords(text: string): string[] {
  return foldText(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/**
 * Loads the emoji names. They are kept out of the app's main bundle, and until
 * they are there the lookups below find nothing.
 */
export function loadEmojis(): Promise<void> {
  loading ??= import('@/data/emojis.json')
    .then(({ default: rows }) => {
      const rankOfCode = new Map<string, number>()
      byCode = new Map()
      emojis = rows.map(([char, codeList, en, enTags, de, deTags]) => {
        const codes = codeList.split(' ')
        codes.forEach((code, rank) => {
          // A few codes belong to two emojis: the one better known by it wins
          if (rank >= (rankOfCode.get(code) ?? Infinity)) return
          rankOfCode.set(code, rank)
          byCode.set(code, char)
        })
        return {
          char,
          codes,
          label: { en, de },
          labels: [foldText(en), foldText(de)],
          nameWords: new Set([en, de].flatMap(splitWords)),
          keywords: new Set([enTags, deTags].flatMap(splitWords)),
        }
      })
    })
    .catch((error) => {
      // E.g. offline before the app was fully cached: try again next time
      loading = null
      console.error('Failed to load emojis', error)
    })
  return loading
}

/** The emoji for a text code such as `smile` (without the colons). */
export function emojiForCode(code: string): string | undefined {
  return byCode.get(code.toLowerCase())
}

/** The emoji for a classic smiley such as `:-)`. */
export function emojiForSmiley(smiley: string): string | undefined {
  return SMILEYS.get(smiley)
}

function hasPrefix(words: Set<string>, prefix: string): boolean {
  for (const word of words) if (word.startsWith(prefix)) return true
  return false
}

/** How well an emoji fits, lower is better; Infinity if it doesn't fit. */
function rank(emoji: SearchableEmoji, code: string, word: string): number {
  if (byCode.get(code) === emoji.char) return 0
  if (emoji.labels.includes(word)) return 1
  if (emoji.nameWords.has(word)) return 2
  if (emoji.keywords.has(word)) return 3
  // A one-word name being typed, before longer names that contain such a word
  if (emoji.labels.some((l) => l.startsWith(word) && !l.includes(' '))) return 4
  if (emoji.codes.some((c) => c.startsWith(code))) return 5
  if (hasPrefix(emoji.nameWords, word)) return 5
  if (hasPrefix(emoji.keywords, word)) return 6
  if (emoji.codes.some((c) => c.includes(`_${code}`))) return 7
  return Infinity
}

/** Finds emojis by text code or by English or German name, best first. */
export function searchEmojis(query: string, limit = 8): Emoji[] {
  const code = query.toLowerCase()
  const word = foldText(query)
  if (!word) return []
  return emojis
    .map((emoji) => ({ emoji, rank: rank(emoji, code, word) }))
    .filter((hit) => hit.rank !== Infinity)
    .sort(
      (a, b) =>
        a.rank - b.rank || Number(COMMON.has(b.emoji.char)) - Number(COMMON.has(a.emoji.char)),
    )
    .slice(0, limit)
    .map((hit) => hit.emoji)
}
