import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import i18n from '@/i18n'
import PartialDateInput from '../PartialDateInput.vue'

describe('PartialDateInput', () => {
  it('shows a date that is filled in from outside, and keeps what is typed', async () => {
    const wrapper = mount(PartialDateInput, {
      props: {
        label: 'From',
        modelValue: '' as string | null,
        'onUpdate:modelValue': (v: string | null) => wrapper.setProps({ modelValue: v }),
      },
      global: { plugins: [i18n] },
    })
    const value = (part: string) =>
      (wrapper.get(`[data-test=date-${part}]`).element as HTMLInputElement).value
    await wrapper.setProps({ modelValue: '2025-06-03' })
    expect([value('day'), value('month'), value('year')]).toEqual(['3', '6', '2025'])

    // Not a date yet: the parts stay
    await wrapper.get('[data-test=date-year]').setValue('20x')
    expect(wrapper.props('modelValue')).toBeNull()
    expect([value('day'), value('year')]).toEqual(['3', '20x'])
  })
})
