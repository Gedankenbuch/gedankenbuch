import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { focusMode } from '@/composables/useFocusMode'
import type { Entry } from '@/types'

vi.mock('../Entry.vue', () => ({ default: { template: '<textarea data-test="editor" />' } }))

import EntrySidePanel from '../EntrySidePanel.vue'

const entry = { _id: 'entries/1', timestamp: 0, title: '', content: '' } as unknown as Entry
const find = <T extends HTMLElement>(name: string) =>
  document.querySelector<T>(`[data-test="${name}"]`)!

describe('EntrySidePanel', () => {
  afterEach(() => {
    focusMode.value = false
  })

  it('shows the entry alone in the middle of the screen in focus mode', async () => {
    const wrapper = mount(EntrySidePanel, { props: { entry } })
    expect(find('side-panel').classList).toContain('md:w-[600px]')
    expect(find('side-panel-column').classList).not.toContain('md:mx-auto')

    focusMode.value = true
    await nextTick()
    expect(find('side-panel').classList).not.toContain('md:w-[600px]')
    expect(find('side-panel-column').classList).toContain('md:mx-auto')

    focusMode.value = false
    await nextTick()
    expect(find('side-panel').classList).toContain('md:w-[600px]')
    wrapper.unmount()
  })

  it('keeps text that is being written when focus mode starts and ends', async () => {
    const wrapper = mount(EntrySidePanel, { props: { entry } })
    const editor = find<HTMLTextAreaElement>('editor')
    editor.value = 'Not saved yet'

    for (const on of [true, false]) {
      focusMode.value = on
      await nextTick()
      expect(find('editor')).toBe(editor)
      expect(editor.value).toBe('Not saved yet')
    }
    wrapper.unmount()
  })
})
