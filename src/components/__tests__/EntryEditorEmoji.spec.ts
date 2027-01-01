/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { Editor } from '@tiptap/core'
import EntryEditor from '../EntryEditor.vue'
import { loadEmojis } from '@/utils/emoji'

let wrapper: VueWrapper
let editor: Editor

/** Types like a user would: each character goes through the input rules. */
const type = async (text: string): Promise<void> => {
  const { view } = editor
  for (const char of text) {
    const { from, to } = view.state.selection
    const handled = view.someProp('handleTextInput', (f) =>
      f(view, from, to, char, () => view.state.tr.insertText(char, from, to)),
    )
    if (!handled) view.dispatch(view.state.tr.insertText(char, from, to))
  }
  await flushPromises()
}

const press = async (key: string, init: KeyboardEventInit = {}): Promise<void> => {
  editor.view.dom.dispatchEvent(
    // ProseMirror goes by the key code for Esc
    new KeyboardEvent('keydown', {
      key,
      keyCode: key === 'Escape' ? 27 : 0,
      bubbles: true,
      cancelable: true,
      ...init,
    }),
  )
  await flushPromises()
}

const list = () => document.querySelector('[data-test="emoji-suggestions"]')
const options = () => [...(list()?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])]

const mountEditor = async (modelValue = ''): Promise<void> => {
  wrapper = mount(EntryEditor, {
    attachTo: document.body,
    props: { modelValue, entryId: '1' },
    global: { stubs: { Teleport: true } },
  })
  await flushPromises()
  editor = (wrapper.vm as any).editor
  editor.commands.focus('end')
}

describe('typing emojis in the entry editor', () => {
  beforeAll(async () => {
    // jsdom has no layout, which the editor asks for when it scrolls to the caret
    Element.prototype.scrollIntoView = vi.fn()
    Range.prototype.getClientRects = () => [new DOMRect()] as unknown as DOMRectList
    Range.prototype.getBoundingClientRect = () => new DOMRect()
    await loadEmojis()
  })

  beforeEach(async () => {
    setActivePinia(createPinia())
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    await mountEditor()
  })

  afterEach(() => wrapper.unmount())

  it('replaces a text code when its closing colon is typed', async () => {
    await type('Nice :smile: day (:+1:)')
    expect(editor.getHTML()).toBe('<p>Nice 😄 day (👍)</p>')
  })

  it('replaces a smiley once a space follows it', async () => {
    await type('Hi :-)')
    expect(editor.getText()).toBe('Hi :-)')
    await type(' there')
    expect(editor.getText()).toBe('Hi 🙂 there')
  })

  it.each([
    'at 10:30: go',
    'Freund:innen: ja',
    'https://example.com ',
    ':unknowncode: ',
    'a:) b',
    ':Danke ',
    '12:100: ',
  ])('leaves "%s" alone', async (text) => {
    await type(text)
    expect(editor.getText()).toBe(text)
  })

  it('leaves code alone', async () => {
    editor.commands.setContent('<pre><code>x</code></pre>')
    editor.commands.setTextSelection(2)
    await type(' :smile: :) y')
    expect(editor.getText()).toContain('x :smile: :) y')
    await type(' :smi')
    expect(list()).toBeNull()
  })

  it('brings the typed text back with Backspace', async () => {
    await type('Hi :) ')
    expect(editor.getText()).toBe('Hi 🙂 ')
    await press('Backspace')
    expect(editor.getText()).toBe('Hi :) ')
    await type('and :smile:')
    await press('Backspace')
    expect(editor.getText()).toBe('Hi :) and :smile:')
  })

  it('converts a smiley at the end of a line and at the end of the entry', async () => {
    await type('One :)')
    await press('Enter')
    await type('Two :D')
    await press('Enter', { ctrlKey: true })
    expect(wrapper.emitted('update:modelValue')).toEqual([['<p>One 🙂</p><p>Two 😄</p>']])
  })

  it('offers a list after two letters and picks from it with the keyboard', async () => {
    await type('A :s')
    expect(list()).toBeNull()
    await type('mile')
    expect(options()[0].textContent).toContain('😄')
    expect(options()[0].getAttribute('aria-selected')).toBe('true')

    await press('ArrowDown')
    expect(options()[1].getAttribute('aria-selected')).toBe('true')
    await press('ArrowUp')
    await press('Enter')
    expect(editor.getHTML()).toBe('<p>A 😄</p>')
    expect(list()).toBeNull()
  })

  it('picks from the list with a click', async () => {
    await type(':kaffee')
    options()[0].click()
    await flushPromises()
    expect(editor.getText()).toBe('☕')
  })

  it('closes only the list with Esc, then cancels the edit with the next one', async () => {
    await type(':smile')
    await press('Escape')
    expect(list()).toBeNull()
    expect(editor.getText()).toBe(':smile')
    expect(wrapper.emitted('cancel')).toBeUndefined()
    await press('Escape')
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })

  it('keeps Enter and Ctrl+Enter working around the list', async () => {
    await type(':qqqq')
    await press('Enter')
    expect(editor.getHTML()).toBe('<p>:qqqq</p><p></p>')
    await type(':smile')
    await press('Enter', { ctrlKey: true })
    expect(wrapper.emitted('done')).toHaveLength(1)
    expect(editor.getText()).toContain(':smile')
  })
})
