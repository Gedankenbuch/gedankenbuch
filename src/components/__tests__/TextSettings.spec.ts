import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useConfigStore } from '@/stores/config'
import TextSettings from '../TextSettings.vue'

vi.mock('@/services/db', () => ({ default: { onSyncChange: vi.fn() } }))

describe('TextSettings', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('shows and saves font, text size and line width', async () => {
    const config = useConfigStore()
    const font = vi.spyOn(config, 'saveFont').mockResolvedValue()
    const layout = vi.spyOn(config, 'saveTextLayout').mockResolvedValue()
    const wrapper = mount(TextSettings)
    const button = (id: string) => wrapper.get(`[data-test="text-${id}"]`)

    expect(button('size-medium').attributes('aria-pressed')).toBe('true')
    expect(button('width-medium').attributes('aria-pressed')).toBe('true')

    await button('font-ibm-plex-mono').trigger('click')
    await button('size-large').trigger('click')
    await button('width-wide').trigger('click')
    expect(font).toHaveBeenCalledWith('ibm-plex-mono')
    expect(layout.mock.calls).toEqual([[{ textSize: 'large' }], [{ lineWidth: 'wide' }]])
  })
})
