import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { nextTick } from 'vue'
import FormatBar from '../FormatBar.vue'

let editor: Editor

const mountBar = (content: string) => {
  editor = new Editor({ content, extensions: [StarterKit] })
  editor.commands.selectAll()
  return mount(FormatBar, { props: { editor } })
}

afterEach(() => editor.destroy())

describe('FormatBar', () => {
  it.each([
    ['bold', '<p><strong>Text</strong></p>'],
    ['italic', '<p><em>Text</em></p>'],
    ['underline', '<p><u>Text</u></p>'],
    ['heading', '<h2>Text</h2>'],
    ['bulletList', '<ul><li><p>Text</p></li></ul>'],
    ['numberedList', '<ol><li><p>Text</p></li></ol>'],
    ['quote', '<blockquote><p>Text</p></blockquote>'],
  ])('turns %s on and off again', async (name, html) => {
    const button = mountBar('<p>Text</p>').get(`[data-test="format-${name}"]`)
    await button.trigger('click')
    // StarterKit keeps an empty paragraph after the last block
    expect(editor.getHTML().replace(/<p><\/p>$/, '')).toBe(html)
    await button.trigger('click')
    expect(editor.getHTML().replace(/<p><\/p>$/, '')).toBe('<p>Text</p>')
  })

  it('turns a heading of any level back into text', async () => {
    const wrapper = mountBar('<h1>Text</h1>')
    editor.commands.setTextSelection(2)
    await nextTick()
    await wrapper.get('[data-test="format-heading"]').trigger('click')
    expect(editor.getHTML().replace(/<p><\/p>$/, '')).toBe('<p>Text</p>')
  })

  it('leaves the focus in the text when a button is pressed', () => {
    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    mountBar('<p>Text</p>').get('[data-test="format-bold"]').element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  describe('remove formatting', () => {
    const pasted =
      '<h1>Trip</h1><p>A <strong><a href="https://example.com">link</a></strong></p>' +
      '<blockquote><ul><li><p>One</p><ul><li><p><em>Two</em></p></li></ul></li></ul></blockquote><p>End</p>'

    it('turns everything selected into plain paragraphs', async () => {
      await mountBar(pasted).get('[data-test="format-clear"]').trigger('click')
      expect(editor.getHTML()).toBe('<p>Trip</p><p>A link</p><p>One</p><p>Two</p><p>End</p>')
    })

    it('without a selection, cleans the paragraph with the caret and leaves the caret there', async () => {
      const wrapper = mountBar('<p><strong>First</strong></p><h2><em>Second</em></h2>')
      editor.commands.setTextSelection(11)
      await wrapper.get('[data-test="format-clear"]').trigger('click')
      expect(editor.getHTML()).toContain('<p><strong>First</strong></p><p>Second</p>')
      expect(editor.state.selection.empty).toBe(true)
      expect(editor.state.selection.from).toBe(11)
    })
  })
})
