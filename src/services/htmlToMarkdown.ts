import DOMPurify from 'dompurify'
import TurndownService from 'turndown'
import { ALLOWED_TAGS } from './book'

/** Stands for an empty line the writer left on purpose; from Unicode's private area */
const EMPTY_LINE = '\ue000'

const service = new TurndownService({
  headingStyle: 'atx',
  hr: '---',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  // Underscores inside a word don't format it
  emDelimiter: '*',
})

const escapeMarkdown = service.escape.bind(service)

/** Escapes signs that Markdown, or Obsidian's additions to it, would take for formatting. */
service.escape = (text) => {
  let escaped = escapeMarkdown(text)
    .replace(/^(\d+)\)(?=\s|$)/, '$1\\)')
    // HTML, and characters by their HTML name
    .replace(/<(?=[\p{L}/!?])/gu, '\\<')
    .replace(/&(?=#?\w+;)/g, '\\&')
    // Tags, highlights, comments and strikethrough
    .replace(/(^|[^\\\p{L}\p{N}#])#(?=[\p{L}\p{N}_])/gu, '$1\\#')
    .replace(
      /(\\*)(={2,}|~{2,}|%{2,})/g,
      (_, slashes: string, signs: string) =>
        // An odd one is Turndown's, which only escapes the first sign
        slashes.slice(slashes.length % 2) + signs.replace(/./g, '\\$&'),
    )
  // Two of them enclose a formula
  if (escaped.split('$').length > 2) escaped = escaped.replace(/\$/g, '\\$')
  return escaped
}

service.addRule('strikethrough', {
  filter: ['s', 'del'],
  replacement: (content) => (content.trim() ? `~~${content}~~` : content),
})
service.addRule('highlight', {
  filter: ['mark'],
  replacement: (content) => (content.trim() ? `==${content}==` : content),
})
// Markdown has no signs for these, but allows HTML
service.addRule('html', {
  filter: ['u', 'sub', 'sup'],
  replacement: (content, node) => {
    const tag = node.nodeName.toLowerCase()
    return content.trim() ? `<${tag}>${content}</${tag}>` : content
  },
})
service.addRule('webAddress', {
  filter: (node) =>
    node.nodeName === 'A' &&
    /^https?:[^\s<>]+$/.test(node.textContent ?? '') &&
    node.getAttribute('href') === node.textContent,
  replacement: (_, node) => `<${node.textContent}>`,
})
// Like Turndown's own rule, with a single space after the sign
service.addRule('listItem', {
  filter: 'li',
  replacement: (content, node) => {
    const list = node.parentNode as HTMLElement
    let sign = '- '
    if (list?.nodeName === 'OL') {
      const start = Number(list.getAttribute('start') ?? 1)
      sign = `${start + Array.from(list.children).indexOf(node as HTMLElement)}. `
    }
    const text = content.trim().replace(/\n(?=[^\n])/g, `\n${' '.repeat(sign.length)}`)
    return `${sign}${text}${node.nextSibling ? '\n' : ''}`
  },
})

/** The text of an entry or collection as Markdown that Obsidian and other editors read. */
export function htmlToMarkdown(html: string): string {
  const root = DOMPurify.sanitize(html.replace(/\ue000/g, ''), {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ['href', 'start'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  })!
  for (const a of Array.from(root.querySelectorAll('a'))) {
    // Links inside the app lead nowhere outside it
    if (!/^(https?|mailto):/i.test(a.getAttribute('href') ?? '')) {
      a.replaceWith(...Array.from(a.childNodes))
    }
  }
  // The editor wraps every list item in a paragraph, which would spread out the list
  for (const p of Array.from(root.querySelectorAll('li > p:first-child'))) {
    if (!p.parentElement!.querySelector(':scope > p ~ p')) {
      p.replaceWith(...Array.from(p.childNodes))
    }
  }
  for (const p of Array.from(root.children)) {
    if (p.nodeName === 'P' && !p.textContent?.trim()) p.textContent = EMPTY_LINE
  }
  return service
    .turndown(root)
    .replace(/\n\n\ue000/g, '\n')
    .replace(/\ue000/g, '')
    .trim()
}
