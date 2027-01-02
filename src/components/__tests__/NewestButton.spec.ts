import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import NewestButton from '../NewestButton.vue'

const y = ref(0)
const showNewest = vi.hoisted(() => vi.fn())
vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useWindowScroll: () => ({ y }),
  useWindowSize: () => ({ height: ref(800) }),
}))
vi.mock('@/composables/useShowNewest', () => ({ useShowNewest: () => showNewest }))

describe('NewestButton.vue', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('appears away from the newest entry and leads back to it', async () => {
    const wrapper = shallowMount(NewestButton)
    const button = () => wrapper.find('[data-test="newest-entry"]')
    expect(button().exists()).toBe(false)
    y.value = 900
    await nextTick()
    await button().trigger('click')
    expect(showNewest).toHaveBeenCalledOnce()
  })
})
