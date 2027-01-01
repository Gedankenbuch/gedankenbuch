/**
 * Text matching for the diary search: ignores case, accents and typographic
 * quotes, and requires every word (or "quoted phrase") to be found.
 */

/** A piece of a snippet; `match` pieces are highlighted. */
export interface TextSegment {
  text: string
  match: boolean
}

/** Text as it is compared: no case, no accents, plain quotes. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/ς/g, 'σ')
    .replace(/[‘’‚ʼ]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/\s/g, ' ')
}

// Folding character by character is slow, and texts use few distinct ones
const foldedChars = new Map<string, string>()

function foldChar(char: string): string {
  let folded = foldedChars.get(char)
  if (folded === undefined) {
    folded = foldText(char)
    foldedChars.set(char, folded)
  }
  return folded
}

/** Splits a query into folded words and "quoted phrases". */
export function parseQuery(query: string): string[] {
  const terms = new Set<string>()
  for (const m of foldText(query).matchAll(/"([^"]*)"?|[^\s"]+/g)) {
    const term = (m[1] ?? m[0]).replace(/ +/g, ' ').trim()
    if (term && term !== '"') terms.add(term)
  }
  return [...terms]
}

/**
 * Plain text of entry HTML, with a space wherever a block or line ends, so
 * the last word of one paragraph doesn't run into the first of the next.
 * The document from DOMParser is inert: nothing in the HTML runs.
 */
export function htmlToSearchText(html: string | null | undefined): string {
  if (!html) return ''
  const spaced = html.replace(/<(?:\/(?:p|h[1-6]|li|blockquote|pre|div)|br|hr)\b[^>]*>/gi, ' $&')
  const text = new DOMParser().parseFromString(spaced, 'text/html').body.textContent || ''
  return text.replace(/\s+/g, ' ').trim()
}

/** Start and end positions in `text` where any of the terms is found, merged. */
export function findRanges(text: string, terms: string[]): [number, number][] {
  // Folding can change the length (ß → ss), so keep where each folded
  // character came from.
  let folded = ''
  const origin: number[] = []
  let pos = 0
  for (const char of text) {
    const f = foldChar(char)
    for (let i = 0; i < f.length; i++) origin.push(pos)
    folded += f
    pos += char.length
  }
  origin.push(text.length)

  const ranges: [number, number][] = []
  for (const term of terms) {
    let at = folded.indexOf(term)
    while (at !== -1) {
      const start = origin[at]
      // Up to the next original character after the match
      let end = at + term.length
      while (end < origin.length - 1 && origin[end] === origin[at + term.length - 1]) end++
      ranges.push([start, origin[end]])
      at = folded.indexOf(term, at + term.length)
    }
  }
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const merged: [number, number][] = []
  for (const range of ranges) {
    const last = merged[merged.length - 1]
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1])
    else merged.push([...range])
  }
  return merged
}

function toSegments(text: string, ranges: [number, number][]): TextSegment[] {
  const out: TextSegment[] = []
  let pos = 0
  for (const [start, end] of ranges) {
    if (start > pos) out.push({ text: text.slice(pos, start), match: false })
    out.push({ text: text.slice(start, end), match: true })
    pos = end
  }
  if (pos < text.length) out.push({ text: text.slice(pos), match: false })
  return out
}

/** The whole text with the matches marked. */
export function highlight(text: string, terms: string[]): TextSegment[] {
  return toSegments(text, findRanges(text, terms))
}

/** About `length` characters of the text around the first match. */
export function snippet(text: string, terms: string[], length = 160): TextSegment[] {
  if (text.length <= length) return highlight(text, terms)
  const first = findRanges(text, terms)[0]?.[0] ?? 0
  let start = Math.max(0, first - Math.floor(length / 4))
  if (start > 0) {
    // Start at a word, unless the only space is after the match
    const space = text.indexOf(' ', start)
    if (space !== -1 && space < first) start = space + 1
  }
  let end = Math.min(text.length, start + length)
  if (end < text.length) {
    const space = text.lastIndexOf(' ', end)
    if (space > first) end = space
  }
  const cut = (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '')
  return highlight(cut, terms)
}
