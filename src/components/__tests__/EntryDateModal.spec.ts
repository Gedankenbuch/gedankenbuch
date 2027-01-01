import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useConfigStore } from '@/stores/config'
import type { TimeFormat } from '@/utils/timeFormat'
import EntryDateModal from '../EntryDateModal.vue'

describe('EntryDateModal', () => {
  // 1 March 2026, 00:20:42
  const timestamp = new Date(2026, 2, 1, 0, 20, 42).getTime()
  let wrapper: VueWrapper

  beforeEach(() => {
    setActivePinia(createPinia())
  })
  afterEach(() => wrapper.unmount())

  function open(format: TimeFormat = '24h', props: Record<string, unknown> = {}) {
    useConfigStore().timeFormat = format
    wrapper = mount(EntryDateModal, {
      props: { timestamp, ...props },
      attachTo: document.body,
      global: { stubs: { teleport: true } },
    })
  }
  const field = (name: string) => wrapper.get<HTMLInputElement>(`[data-test="${name}"]`)
  const save = () => wrapper.get('form').trigger('submit')
  const saved = () => wrapper.emitted<[number]>('save')?.[0][0]

  it('takes the time away, leaving the day at noon', async () => {
    open()
    await field('toggle-time').trigger('click')
    expect(wrapper.find('[data-test="time-hour"]').exists()).toBe(false)
    await save()
    expect(wrapper.emitted('save')).toEqual([[new Date(2026, 2, 1, 12, 0, 42).getTime(), true]])
  })

  it('keeps a day without a time that way, until a time is added', async () => {
    open('24h', { timestamp: new Date(2026, 2, 1, 12).getTime(), timeUnknown: true })
    await field('next-day').trigger('click')
    await save()
    expect(wrapper.emitted('save')![0]).toEqual([new Date(2026, 2, 2, 12).getTime(), true])
    await field('toggle-time').trigger('click')
    await field('time-hour').setValue('9:05')
    await save()
    expect(wrapper.emitted('save')![1]).toEqual([new Date(2026, 2, 2, 9, 5).getTime(), false])
  })

  it('tells when the entry was written and changed, but not finished', async () => {
    const created = new Date(2026, 2, 4, 18, 30).getTime()
    open('24h', { created, modified: created + 5 * 60_000 })
    expect(field('entry-history').findAll('span')).toHaveLength(1)
    await wrapper.setProps({ modified: created + 86_400_000 })
    expect(field('entry-history').findAll('span')).toHaveLength(2)
  })

  it('tells which app the entry was imported from', () => {
    open('24h', { importedFrom: 'Journey' })
    expect(field('entry-history').text()).toContain('Imported from')
  })

  it('takes a time typed digit by digit', async () => {
    open()
    expect(field('time-hour').element.value).toBe('00')
    await field('time-hour').setValue('14')
    await nextTick()
    expect(document.activeElement).toBe(field('time-minute').element)
    await field('time-minute').setValue('30')
    await save()
    // The seconds stay
    expect(saved()).toBe(new Date(2026, 2, 1, 14, 30, 42).getTime())
  })

  it.each([
    ['1430', 14, 30],
    ['9:05', 9, 5],
    ['905', 9, 5],
  ])('takes a whole time at once: %s', async (text, hours, minutes) => {
    open()
    await field('time-hour').setValue(text)
    await save()
    expect(saved()).toBe(new Date(2026, 2, 1, hours, minutes, 42).getTime())
  })

  it('moves an entry to the day before', async () => {
    open()
    await field('previous-day').trigger('click')
    expect(field('chosen-day').text()).toBe('Saturday, February 28, 2026')
    // The calendar goes along
    expect(wrapper.get('[data-day="2026-02-28"]').attributes('aria-pressed')).toBe('true')
    await save()
    expect(saved()).toBe(new Date(2026, 1, 28, 0, 20, 42).getTime())
  })

  it('goes to a day in another year', async () => {
    open()
    await field('pick-year').setValue('1968')
    await wrapper.get('[data-day="1968-03-05"]').trigger('click')
    await save()
    expect(saved()).toBe(new Date(1968, 2, 5, 0, 20, 42).getTime())
  })

  it('does not save what is no time', async () => {
    open()
    await field('time-hour').setValue('25')
    expect(field('save-date').attributes('disabled')).toBeDefined()
    await save()
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  it('just closes when nothing changed', async () => {
    open()
    await save()
    expect(wrapper.emitted('save')).toBeUndefined()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('offers AM and PM with 12-hour time', async () => {
    open('12h')
    expect(field('time-hour').element.value).toBe('12')
    expect(field('time-half').text()).toBe('AM')
    await field('time-hour').setValue('3')
    await field('time-half').trigger('click')
    expect(field('time-half').text()).toBe('PM')
    await save()
    expect(saved()).toBe(new Date(2026, 2, 1, 15, 20, 42).getTime())
  })

  describe('on a touch screen', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', (media: string) => ({
        media,
        matches: media.includes('coarse'),
        addEventListener: () => {},
        removeEventListener: () => {},
      }))
    })
    afterEach(() => vi.unstubAllGlobals())
    const tap = (label: string) =>
      wrapper
        .get('[data-test="time-grid"]')
        .findAll('button')
        .find((b) => b.text() === label)!
        .trigger('click')

    it('picks hour and minutes by tapping, without a text field', async () => {
      open()
      expect(wrapper.find('input').exists()).toBe(false)
      await field('tap-hour').trigger('click')
      await tap('14')
      await tap('35')
      expect(wrapper.find('[data-test="time-grid"]').exists()).toBe(false)
      await save()
      expect(saved()).toBe(new Date(2026, 2, 1, 14, 35, 42).getTime())
    })

    it('reaches every minute', async () => {
      open()
      await field('tap-minute').trigger('click')
      await field('minute-earlier').trigger('click')
      await save()
      expect(saved()).toBe(new Date(2026, 2, 1, 0, 19, 42).getTime())
    })

    it('offers the hours of the chosen half with AM and PM', async () => {
      open('12h')
      await field('time-half').trigger('click')
      await field('tap-hour').trigger('click')
      await tap('3')
      await save()
      expect(saved()).toBe(new Date(2026, 2, 1, 15, 20, 42).getTime())
    })
  })
})
