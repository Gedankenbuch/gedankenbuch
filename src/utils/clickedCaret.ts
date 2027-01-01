import { DOMParser, type Schema } from '@tiptap/pm/model'

/** A spot in an entry's displayed text, as the browser reports it. */
export interface ClickedCaret {
  /** Element holding the whole displayed text */
  root: Element
  node: Node
  offset: number
}

/**
 * Finds the spot in `root` under a click. Null for clicks beside the text and
 * for clicks made by code, which have no position.
 */
export function clickedCaret(event: MouseEvent, root: Element | null): ClickedCaret | null {
  if (!root || event.detail === 0) return null
  const { clientX: x, clientY: y } = event
  let node: Node | undefined
  let offset = 0
  if (document.caretPositionFromPoint) {
    const position = document.caretPositionFromPoint(x, y)
    node = position?.offsetNode
    offset = position?.offset ?? 0
  } else if (document.caretRangeFromPoint) {
    // Safari before 18.4
    const range = document.caretRangeFromPoint(x, y)
    node = range?.startContainer
    offset = range?.startOffset ?? 0
  }
  return node && node !== root && root.contains(node) ? { root, node, offset } : null
}

/**
 * The editor position of a clicked spot. The displayed text is parsed the way
 * the editor parses it, so lists, line breaks and empty paragraphs count alike.
 * Pass `keepSpaces` when the editor didn't load its text from HTML, where runs
 * of spaces are collapsed.
 */
export function editorPosition(
  schema: Schema,
  { root, node, offset }: ClickedCaret,
  keepSpaces: boolean,
): number | null {
  const spot: { node: Node; offset: number; pos?: number } = { node, offset }
  DOMParser.fromSchema(schema).parse(root, {
    preserveWhitespace: keepSpaces ? 'full' : false,
    findPositions: [spot],
  })
  return spot.pos ?? null
}
