/** Returns `name`, or a variant of it that isn't in `taken`. */
export function uniqueAttachmentName(name: string, taken: string[]): string {
  if (!taken.includes(name)) return name
  console.warn(`Attachment with name ${name} already exists, renaming...`)
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  return `${base}-${Date.now()}${ext}`
}
