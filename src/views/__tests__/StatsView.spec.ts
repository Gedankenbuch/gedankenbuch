import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, shallowMount, flushPromises } from '@vue/test-utils'
import { Bar } from 'vue-chartjs'
import StatsView from '../StatsView.vue'

const fetchStatsMock = vi.fn()
const getEntriesPerMonthMock = vi.fn()
const getWordsPerMonthMock = vi.fn()
const pushMock = vi.fn()

// Mock stats store
vi.mock('@/stores/stats', () => ({
  useStatsStore: () => ({
    years: [2021],
    entriesPerYear: { 2021: 10 },
    wordsPerYear: { 2021: 1000 },
    totalEntries: 10,
    totalWords: 1000,
    avgWords: 100,
    loading: false,
    fetchStats: fetchStatsMock,
    getEntriesPerMonth: getEntriesPerMonthMock,
    getWordsPerMonth: getWordsPerMonthMock,
  })
}))

vi.mock('@/components/TagUsage.vue', () => ({ default: { template: '<div></div>' } }))

vi.mock('vue-chartjs', () => ({
  Bar: { props: ['data', 'options'], template: '<div></div>' }
}))

vi.mock('chart.js', () => ({
  Chart: { 
    register: vi.fn(),
    defaults: { font: {}, color: '' }
  },
  BarElement: {},
  CategoryScale: {},
  LinearScale: {},
  Tooltip: {}
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock })
}))

describe('StatsView.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchStatsMock.mockResolvedValue(undefined)
    getEntriesPerMonthMock.mockReturnValue({ 1: 2 })
    getWordsPerMonthMock.mockReturnValue({ 1: 200 })
  })

  it('loads stats on mount', async () => {
    shallowMount(StatsView)
    await flushPromises()
    expect(fetchStatsMock).toHaveBeenCalled()
  })

  it('counts the whole diary', async () => {
    const wrapper = shallowMount(StatsView)
    await flushPromises()
    expect(wrapper.get('[data-test="stats-total-entries"]').text()).toBe('10')
  })

  it('requests month data for default year', async () => {
    const wrapper = shallowMount(StatsView)
    await flushPromises()
    
    expect(getEntriesPerMonthMock).toHaveBeenCalledWith(2021)
    await wrapper.findAll('button')[1].trigger('click') // Words
    expect(getWordsPerMonthMock).toHaveBeenCalledWith(2021)
  })

  it('opens a tapped month in the life view', async () => {
    const wrapper = mount(StatsView)
    await flushPromises()
    const [, months] = wrapper.findAllComponents(Bar)
    const { onClick } = months.props('options') as { onClick: (e: object, bars: object[]) => void }
    onClick({}, [{ index: 4 }])
    expect(pushMock).toHaveBeenCalledWith({ name: 'life', query: { year: 2021, month: 5 } })
  })
})
