import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { trackHead } from './router/head'
import { useConfigStore } from './stores/config'
import { useLockStore } from './stores/lock'
import i18n from './i18n'
import './pwa'
import './composables/useInstall' // the browser offers installing only once, early
import { nextTick, watch } from 'vue'

const app = createApp(App)

const pinia = createPinia()
app.use(pinia)
app.use(router)
app.use(i18n)

const configStore = useConfigStore()
configStore.load().then(() => {
  i18n.global.locale.value = configStore.language as 'en' | 'de'
})

watch(() => configStore.language, (newLang) => {
  i18n.global.locale.value = newLang as 'en' | 'de'
})

trackHead(router)

const root = document.getElementById('app')!
if (root.childElementCount) void replaceRenderedPage(root)
else app.mount(root)

/**
 * The build has put the documentation into its HTML, for
 * search engines and so that they show at once. It stays until the app can show the same page.
 */
async function replaceRenderedPage(rendered: HTMLElement): Promise<void> {
  const fresh = document.createElement('div')
  // Laid out already, but not visible
  fresh.style.cssText = 'position: absolute; inset: 0 0 auto; visibility: hidden'
  rendered.after(fresh)
  app.mount(fresh)
  await router.isReady()
  const lock = useLockStore()
  if (!lock.initialized) {
    await new Promise<void>((done) => {
      const stop = watch(
        () => lock.initialized,
        () => {
          stop()
          done()
        },
      )
    })
  }
  await nextTick()
  rendered.remove()
  fresh.removeAttribute('style')
  fresh.id = 'app'
}
