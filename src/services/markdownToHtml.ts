import { Marked, type Token, type TokenizerAndRendererExtension, type Tokens } from 'marked'
import { sanitizeEntryHtml } from '@/utils/sanitizeHtml'

/** A picture or recording that a note shows. */
export interface Embed {
  /** As written in the note: a path, or only the name of the file */
  target: string
  title: string
}

export interface ReadMarkdown {
  html: string
  embeds: Embed[]
  /** Tags written in the text, without the "#" */
  tags: string[]
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const baseName = (path: string) => path.split('/').pop()!

/** Obsidian's [[Note]], [[Note#Heading|shown]] and ![[picture.jpg|300]] */
const wikiLink: TokenizerAndRendererExtension = {
  name: 'wikiLink',
  level: 'inline',
  start: (src) => src.match(/!?\[\[/)?.index,
  tokenizer(src) {
    const match = /^(!?)\[\[([^[\]|\n]+)(?:\|([^\]\n]*))?\]\]/.exec(src)
    if (!match) return undefined
    const [raw, sign, target, shown = ''] = match
    return { type: 'wikiLink', raw, embeds: !!sign, target: target.trim(), shown }
  },
  renderer({ embeds, target, shown }) {
    const [note] = target.split('#')
    if (embeds && /\.(?!md$)\w{2,5}$/i.test(note)) {
      return `<img src="${escapeHtml(encodeURI(note))}" alt="${escapeHtml(shown)}">`
    }
    return escapeHtml(shown || baseName(note || target).replace(/\.md$/i, ''))
  },
}

/** Obsidian's ==highlight==, which the diary doesn't have: only the text stays. */
const highlight: TokenizerAndRendererExtension = {
  name: 'highlight',
  level: 'inline',
  start: (src) => src.match(/==(?=[^\s=])/)?.index,
  tokenizer(src) {
    const match = /^==(?=[^\s=])([^\n]*?[^\s=])==(?!=)/.exec(src)
    if (!match) return undefined
    return { type: 'highlight', raw: match[0], tokens: this.lexer.inlineTokens(match[1]) }
  },
  renderer({ tokens }) {
    return this.parser.parseInline(tokens ?? [])
  },
}

const marked = new Marked({
  gfm: true,
  // As Obsidian shows them
  breaks: true,
  extensions: [wikiLink, highlight],
  renderer: { checkbox: ({ checked }) => (checked ? '☑ ' : '☐ ') },
})

const HASHTAG =
  /(?<![^\s(])#(?=[\p{N}_/-]*[\p{L}\p{M}\p{Extended_Pictographic}_/-])([\p{L}\p{M}\p{N}\p{Extended_Pictographic}\p{Join_Control}_/-]+)/gu

const BLOCK_BREAK =
  /(<\/(?:p|ul|ol|li|h\d|blockquote|pre)>|<(?:ul|ol|li|blockquote|hr)(?: [^>]*)?>)\n+/g

const INLINE = /^(A|B|BR|CODE|DEL|EM|I|MARK|S|SPAN|STRONG|SUB|SUP|U)$/

/** Fits what Markdown can say to what the diary's editor keeps. */
function adapt(root: HTMLElement): Embed[] {
  const doc = root.ownerDocument
  const embeds: Embed[] = []
  const unwrap = (el: Element) => el.replaceWith(...Array.from(el.childNodes))

  for (const img of Array.from(root.querySelectorAll('img'))) {
    const src = img.getAttribute('src') ?? ''
    // What follows a "|" is the size in Obsidian, unless it is a caption
    const title = (img.getAttribute('alt') ?? '').replace(/(^|\|)\s*\d+(x\d+)?\s*$/, '').trim()
    if (/^https?:/i.test(src)) {
      // A picture on the web stays there, the diary only links to it
      const link = doc.createElement('a')
      link.setAttribute('href', src)
      link.textContent = title || src
      img.replaceWith(link)
      continue
    }
    if (src && !/^\w+:/.test(src)) {
      let target = src
      try {
        target = decodeURIComponent(src)
      } catch {
        // A "%" in the name of the file
      }
      embeds.push({ target, title })
    }
    img.remove()
  }
  for (const a of Array.from(root.querySelectorAll('a'))) {
    if (!/^(https?|mailto):/i.test(a.getAttribute('href') ?? '')) unwrap(a)
  }
  for (const del of Array.from(root.querySelectorAll('del'))) {
    const s = doc.createElement('s')
    s.append(...Array.from(del.childNodes))
    del.replaceWith(s)
  }
  for (const table of Array.from(root.querySelectorAll('table'))) {
    const rows = Array.from(table.querySelectorAll('tr')).map((tr) => {
      const p = doc.createElement('p')
      Array.from(tr.children).forEach((cell, i) => {
        p.append(...(i ? [' | '] : []), ...Array.from(cell.childNodes))
      })
      return p
    })
    table.replaceWith(...rows)
  }
  // The editor puts the text of a list item in a paragraph
  for (const li of Array.from(root.querySelectorAll('li'))) {
    const inline: ChildNode[] = []
    for (const node of Array.from(li.childNodes)) {
      if (node.nodeType === 1 && !INLINE.test(node.nodeName)) break
      inline.push(node)
    }
    if (inline.some((node) => node.textContent?.trim())) {
      const p = doc.createElement('p')
      li.prepend(p)
      p.append(...inline)
      const last = p.lastChild
      if (last?.nodeType === 3) last.textContent = last.textContent!.trimEnd()
    }
  }
  root.normalize() // joins the texts around what was removed
  for (const p of Array.from(root.querySelectorAll('p'))) {
    if (p.hasAttribute('data-empty')) p.removeAttribute('data-empty')
    else if (!p.textContent?.trim()) p.remove()
    else {
      // Left over where a picture was
      while (p.lastChild?.nodeName === 'BR') p.lastChild.remove()
      while (p.firstChild?.nodeName === 'BR') p.firstChild.remove()
      if (p.firstChild?.nodeType === 3)
        p.firstChild.textContent = p.firstChild.textContent!.trimStart()
    }
  }
  return embeds
}

/**
 * The text of a note as the diary stores it. With `emptyLines`, every empty
 * line beyond the one between two paragraphs is one the writer left on purpose,
 * as in the diary's own export.
 */
export function markdownToHtml(markdown: string, { emptyLines = false } = {}): ReadMarkdown {
  const tokens = marked.lexer(markdown)
  const tags = new Set<string>()
  marked.walkTokens(tokens, (token) => {
    // Escaped signs and code are tokens of other types
    if (token.type !== 'text' || (token as Tokens.Text).tokens) return
    for (const [, tag] of token.raw.matchAll(HASHTAG)) tags.add(tag.replace(/\/+$/, ''))
  })

  let html = ''
  let newlines = 0
  for (const token of tokens) {
    if (token.type !== 'space') {
      if (emptyLines && html) html += '<p data-empty></p>'.repeat(Math.max(0, newlines - 2))
      html += marked.parser(Object.assign([token as Token], { links: tokens.links }))
      newlines = 0
    }
    newlines += /\n*$/.exec(token.raw)![0].length
  }

  const doc = new DOMParser().parseFromString(html, 'text/html')
  const embeds = adapt(doc.body)
  return {
    // The line breaks between blocks mean nothing, but would be stored
    html: sanitizeEntryHtml(doc.body.innerHTML).replace(BLOCK_BREAK, '$1').trim(),
    embeds,
    tags: [...tags],
  }
}
