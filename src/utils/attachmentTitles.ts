type Titles = Record<string, string>

/** `titles` with a new one for a file, or without it if `title` is empty. Undefined if none is left. */
export function changeAttachmentTitle(
  titles: Titles | undefined,
  name: string,
  title: string,
): Titles | undefined {
  const { [name]: _old, ...rest } = titles ?? {}
  void _old
  const clean = title.replace(/\s+/g, ' ').trim()
  const changed = clean ? { ...rest, [name]: clean } : rest
  return Object.keys(changed).length ? changed : undefined
}
