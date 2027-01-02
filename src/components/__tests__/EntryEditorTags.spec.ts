/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { Editor } from '@tiptap/core'
import EntryEditor from '../EntryEditor.vue'
import { useEntriesStore } from '@/stores/entries'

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

const list = () => document.querySelector('[data-test="tag-suggestions"]')
const options = () => [...(list()?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])]

const added: string[] = []
const removeTag = vi.fn((tag: string) => void added.splice(added.indexOf(tag), 1))

const mountEditor = async (tagging = true): Promise<void> => {
  const entries = useEntriesStore()
  entries.allTags = ['Arbeit', 'Anna', 'Rom', 'Rom 2024']
  entries.loadAllTags = vi.fn()
  const addTag = (tag: string): boolean => {
    if (added.includes(tag)) return false
    added.push(tag)
    return true
  }
  wrapper = mount(EntryEditor, {
    attachTo: document.body,
    props: { modelValue: '', entryId: '1', ...(tagging && { addTag, removeTag }) },
    global: { stubs: { Teleport: true } },
  })
  await flushPromises()
  editor = (wrapper.vm as any).editor
  editor.commands.focus('end')
}

let onPhone = false

describe('typing tags in the entry editor', () => {
  beforeAll(() => {
    // jsdom has no layout, which the editor asks for when it scrolls to the caret
    Element.prototype.scrollIntoView = vi.fn()
    Range.prototype.getClientRects = () => [new DOMRect()] as unknown as DOMRectList
    Range.prototype.getBoundingClientRect = () => new DOMRect()
  })

  beforeEach(async () => {
    added.length = 0
    removeTag.mockClear()
    setActivePinia(createPinia())
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: !onPhone,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    await mountEditor()
  })

  afterEach(() => {
    onPhone = false
    wrapper.unmount()
  })

  it('picks an existing tag with Enter and keeps the word', async () => {
    await type('Lunch with #an')
    expect(options().map((o) => o.textContent)).toEqual(['Anna', expect.stringContaining('Create')])
    await press('Enter')
    expect(editor.getHTML()).toBe('<p>Lunch with Anna</p>')
    expect(added).toEqual(['Anna'])
    expect(list()).toBeNull()
  })

  it('creates a new tag from the last row', async () => {
    await type('#Ann')
    await press('ArrowDown')
    options()[1].click()
    await flushPromises()
    expect(editor.getText()).toBe('Ann')
    expect(added).toEqual(['Ann'])
  })

  it('tags with exactly what was typed when a space follows', async () => {
    await type('With #anna and #Ben, in #Rom today')
    expect(editor.getText()).toBe('With Anna and Ben, in Rom today')
    expect(added).toEqual(['Anna', 'Ben', 'Rom'])
  })

  it('takes the tag back with Backspace, and only then', async () => {
    await type('#Ben ')
    await press('Backspace')
    expect(editor.getText()).toBe('#Ben ')
    expect(added).toEqual([])
    await type('is text')
    expect(editor.getText()).toBe('#Ben is text')
    expect(added).toEqual([])

    await type(' #Anna x')
    await press('Backspace')
    expect(removeTag).toHaveBeenCalledTimes(1)
    expect(added).toEqual(['Anna'])
  })

  it('leaves a hashtag as text after Esc', async () => {
    await type('A #Ben')
    await press('Escape')
    expect(list()).toBeNull()
    expect(wrapper.emitted('cancel')).toBeUndefined()
    await type(' b')
    await press('Enter', { ctrlKey: true })
    expect(editor.getText()).toBe('A #Ben b')
    expect(added).toEqual([])
  })

  it('completes a hashtag typed last when saving', async () => {
    await type('With #anna')
    await press('Enter', { ctrlKey: true })
    expect(wrapper.emitted('update:modelValue')).toEqual([['<p>With Anna</p>']])
    expect(added).toEqual(['Anna'])
  })

  it('still makes headings', async () => {
    await type('# Title')
    expect(editor.getHTML()).toEqual(expect.stringContaining('<h1>Title</h1>'))
  })

  it('has one bar on phones, with the formatting between Cancel and Save', async () => {
    const bar = () => document.querySelector('[data-test="editor-mobile-bar"]')
    expect(bar()).toBeNull()
    wrapper.unmount()
    onPhone = true
    await mountEditor()
    const names = [...bar()!.querySelectorAll('button')].map((button) => button.dataset.test)
    expect(names.slice(0, 5)).toEqual([
      'editor-cancel',
      'format-bold',
      'format-italic',
      'format-bulletList',
      'format-quote',
    ])
    expect(names.at(-1)).toBe('editor-save')
  })

  it('treats "#" as text where there is nothing to tag', async () => {
    wrapper.unmount()
    onPhone = true
    await mountEditor(false)
    await type('#Anna x')
    expect(editor.getText()).toBe('#Anna x')
  })
})
