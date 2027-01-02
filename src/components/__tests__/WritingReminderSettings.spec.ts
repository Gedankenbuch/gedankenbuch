import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import WritingReminderSettings from '../WritingReminderSettings.vue'
import { isReminderSupported } from '@/utils/reminder'
import * as reminder from '@/utils/writingReminder'

vi.mock('@/utils/reminder', () => ({ isReminderSupported: vi.fn(() => true) }))
vi.mock('@/utils/writingReminder', () => ({
  REMINDER_WEEKS: [1, 2, 4],
  getReminderWeeks: vi.fn(async () => null),
  turnOnReminder: vi.fn(async () => 'on'),
  turnOffReminder: vi.fn(async () => {}),
  updateReminder: vi.fn(async () => {}),
}))

async function mountSettings() {
  const wrapper = mount(WritingReminderSettings)
  await flushPromises()
  const select = wrapper.find<HTMLSelectElement>('select')
  const choose = async (weeks: number) => {
    await select.setValue(String(weeks))
    await flushPromises()
  }
  return { wrapper, select, choose }
}

describe('WritingReminderSettings', () => {
  beforeEach(() => vi.clearAllMocks())

  it('is off at first, turns on for the chosen time and off again', async () => {
    const { select, choose } = await mountSettings()
    expect(select.element.value).toBe('0')
    await choose(1)
    expect(reminder.turnOnReminder).toHaveBeenCalledWith(1, expect.anything())
    await choose(4)
    expect(reminder.updateReminder).toHaveBeenLastCalledWith({ weeks: 4 })
    expect(reminder.turnOnReminder).toHaveBeenCalledTimes(1)
    await choose(0)
    expect(reminder.turnOffReminder).toHaveBeenCalled()
    expect(select.element.value).toBe('0')
  })

  it('shows the saved time', async () => {
    vi.stubGlobal('Notification', { permission: 'granted' })
    vi.mocked(reminder.getReminderWeeks).mockResolvedValueOnce(4)
    const { select } = await mountSettings()
    expect(select.element.value).toBe('4')
    vi.unstubAllGlobals()
  })

  it('says why it stays off', async () => {
    vi.mocked(reminder.turnOnReminder).mockResolvedValueOnce('not-installed')
    const { wrapper, select, choose } = await mountSettings()
    await choose(2)
    expect(select.element.value).toBe('0')
    expect(wrapper.find('[data-test="reminder-problem"]').text()).toContain('Install the app')
  })

  it('cannot be turned on in a browser without it', async () => {
    vi.mocked(isReminderSupported).mockReturnValueOnce(false)
    const { wrapper, select } = await mountSettings()
    expect(select.element.disabled).toBe(true)
    expect(wrapper.find('[data-test="reminder-problem"]').text()).toContain('Chrome or Edge')
  })
})
