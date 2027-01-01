import type { Page, PageBody } from '@/types/page'
import { pageBody } from '@/services/pageCrypto'
import { htmlToSearchText } from './textSearch'

/** Describe a period together, so they come from the same page */
const PERIOD = ['start', 'end', 'ongoing', 'chapter'] as const

/** Only collections of the same kind can become one: a journey is not a person. */
export function canMergePages(from: Page, into: Page): boolean {
  return from._id !== into._id && from.kind === into.kind
}

/**
 * What `into` says once `from` has become part of it: its own title, tag and
 * dates, what it lacked from the other, and the text and details of both.
 * Merging the same two again changes nothing. Pictures are left to the caller.
 */
export function mergedBody(into: Page, from: Page): PageBody {
  const own = pageBody(into)
  const other = pageBody(from)
  delete other.cover
  if (PERIOD.some((field) => own[field] !== undefined)) {
    for (const field of PERIOD) delete other[field]
  }
  const body = { ...other, ...withoutUnset(own) }

  if (htmlToSearchText(other.content) && !own.content.includes(other.content)) {
    const ownText = htmlToSearchText(own.content)
    body.content = ownText ? own.content + other.content : other.content
    // The editor falls back to the HTML if one of them lacks the JSON
    const [a, b] = [own.contentJSON?.content, other.contentJSON?.content]
    if (!ownText) body.contentJSON = other.contentJSON
    else if (a && b) body.contentJSON = { ...own.contentJSON, content: [...a, ...b] }
    else body.contentJSON = undefined
  } else {
    body.content = own.content
    body.contentJSON = own.contentJSON
  }

  const details = [...(own.details ?? [])]
  for (const detail of other.details ?? []) {
    if (!details.some((d) => d.label === detail.label && d.value === detail.value)) {
      details.push(detail)
    }
  }
  if (details.length) body.details = details

  // It can't belong to itself, should one of them have been inside the other
  const partOf = [...new Set([...(own.partOf ?? []), ...(other.partOf ?? [])])].filter(
    (id) => id !== into._id && id !== from._id,
  )
  if (partOf.length) body.partOf = partOf
  else delete body.partOf

  // What either of them hides stays hidden
  if (own.restricted || other.restricted) body.restricted = true
  return body
}

function withoutUnset(body: PageBody): PageBody {
  return Object.fromEntries(
    Object.entries(body).filter(([, value]) => value !== undefined && value !== ''),
  ) as unknown as PageBody
}
