import { beforeAll, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import router from '@/router'
import { noticeConfirmed } from '@/composables/useFirstUseNotice'

describe('addresses of the settings', () => {
  beforeAll(() => setActivePinia(createPinia()))

  it.each([
    ['/settings', '/settings'],
    ['/settings/writing', '/settings/writing'],
    ['/settings?tab=sync', '/settings/sync'],
    ['/settings?tab=security', '/settings/lock'],
    ['/settings?tab=data', '/settings/export'],
    ['/settings?tab=system', '/settings/about'],
    ['/settings?tab=general', '/settings'],
    ['/settings/nothing', '/settings'],
    ['/stats', '/settings/statistics'],
  ])('%s leads to %s', async (link, address) => {
    noticeConfirmed.value = true
    await router.push('/docs/en')
    await router.push(link)
    expect(router.currentRoute.value.fullPath).toBe(address)
  })
})
