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
  const box = wrapper.find<HTMLInputElement>('input')
  return { wrapper, box }
}

describe('WritingReminderSettings', () => {
  beforeEach(() => vi.clearAllMocks())

  it('is off at first, turns on for the chosen time and off again', async () => {
    const { wrapper, box } = await mountSettings()
    expect(box.element.checked).toBe(false)
    await wrapper.find('select').setValue('1')
    await box.setValue(true)
    await flushPromises()
    expect(reminder.turnOnReminder).toHaveBeenCalledWith(1, expect.anything())
    await wrapper.find('select').setValue('4')
    expect(reminder.updateReminder).toHaveBeenLastCalledWith({ weeks: 4 })
    await box.setValue(false)
    await flushPromises()
    expect(reminder.turnOffReminder).toHaveBeenCalled()
  })

  it('says why it stays off', async () => {
    vi.mocked(reminder.turnOnReminder).mockResolvedValueOnce('not-installed')
    const { wrapper, box } = await mountSettings()
    await box.setValue(true)
    await flushPromises()
    expect(box.element.checked).toBe(false)
    expect(wrapper.find('[data-test="reminder-problem"]').text()).toContain('Install the app')
  })

  it('cannot be turned on in a browser without it', async () => {
    vi.mocked(isReminderSupported).mockReturnValueOnce(false)
    const { wrapper, box } = await mountSettings()
    expect(box.element.disabled).toBe(true)
    expect(wrapper.find('[data-test="reminder-problem"]').text()).toContain('Chrome or Edge')
  })
})
