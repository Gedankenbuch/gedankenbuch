import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSchema } from '@tiptap/core'
import { DOMParser } from '@tiptap/pm/model'
import StarterKit from '@tiptap/starter-kit'
import { clickedCaret, editorPosition } from '../clickedCaret'

const schema = getSchema([StarterKit])

const render = (html: string): HTMLElement => {
  const root = document.createElement('div')
  root.innerHTML = html
  document.body.append(root)
  return root
}

/** Text before and after the cursor in the paragraph it lands in. */
const around = (root: HTMLElement, node: Node, offset: number, keepSpaces = false) => {
  const pos = editorPosition(schema, { root, node, offset }, keepSpaces)!
  const doc = DOMParser.fromSchema(schema).parse(root, {
    preserveWhitespace: keepSpaces ? 'full' : false,
  })
  const { parent, parentOffset } = doc.resolve(pos)
  return [
    parent.textBetween(0, parentOffset, '', '\n'),
    parent.textBetween(parentOffset, parent.content.size, '', '\n'),
  ]
}

afterEach(() => {
  document.body.innerHTML = ''
  Reflect.deleteProperty(document, 'caretPositionFromPoint')
})

describe('editorPosition', () => {
  it('finds a spot inside formatted text', () => {
    const root = render('<p>one</p><p>two <strong>three</strong> four</p>')
    const bold = root.querySelector('strong')!.firstChild!
    expect(around(root, bold, 2)).toEqual(['two th', 'ree four'])
  })

  it('finds a spot in a list and after a line break', () => {
    const root = render('<ul><li><p>a</p></li><li><p>bcd</p></li></ul><p>x<br>yz</p>')
    expect(around(root, root.querySelectorAll('p')[1].firstChild!, 1)).toEqual(['b', 'cd'])
    expect(around(root, root.querySelectorAll('p')[2].lastChild!, 1)).toEqual(['x\ny', 'z'])
  })

  it('finds an empty paragraph', () => {
    const root = render('<p>one</p><p></p><p>two</p>')
    const pos = editorPosition(schema, { root, node: root.children[1], offset: 0 }, false)
    expect(pos).toBe(6)
  })

  it('counts repeated spaces when the editor keeps them', () => {
    const root = render('<p>one   two</p>')
    expect(around(root, root.firstChild!.firstChild!, 7, true)).toEqual(['one   t', 'wo'])
  })
})

describe('clickedCaret', () => {
  const stubCaret = (offsetNode: Node, offset: number) =>
    Object.assign(document, { caretPositionFromPoint: vi.fn(() => ({ offsetNode, offset })) })

  it('returns the spot under a click on the text', () => {
    const root = render('<p>one</p>')
    const node = root.firstChild!.firstChild!
    stubCaret(node, 2)
    expect(clickedCaret(new MouseEvent('click', { detail: 1 }), root)).toEqual({
      root,
      node,
      offset: 2,
    })
  })

  it('ignores clicks beside the text and clicks made by code', () => {
    const root = render('<p>one</p>')
    stubCaret(document.body, 0)
    expect(clickedCaret(new MouseEvent('click', { detail: 1 }), root)).toBeNull()
    stubCaret(root.firstChild!, 0)
    expect(clickedCaret(new MouseEvent('click', { detail: 0 }), root)).toBeNull()
  })
})
