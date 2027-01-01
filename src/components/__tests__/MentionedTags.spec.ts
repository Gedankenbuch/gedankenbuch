import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { usePagesStore } from '@/stores/pages'
import MentionedTags from '../MentionedTags.vue'

describe('MentionedTags', () => {
  it('offers new mentions, but none that were there before or are excluded', async () => {
    const wrapper = mount(MentionedTags, {
      props: { text: 'Anna, Ben and Rom', before: 'Rom', except: ['Ben'] },
      global: {
        plugins: [
          createTestingPinia({
            createSpy: vi.fn,
            initialState: { entries: { allTags: ['Rom', 'Ben', 'Anna', 'Arbeit'] } },
          }),
        ],
      },
    })
    const chips = wrapper.findAll('[data-test="suggested-tag"]')
    expect(chips.map((c) => c.text())).toEqual(['Anna'])
    await chips[0].trigger('click')
    expect(wrapper.emitted('add')).toEqual([['Anna']])
  })

  it('offers a journey only around the time it was', async () => {
    const pages = [{ _id: 'pages/1', kind: 'journey', title: 'Rom', content: '', tag: 'Rom 2022-09' }]
    const mountAt = async (time: number) => {
      const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { pages: { pages } } })
      const start = new Date(2022, 8, 14, 12).getTime()
      const refs = [{ id: 'a', timestamp: start }]
      const store = usePagesStore()
      vi.mocked(store.tagsWithin).mockReturnValue(['Rom 2022-09'])
      vi.mocked(store.entriesByTag).mockResolvedValue(new Map([['Rom 2022-09', refs]]))
      vi.mocked(store.entriesOn).mockReturnValue(refs)
      const wrapper = mount(MentionedTags, {
        props: { text: 'In Rom', before: '', except: [], time },
        global: { plugins: [pinia] },
      })
      await flushPromises()
      return wrapper.text()
    }
    expect(await mountAt(new Date(2022, 8, 16).getTime())).toBe('Rom 2022-09')
    expect(await mountAt(new Date(2024, 8, 16).getTime())).toBe('')
  })
})
