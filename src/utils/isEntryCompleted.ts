import type { Entry } from '../types'
import { isImageAttachment } from './isImageAttachment'

export function isEntryCompleted(entry: Entry): boolean {
  const wordCount = entry.wordCount || 0
  const hasImage = entry._attachments && Object.keys(entry._attachments).some((k) => 
    isImageAttachment(k, entry._attachments![k].content_type)
  )
  // "picture + some text" (text > 0) OR "text" (text > 20)
  if (hasImage && wordCount > 0) return true
  if (wordCount > 20) return true
  return false
}
