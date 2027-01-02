/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import EntryEditor from '../EntryEditor.vue'
import { createPinia, setActivePinia } from 'pinia'
import { useConfigStore } from '@/stores/config'
import { nextTick } from 'vue'

const mountEditor = (modelValue = '', entryId = '1', typewriter = false) => {
  const pinia = createPinia()
  setActivePinia(pinia)
  const config = useConfigStore()
  config.typewriterMode = typewriter
  return mount(EntryEditor, {
    props: { modelValue, entryId },
    global: {
      plugins: [pinia],
      stubs: {
        Teleport: true,
        CheckBadgeIcon: true,
        CheckIcon: true,
        XMarkIcon: true,
      },
    },
  })
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: true,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})

describe('EntryEditor', () => {
  it('emits sanitized html and json on save', async () => {
    const wrapper = mountEditor('Initial')
    const vm = wrapper.vm as any
    await nextTick()
    vm.editor.commands.setContent('Hello <script>alert(1)</script> world')
    vm.saveValue()

    const html = (wrapper.emitted()['update:modelValue'] as string[][])[0][0]
    expect(html).toContain('Hello')
    expect(html).not.toContain('<script>')
    const json = (wrapper.emitted()['update:jsonValue'] as any[][])[0][0]
    expect(json).toBeTruthy()
    expect(wrapper.emitted().done).toBeTruthy()
    expect(vm.wordCount).toBe(2)
  })

  it('reports unsaved content as a draft only after a change', async () => {
    const wrapper = mountEditor('<p>saved</p>')
    await nextTick()
    const vm = wrapper.vm as any
    expect(vm.getDraft()).toMatchObject({ dirty: false })
    vm.editor.commands.setContent('<p>saved and more <script>x</script></p>')
    const draft = vm.getDraft()
    expect(draft.dirty).toBe(true)
    expect(draft.html).toContain('saved and more')
    expect(draft.html).not.toContain('<script')
    expect(draft.json.type).toBe('doc')
    expect(wrapper.emitted()['update:modelValue']).toBeUndefined()
  })

  it('sanitizes html content before loading it into the editor', async () => {
    const wrapper = mountEditor('<p>synced</p><img src="x" onerror="alert(1)">')
    await nextTick()
    const html = (wrapper.vm as any).editor.getHTML()
    expect(html).toContain('synced')
    expect(html).not.toContain('onerror')
  })

  it('adds bottom padding in typewriter mode', async () => {
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 900,
    })
    const wrapper = mountEditor('', '1', true)
    await nextTick()
    const editor = wrapper.find('.editor-container')
    expect((editor.element as HTMLElement).style.paddingBottom).toBe('300px')
  })

  it('does not jump to top when adding empty line in typewriter mode', () => {
    const wrapper = mountEditor('', '1', true)
    const vm = wrapper.vm as any
    Object.defineProperty(document, 'scrollingElement', {
      configurable: true,
      value: { scrollTop: 0 },
    })
    const scroller = document.scrollingElement as any
    scroller.scrollTop = 500

    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({
        cloneRange: () => ({
          collapse: vi.fn(),
          getBoundingClientRect: () => ({ top: 0, bottom: 0, height: 0, width: 0 }),
        }),
      }),
    })) as any

    vm.keepCursorInView()
    expect(scroller.scrollTop).toBe(500)
  })

  it('saves on Ctrl+Enter without inserting a line break', async () => {
    const wrapper = mountEditor('<p>Hello</p>')
    const vm = wrapper.vm as any
    await nextTick()
    vm.editor.commands.focus('end')

    const event = new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true })
    vm.editor.view.dom.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
    expect(wrapper.emitted().done).toHaveLength(1)
    const html = (wrapper.emitted()['update:modelValue'] as string[][])[0][0]
    expect(html).toBe('<p>Hello</p>')
    expect(vm.editor.getHTML()).not.toContain('<br>')
  })

  it('still inserts a line break on Shift+Enter', async () => {
    const wrapper = mountEditor('<p>Hello</p>')
    const vm = wrapper.vm as any
    await nextTick()
    vm.editor.commands.focus('end')

    vm.editor.view.dom.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }),
    )

    expect(wrapper.emitted().done).toBeUndefined()
    expect(vm.editor.getHTML()).toContain('<br>')
  })

  it('goes on writing at the end after a press below the text', async () => {
    const wrapper = mountEditor('<p>Hello</p>')
    const vm = wrapper.vm as any
    await nextTick()
    vm.editor.commands.setTextSelection(1)

    await wrapper.find('.editor-container').trigger('mousedown', { button: 0 })
    expect(vm.editor.state.selection.from).toBe(6)

    // Inside the text the browser places the caret
    vm.editor.commands.setTextSelection(1)
    vm.writeBelow({ button: 0, target: wrapper.find('.tiptap p').element, preventDefault: vi.fn() })
    expect(vm.editor.state.selection.from).toBe(1)
  })

  it('leaves an empty text upwards, to the title', async () => {
    setActivePinia(createPinia())
    const press = (vm: any) =>
      vm.editor.view.someProp('handleKeyDown', (handle: any) =>
        handle(vm.editor.view, new KeyboardEvent('keydown', { key: 'Backspace' })),
      )
    const withTitle = mount(EntryEditor, {
      props: { modelValue: '', entryId: '2', leaveUp: true },
      global: { stubs: { Teleport: true } },
    })
    await nextTick()
    press(withTitle.vm)
    expect(withTitle.emitted().up).toHaveLength(1)
    ;(withTitle.vm as any).editor.commands.setContent('<p>Text</p>')
    press(withTitle.vm)
    expect(withTitle.emitted().up).toHaveLength(1)
  })
})
