import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { shallowMount, mount } from '@vue/test-utils'
import DailyPrompt from '../DailyPrompt.vue'
import Timeline from '../Timeline.vue'
import { focusMode } from '@/composables/useFocusMode'
import { livedDay } from '@/utils/writingTime'
import en from '@/i18n/locales/en.json'

vi.mock('vue-router', () => ({
  useRoute: () => ({ hash: '' }),
  useRouter: () => ({ push: vi.fn(), currentRoute: { value: { name: 'timeline' } } }),
}))

const day = 24 * 60 * 60 * 1000
vi.mock('../../stores/entries', () => ({
  useEntriesStore: () => ({
    entries: [{ _id: '1', timestamp: Date.now() - 3 * day, title: '', content: '' }],
    entriesByDate: {},
    entriesByMonth: {},
    filterTags: [],
    hasNewer: false,
  }),
}))

const config = reactive({
  timelineViewMode: 'list',
  dailyPromptDismissedOn: '',
  dismissDailyPrompt(today: string) {
    config.dailyPromptDismissedOn = today
  },
})
vi.mock('../../stores/config', () => ({ useConfigStore: () => config }))
vi.mock('../../stores/lock', () => ({ useLockStore: () => ({ showOnThisDay: false }) }))

describe('DailyPrompt', () => {
  it.each(['list', 'cards'] as const)('is dismissed without creating an entry (%s)', async (viewMode) => {
    const wrapper = mount(DailyPrompt, { props: { viewMode } })
    await wrapper.find('[data-test="daily-prompt-dismiss"]').trigger('click')
    expect(wrapper.emitted('dismiss')).toHaveLength(1)
    expect(wrapper.emitted('create')).toBeUndefined()
  })
})

describe('the question', () => {
  it('follows what it is about', async () => {
    const wrapper = mount(DailyPrompt, { props: { viewMode: 'list', about: 'yesterday' } })
    const texts = (about: 'yesterday' | 'now') => en.dailyPrompt.prompts[about].map((p) => p.text)
    expect(texts('yesterday')).toContain(wrapper.find('h3').text())
    await wrapper.setProps({ about: 'now' })
    expect(texts('now')).toContain(wrapper.find('h3').text())
  })
})

describe('writing prompt in the timeline', () => {
  const mountTimeline = () => shallowMount(Timeline)

  beforeEach(() => {
    config.dailyPromptDismissedOn = ''
  })
  afterEach(() => {
    focusMode.value = false
  })

  it('stays away for the rest of the day once dismissed', async () => {
    const wrapper = mountTimeline()
    await wrapper.findComponent(DailyPrompt).vm.$emit('dismiss')
    await wrapper.vm.$nextTick()
    expect(config.dailyPromptDismissedOn).toBe(livedDay(new Date()))
    expect(wrapper.findComponent(DailyPrompt).exists()).toBe(false)
  })

  it('is back the next day', () => {
    config.dailyPromptDismissedOn = livedDay(new Date(Date.now() - day))
    expect(mountTimeline().findComponent(DailyPrompt).exists()).toBe(true)
  })

  it('is hidden in focus mode', async () => {
    const wrapper = mountTimeline()
    focusMode.value = true
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent(DailyPrompt).exists()).toBe(false)
  })
})
