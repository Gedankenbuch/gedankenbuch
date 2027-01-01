import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import i18n from '@/i18n'
import TagFilter from '../TagFilter.vue'

vi.mock('@/services/db', () => ({ default: { onSyncChange: vi.fn() } }))

function mountFilter() {
  const wrapper = mount(TagFilter, {
    props: {
      without: 'Norway',
      modelValue: [] as string[],
      'onUpdate:modelValue': (v: string[]) => wrapper.setProps({ modelValue: v }),
    },
    global: {
      plugins: [
        i18n,
        createTestingPinia({
          createSpy: vi.fn,
          initialState: { entries: { allTags: ['Hiking', 'Norway', 'Anna'] } },
        }),
      ],
    },
  })
  return wrapper
}

describe('TagFilter', () => {
  it('offers the other tags, and those chosen no more', async () => {
    const wrapper = mountFilter()
    const options = () => wrapper.findAll('[data-test=filter-tag-option]').map((o) => o.text())
    expect(options()).toEqual([])
    const input = wrapper.get('[data-test=filter-tag-input]')
    await input.trigger('focus')
    expect(options()).toEqual(['#Hiking', '#Anna'])
    await input.setValue('an')
    await input.trigger('keydown', { key: 'Enter' })
    expect(wrapper.props('modelValue')).toEqual(['Anna'])
    expect(options()).toEqual(['#Hiking'])

    await wrapper.get('[data-test=filter-tag] button').trigger('click')
    expect(wrapper.props('modelValue')).toEqual([])
  })

  it('clears the text with the first Escape and leaves the next one to the dialog', async () => {
    const wrapper = mountFilter()
    const outer = vi.fn()
    wrapper.element.parentElement!.addEventListener('keydown', outer)
    const input = wrapper.get('[data-test=filter-tag-input]')
    await input.setValue('hik')
    await input.trigger('keydown', { key: 'Escape' })
    expect((input.element as HTMLInputElement).value).toBe('')
    expect(outer).not.toHaveBeenCalled()
    await input.trigger('keydown', { key: 'Escape' })
    expect(outer).toHaveBeenCalledTimes(1)
  })
})
