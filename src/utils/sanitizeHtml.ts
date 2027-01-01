import DOMPurify from 'dompurify'

// prettier-ignore
const ALLOWED_TAGS = [
  'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'hr', 'div',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
  'del', 'strike', 'code', 'a', 'span', 'sub', 'sup', 'mark', 'small',
]

/**
 * Sanitizes entry HTML before it is rendered or loaded into the editor.
 *
 * Entries can arrive through CouchDB sync, so their content must not be
 * trusted even though it is sanitized on save. Run this on every path that
 * turns stored entry HTML into DOM.
 *
 * Only text formatting is left. Forms, styles, classes and pictures could
 * imitate the app, such as its question for the passphrase, or call a server.
 */
export function sanitizeEntryHtml(html: string | null | undefined): string {
  if (!html) return ''
  return DOMPurify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR: ['href', 'rel', 'title', 'start'] })
}

/**
 * Extracts plain text from entry HTML without executing anything.
 *
 * Parsing with DOMParser creates an inert document, so `<img onerror>` and
 * similar handlers never fire, unlike assigning to `innerHTML` of an element
 * created in the live document.
 */
export function htmlToPlainText(html: string | null | undefined): string {
  if (!html) return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return doc.body.textContent || ''
}
