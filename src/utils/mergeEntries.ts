import type { JSONContent } from '@tiptap/core'
import type { Entry, PhotoFocus, PhotoView } from '@/types'
import { calculateWordCount } from './calculateWordCount'
import { entryTime, oldestFirst } from './entryTime'
import { localDateKey } from './localDate'

/** An attachment of one of the entries, and its name in the merged entry */
export interface MergedAttachment {
  entryId: string
  name: string
  newName: string
  contentType: string
}

export interface MergePlan {
  /** The merged entry, still without id, revision and attachments */
  entry: Omit<Entry, '_id' | '_rev' | '_attachments'>
  attachments: MergedAttachment[]
  /** The entries are from different days, and only one date can stay */
  severalDays: boolean
  /** Places that the merged entry has no room for */
  droppedPlaces: NonNullable<Entry['location']>[]
}

const oneLine = (text: string | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function hasText(entry: Entry): boolean {
  const html = entry.content ?? ''
  if (/<(img|hr|video|audio|iframe)\b/i.test(html)) return true
  return html.replace(/<[^>]*>|&nbsp;|\s/g, '') !== ''
}

/** `name`, or one with a number that isn't taken. Never the same for two files. */
function freeName(name: string, taken: Set<string>): string {
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ''
  let free = name
  for (let n = 2; taken.has(free); n++) free = `${base}-${n}${extension}`
  taken.add(free)
  return free
}

function isSamePlace(a: Entry['location'], b: Entry['location']): boolean {
  if (!a || !b) return a === b
  // About a hundred metres
  return (
    Math.abs(a.latitude - b.latitude) < 0.001 && Math.abs(a.longitude - b.longitude) < 0.001
  )
}

/** The focus of every picture under its new name, and the main picture of the main entry. */
function mergePhotoViews(
  main: Entry,
  sources: Entry[],
  attachments: MergedAttachment[],
): PhotoView | undefined {
  const focus: Record<string, PhotoFocus> = {}
  let mainPhoto: string | undefined
  for (const { entryId, name, newName } of attachments) {
    const view = sources.find((e) => e._id === entryId)?.photoView
    if (view?.focus?.[name]) focus[newName] = view.focus[name]
    if (entryId === main._id && view?.main === name) mainPhoto = newName
  }
  const hasFocus = Object.keys(focus).length > 0
  if (!mainPhoto && !hasFocus) return undefined
  return { ...(mainPhoto && { main: mainPhoto }), ...(hasFocus && { focus }) }
}

/** The titles of the files under their new names. */
function mergeAttachmentTitles(
  sources: Entry[],
  attachments: MergedAttachment[],
): Record<string, string> | undefined {
  const titles: Record<string, string> = {}
  for (const { entryId, name, newName } of attachments) {
    const title = sources.find((e) => e._id === entryId)?.attachmentTitles?.[name]
    if (title) titles[newName] = title
  }
  return Object.keys(titles).length ? titles : undefined
}

/** The entry that is most likely the main one: with a headline, then with the most text. */
export function suggestMain(entries: Entry[]): Entry {
  const byTime = [...entries].sort(oldestFirst)
  return byTime.reduce((best, entry) => {
    const headline = +!!oneLine(entry.title) - +!!oneLine(best.title)
    const text = calculateWordCount(entry.content ?? '') - calculateWordCount(best.content ?? '')
    return headline > 0 || (headline === 0 && text > 0) ? entry : best
  })
}

/**
 * What comes out when readable entries are merged: the date and headline of
 * the main one, then its text and that of the others in the order of their
 * time. Other headlines stay as headings above their text.
 */
export function planMerge(
  entries: Entry[],
  mainId: string,
  formatDay: (entry: Entry) => string,
): MergePlan {
  const main = entries.find((e) => e._id === mainId)
  if (!main) throw new Error('The main entry is not among the entries to merge')
  const all = [
    main,
    ...entries.filter((e) => e !== main).sort(oldestFirst),
  ]
  // A merge that was interrupted before the old entries were removed leaves
  // them next to the merged one. What that one already has must not double.
  const sources = all.filter(
    (e) => !all.some((other) => other.mergedFrom && other.mergedFrom[e._id] === e._rev),
  )

  const title = main.title?.trim() ? main.title : (all.find((e) => e.title?.trim())?.title ?? '')
  const mainDay = localDateKey(entryTime(main))

  const html: string[] = []
  const nodes: JSONContent[] = []
  // Older entries only have HTML; the editor then reads that
  let hasJson = true
  for (const entry of sources) {
    const headline = oneLine(entry.title)
    const heading = headline === oneLine(title) ? '' : headline
    const otherDay =
      localDateKey(entryTime(entry)) !== mainDay && (heading || hasText(entry))
        ? formatDay(entry)
        : ''
    const line = heading && otherDay ? `${heading} (${otherDay})` : heading || otherDay
    if (line) {
      html.push(`<h3>${escapeHtml(line)}</h3>`)
      nodes.push({
        type: 'heading',
        attrs: { level: 3 },
        content: [{ type: 'text', text: line }],
      })
    }
    if (!hasText(entry)) continue
    html.push(entry.content)
    if (entry.contentJSON?.content) nodes.push(...entry.contentJSON.content)
    else hasJson = false
  }

  const taken = new Set<string>()
  const attachments = sources.flatMap((entry) =>
    Object.entries(entry._attachments ?? {}).map(([name, { content_type }]) => ({
      entryId: entry._id,
      name,
      newName: freeName(name, taken),
      contentType: content_type,
    })),
  )

  const places = all.flatMap((e) => (e.location ? [e.location] : []))
  const droppedPlaces = places.filter(
    (place, i) => places.findIndex((other) => isSamePlace(other, place)) === i && i > 0,
  )

  const mergedFrom: Record<string, string> = {}
  for (const entry of all) {
    Object.assign(mergedFrom, entry.mergedFrom, { [entry._id]: entry._rev ?? '' })
  }

  const content = html.join('')
  const { _id, _rev, _attachments, ...kept } = main
  void [_id, _rev, _attachments]
  return {
    entry: {
      ...kept,
      title,
      content,
      contentJSON: hasJson && nodes.length ? { type: 'doc', content: nodes } : undefined,
      wordCount: calculateWordCount(content),
      tags: [...new Set(all.flatMap((e) => e.tags ?? []))].filter((tag) => tag !== ''),
      location: places[0],
      photoView: mergePhotoViews(main, sources, attachments),
      attachmentTitles: mergeAttachmentTitles(sources, attachments),
      favorite: all.some((e) => e.favorite),
      ...(all.some((e) => e.milestone) && { milestone: true }),
      ...(all.some((e) => e.shortOk) && { shortOk: true }),
      // What was hidden must not show up because of the merge
      restricted: all.some((e) => e.restricted),
      mergedFrom,
    },
    attachments,
    severalDays: all.some((e) => localDateKey(entryTime(e)) !== mainDay),
    droppedPlaces,
  }
}
