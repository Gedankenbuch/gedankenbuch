import { sanitizeEntryHtml } from './sanitizeHtml'

// Filled by public/share-target-sw.js; keep the name the same there
const SHARE_CACHE = 'shared-content'

/** Something another app shared with the diary. */
export interface SharedContent {
  title: string
  text: string
  url: string
  files: File[]
  /** Forgets it, once it is in an entry */
  remove: () => Promise<void>
}

/** What was shared and isn't in an entry yet, oldest first. */
export async function pendingShares(): Promise<SharedContent[]> {
  // Not there without https
  if (!('caches' in globalThis) || !(await caches.has(SHARE_CACHE))) return []
  const cache = await caches.open(SHARE_CACHE)
  const shares: SharedContent[] = []
  // In the order they were added
  for (const request of await cache.keys()) {
    const remove = async () => void (await cache.delete(request))
    try {
      const form = await (await cache.match(request))!.formData()
      const field = (name: string) => {
        const value = form.get(name)
        return typeof value === 'string' ? value.trim() : ''
      }
      const files = form.getAll('files').filter((f): f is File => f instanceof File && f.size > 0)
      const share = { title: field('title'), text: field('text'), url: field('url'), files, remove }
      if (share.title || share.text || share.url || files.length) shares.push(share)
      else await remove()
    } catch (error) {
      console.error('Dropping shared content that could not be read', error)
      await remove()
    }
  }
  return shares
}

const URL_PATTERN = /https?:\/\/[^\s<>"]+/g

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Escapes a line of plain text and makes its web addresses links. */
function lineToHtml(line: string): string {
  let html = ''
  let end = 0
  for (const match of line.matchAll(URL_PATTERN)) {
    // Punctuation after an address belongs to the sentence
    const url = match[0].replace(/[.,;:!?'")\]]+$/, '')
    html += escapeHtml(line.slice(end, match.index))
    html += `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`
    end = match.index + url.length
  }
  return html + escapeHtml(line.slice(end))
}

/**
 * Header and text for the entry about a share. The text ends with an empty
 * paragraph, where the cursor goes, if there is anything to write below.
 */
export function sharedEntryText(share: Pick<SharedContent, 'title' | 'text' | 'url'>): {
  title: string
  content: string
} {
  const lines = share.text.split(/\r?\n/).map((line) => line.trim())
  // Android puts the address in the text, or sometimes in the title
  const titleIsUrl = /^https?:\/\/\S+$/.test(share.title)
  const title = titleIsUrl ? '' : share.title.replace(/\s+/g, ' ')
  for (const url of [titleIsUrl ? share.title : '', share.url]) {
    if (url && !lines.some((line) => line.includes(url))) lines.push(url)
  }
  const paragraphs = lines.filter((line) => line && line !== title)
  if (!paragraphs.length) return { title, content: '' }
  const html = [...paragraphs.map(lineToHtml), ''].map((line) => `<p>${line}</p>`).join('')
  return { title, content: sanitizeEntryHtml(html) }
}
