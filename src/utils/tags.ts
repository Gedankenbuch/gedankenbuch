import { foldText } from './textSearch'
import { destinationOf } from './tagConvention'

/** A tag that can be offered, with what its collection says about it. */
export interface KnownTag {
  name: string
  /** Kind and title of the collection that belongs to the tag, if any */
  kind?: string
  title?: string
}

/** How often a tag is used, and the time of the newest entry that has it. */
export interface TagUse {
  name: string
  count: number
  latest: number
}

/** The most used tags first, and of those used equally often the most recent. */
export const byCount = (a: TagUse, b: TagUse): number => b.count - a.count || b.latest - a.latest

/** Tag names are the same if they differ only in upper and lower case. */
function lower(name: string): string {
  return name.normalize('NFC').toLowerCase()
}

export const isSameTag = (a = '', b = ''): boolean => lower(a) === lower(b)

/** The existing spelling of a tag, or undefined if there is no such tag. */
export function findTag(name: string, names: string[]): string | undefined {
  if (names.includes(name)) return name
  return names.find((n) => lower(n) === lower(name))
}

type TagOrName = KnownTag | string
const asTag = (tag: TagOrName): KnownTag => (typeof tag === 'string' ? { name: tag } : tag)

/** The name of the tag's collection, if it says something else than the tag. */
export function otherName({ name, title }: KnownTag): string | undefined {
  const text = title?.trim()
  return text && lower(text) !== lower(name) ? text : undefined
}

/** What to write in a text for a tag: "Dad" for a father's full name. */
export function wordingOf(tag: KnownTag): string {
  if (tag.kind === 'person') return otherName(tag) ?? tag.name
  return (tag.kind === 'journey' && destinationOf(tag.name)) || tag.name
}

/**
 * The tag that a typed name means: the tag of that name, or that of the person
 * who is called so. Null if several people are.
 */
export function tagCalled(name: string, tags: KnownTag[]): string | null | undefined {
  const exact = findTag(
    name,
    tags.map((tag) => tag.name),
  )
  if (exact) return exact
  const people = tags.filter((tag) => {
    const called = tag.kind === 'person' && otherName(tag)
    return called && lower(called) === lower(name)
  })
  return people.length > 1 ? null : people[0]?.name
}

/**
 * Tags that fit what was typed, best first; equally good ones keep their order.
 * They are also found by the name of their collection, if that is given.
 */
export function matchTags(query: string, tags: TagOrName[], limit: number): string[] {
  const known = tags.map(asTag)
  const term = foldText(query.trim())
  if (!term) return known.slice(0, limit).map((tag) => tag.name)
  const rank = (name: string): number => {
    if (lower(name) === lower(query.trim())) return 0
    const folded = foldText(name)
    if (folded === term) return 1
    if (folded.startsWith(term)) return 2
    if (folded.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(term))) return 3
    return folded.includes(term) ? 4 : Infinity
  }
  return known
    .map((tag) => ({
      name: tag.name,
      rank: Math.min(rank(tag.name), rank(otherName(tag) ?? tag.name)),
    }))
    .filter((hit) => hit.rank !== Infinity)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((hit) => hit.name)
}

// Not inside a word, address or color code, and not a heading's "##". Input rules
// see Enter as a line break, but it picks from the list instead.
const HASHTAG =
  /(?<![\p{L}\p{N}#&/_.-])#([\p{L}\p{N}][\p{L}\p{N}_-]*)([^\p{L}\p{N}_\n-][^\n#]{0,59})?$/u
const OPEN_HASHTAG = /(?<![\p{L}\p{N}#&/_.-])#((?:[\p{L}\p{N}][^\n#]{0,59})?)$/u

/** Every name a hashtag can have: those of the tags, and what people are called. */
function hashtagNames(tags: TagOrName[]): string[] {
  return tags.map(asTag).flatMap((tag) => {
    const called = tag.kind === 'person' && otherName(tag)
    return called ? [tag.name, called] : [tag.name]
  })
}

function startsATag(text: string, names: string[]): boolean {
  const start = text.toLowerCase()
  return names.some((name) => name.toLowerCase().startsWith(start))
}

/**
 * What is being typed after a "#" at the end of the text, or null. It can
 * contain spaces only as long as an existing tag begins like that.
 */
export function openHashtag(text: string, tags: TagOrName[]): string | null {
  const names = hashtagNames(tags)
  const query = OPEN_HASHTAG.exec(text)?.[1]
  if (query === undefined) return null
  return /^[\p{L}\p{N}_-]*$/u.test(query) || startsATag(query, names) ? query : null
}

/** Whether a new tag can be made by typing it after a "#"; "#1" is just a number. */
export function canCreateFromHashtag(name: string): boolean {
  return /^\p{L}[\p{L}\p{N}_-]*$/u.test(name)
}

export interface FinishedHashtag {
  tag: string
  /** Where the "#" is in the text */
  index: number
  /** Length of the hashtag, "#" included */
  length: number
  /** What stays in the text, if it isn't the tag */
  text?: string
}

/**
 * The hashtag that the last character of the text completes, such as the space
 * in "#anna ". With `atEnd` the text is over, so it needs nothing after it.
 *
 * A tag may contain spaces: "#Rom " waits while there is a tag "Rom 2024", and
 * is completed as "Rom" once the text goes on differently.
 *
 * "#Dad " completes the tag of the person called Dad. If there are several, it
 * stays as typed: they can be told apart in the list only.
 */
export function finishedHashtag(
  text: string,
  tags: TagOrName[],
  atEnd = false,
): FinishedHashtag | null {
  const known = tags.map(asTag)
  const names = hashtagNames(known)
  const match = HASHTAG.exec(text)
  if (!match) return null
  const [, word, rest = ''] = match
  const typed = word + rest
  if (atEnd) {
    if (rest && !startsATag(typed, names)) return null
  } else {
    if (!rest || startsATag(typed, names)) return null
    // Completed earlier, and left as text on purpose
    if (rest.length > 1 && !startsATag(typed.slice(0, -1), names)) return null
  }

  const existing = names
    .filter(
      (name) =>
        typed.toLowerCase().startsWith(name.toLowerCase()) &&
        !/^[\p{L}\p{N}_-]/u.test(typed.slice(name.length)),
    )
    .sort((a, b) => b.length - a.length)[0]
  if (existing) {
    // Of tags that differ only in case, the one typed
    const tag = tagCalled(typed.slice(0, existing.length), known)
    if (!tag) return null
    const found = { tag, index: match.index, length: existing.length + 1 }
    return lower(tag) === lower(existing) ? found : { ...found, text: existing }
  }
  const name = word.replace(/[_-]+$/, '')
  if (!canCreateFromHashtag(name)) return null
  return { tag: name, index: match.index, length: name.length + 1 }
}

interface TagMatcher {
  name: string
  patterns: RegExp[]
}

function mentionPattern(name: string, matchCase: boolean): RegExp {
  const escaped = name
    .normalize('NFC')
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '\\s+')
  // Whole words only, but also "Annas" and "Anna's"
  return new RegExp(
    `(?<![\\p{L}\\p{N}]|[\\p{L}\\p{N}]-)${escaped}(?:['’]?s)?(?!-?[\\p{L}\\p{N}])`,
    matchCase ? 'u' : 'iu',
  )
}

/** Prepares tags for `mentionedTags`. */
export function tagMatchers(tags: KnownTag[]): TagMatcher[] {
  return tags.flatMap(({ name, kind, title }) => {
    const isPerson = kind === 'person'
    const terms = new Set([name])
    if (title && (isPerson || kind === 'journey')) terms.add(title.trim())
    if (kind === 'journey') terms.add(destinationOf(name))
    if (isPerson) {
      // People are mostly mentioned by their first name. But if the page says
      // "Dad", that is what he is called: his first name may be someone else's,
      // and the first word of "Uncle Peter" is no name at all.
      const called = title?.trim() || name
      const calledWords = called.split(/\s+/)
      const words = name.split(/\s+/)
      const isNickname = words.length === 1 && !calledWords.includes(name)
      if (isNickname || words.includes(calledWords[0])) terms.add(calledWords[0])
    }
    const patterns = [...terms]
      .filter((term) => /\p{L}.*\p{L}/u.test(term))
      // Names such as Frank or Mark are also ordinary words in lower case
      .map((term) => mentionPattern(term, isPerson && /^\p{Lu}/u.test(term)))
    return patterns.length ? [{ name, patterns }] : []
  })
}

/** Tags whose name appears in the text, in the order they are mentioned. */
export function mentionedTags(text: string, matchers: TagMatcher[], limit = 5): string[] {
  const plain = text.normalize('NFC')
  return matchers
    .map(({ name, patterns }) => {
      const found = patterns.map((p) => plain.search(p)).filter((at) => at !== -1)
      return { name, at: found.length ? Math.min(...found) : -1 }
    })
    .filter((hit) => hit.at !== -1)
    .sort((a, b) => a.at - b.at)
    .slice(0, limit)
    .map((hit) => hit.name)
}
