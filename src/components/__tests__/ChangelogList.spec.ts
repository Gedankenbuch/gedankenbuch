import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ChangelogList from '../ChangelogList.vue'
import { changelog } from '@/utils/changelog'

describe('ChangelogList', () => {
  it('shows the latest day, and the rest on request', async () => {
    const wrapper = mount(ChangelogList)
    expect(wrapper.findAll('[data-test="changelog-date"]')).toHaveLength(1)
    expect(wrapper.text()).toContain(changelog[0].changes[0].en)

    await wrapper.get('[data-test="changelog-older"]').trigger('click')
    expect(wrapper.findAll('[data-test="changelog-date"]')).toHaveLength(changelog.length)
    expect(wrapper.find('[data-test="changelog-older"]').exists()).toBe(false)
  })
})
