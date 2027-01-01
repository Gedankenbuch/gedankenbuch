import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createApp } from 'vue'
import { createRouter, createWebHistory, type Router } from 'vue-router'
import { overlayStack } from '@/utils/overlayStack'
import { scrollBehavior } from '../scrollBehavior'

const settle = () => new Promise((r) => setTimeout(r, 50))

describe('scrollBehavior', () => {
  let router: Router
  let unmount: () => void
  const scrollTo = vi.fn()

  beforeEach(async () => {
    vi.stubGlobal('scrollTo', scrollTo)
    const page = { template: '<div />' }
    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: page },
        { path: '/settings', component: page },
      ],
      scrollBehavior,
    })
    const app = createApp({ render: () => null })
    app.use(router)
    app.mount(document.createElement('div'))
    unmount = () => app.unmount()
    await router.push('/')
    await settle()
    scrollTo.mockClear()
  })

  afterEach(() => {
    unmount()
    router.options.history.destroy()
    vi.unstubAllGlobals()
  })

  it('leaves the scroll position alone when an overlay closes', async () => {
    const popped = vi.fn()
    window.addEventListener('popstate', popped)
    overlayStack.register('panel', vi.fn())
    overlayStack.unregister('panel')
    await settle()
    window.removeEventListener('popstate', popped)

    expect(popped).toHaveBeenCalledOnce()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('scrolls to the top on a new page and on a link to the current page', async () => {
    await router.push('/settings')
    await settle()
    expect(scrollTo).toHaveBeenCalledOnce()

    await router.push('/settings')
    await settle()
    expect(scrollTo).toHaveBeenCalledTimes(2)
  })

  it('leaves scrolling to an entry to the timeline', async () => {
    await router.push('/settings#E-1')
    await settle()
    expect(scrollTo).not.toHaveBeenCalled()
  })
})
