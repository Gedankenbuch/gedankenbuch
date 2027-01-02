import {
  START_LOCATION,
  createRouter,
  createWebHistory,
  type RouteLocationNormalized,
} from 'vue-router'
import TimeLineView from '@/views/TimeLineView.vue'
import SettingsView from '@/views/SettingsView.vue'
import GalleryView from '@/views/GalleryView.vue'
import { noticeConfirmed } from '@/composables/useFirstUseNotice'
import { installed } from '@/composables/useInstall'
import { DOCS_ROUTE, docPath, isDocPage } from '@/data/docs'
import { settingsRedirect } from '@/data/settingsPages'
import { imprintUrl, productUrl } from '@/data/site'
import { useEntriesStore } from '@/stores/entries'
import { usePagesStore } from '@/stores/pages'
import { lifeRoute } from '@/utils/pageRoute'
import { trackNavigation } from '@/utils/overlayStack'
import { editSession } from '@/utils/editSession'
import { leaveFor } from './productSite'
import { scrollBehavior } from './scrollBehavior'
import { useLockStore } from '@/stores/lock'
import db from '@/services/db'
import i18n from '@/i18n'

/** Pages that moved to the site of the product page, in the language chosen in the app or the one of the address */
const moved = (url: (language: string) => string) => async (to: RouteLocationNormalized) =>
  leaveFor(url(await db.getLanguage(['/de', '/impressum'].includes(to.path)))) ? false : '/'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'timeline',
      component: TimeLineView,
    },
    // The server leads there too (public/_redirects), but the installed app
    // answers these addresses itself
    {
      path: '/product',
      alias: '/de',
      component: { render: () => null },
      beforeEnter: moved(productUrl),
    },
    {
      path: '/imprint',
      alias: '/impressum',
      component: { render: () => null },
      beforeEnter: moved(imprintUrl),
    },
    {
      path: '/privacy',
      name: 'privacy',
      component: () => import('@/views/PrivacyView.vue'),
      meta: { standalone: true, showWhenLocked: true },
    },
    {
      path: '/disclaimer',
      name: 'disclaimer',
      component: () => import('@/views/DisclaimerView.vue'),
      meta: { standalone: true, showWhenLocked: true },
    },
    {
      path: DOCS_ROUTE,
      name: 'docs',
      component: () => import('@/views/DocsView.vue'),
      meta: { standalone: true, showWhenLocked: true },
    },
    {
      path: '/settings/:page?',
      name: 'settings',
      component: SettingsView,
      beforeEnter: (to) => settingsRedirect(to),
    },
    {
      path: '/gallery',
      name: 'gallery',
      component: GalleryView,
    },
    {
      path: '/stats',
      name: 'stats',
      redirect: '/settings/statistics',
    },
    {
      path: '/collections',
      name: 'collections',
      component: () => import('@/views/CollectionsView.vue'),
    },
    {
      path: '/collections/:id',
      name: 'page',
      component: () => import('@/views/PageView.vue'),
    },
    {
      path: '/map',
      name: 'map',
      component: () => import('@/views/MapView.vue'),
    },
    {
      path: '/life',
      name: 'life',
      component: () => import('@/views/LifeView.vue'),
      // The life view is on the own page of the diary's keeper, once there is one
      beforeEnter: async (to, from) => {
        const pages = usePagesStore()
        try {
          // On a cold start the diary may still be locked: LifeView goes on then
          if (from !== START_LOCATION) await pages.ensureLoaded()
        } catch (e) {
          console.error('Failed to load pages', e)
        }
        if (pages.me) return lifeRoute(pages.me._id, to.query)
      },
    },
    {
      path: '/credits',
      redirect: '/docs/credits',
    },
  ],
  scrollBehavior,
})

trackNavigation(router)

// The documentation has an address per language. The
// language chosen in the app wins over the one in the address.
router.beforeEach(async (to, from) => {
  if (to.name !== 'docs') return
  const { language } = to.params
  const page = to.params.page || undefined
  const locale =
    from === START_LOCATION
      ? await db.getLanguage(language === 'de')
      : i18n.global.locale.value
  if (page !== undefined && !isDocPage(page)) return { path: docPath(locale), replace: true }
  if ((locale === 'de') === (language === 'de')) return
  const { translatedDoc } = await import('@/data/docTexts')
  return { ...translatedDoc(locale, page, to.hash), replace: true }
})

// Leaving the page would drop an entry that is being edited: ask first when
// it has unsaved changes. Jumps within the timeline (hash changes) don't count.
router.beforeEach(async (to, from) => {
  if (to.path === from.path || useLockStore().locked) return
  if (!(await editSession.leave())) return false
})

router.beforeEach(async (to, from) => {
  // Going back within the timeline, as closing a window does, stays there
  if (to.path !== '/' || (from.path === '/' && from !== START_LOCATION)) return

  // If we have entries in memory, good to go
  const entriesStore = useEntriesStore()
  if (entriesStore.entries.length) return

  // Otherwise, check efficiently if we have any data at all.
  // The view itself (Timeline) will handle loading the data it needs.
  const hasData = await entriesStore.checkHasEntries()

  // No data -> newcomers see the product page first, unless they come from
  // there ("start" is in its links) or go back from a text that the notice on
  // first use links to. Whoever agreed to that notice or installed the app isn't new.
  if (hasData || from.meta.standalone || 'start' in to.query) return
  if (noticeConfirmed.value || installed.value) return
  // The lock screen comes first, even before an empty diary
  if (await db.hasPin()) return
  if (leaveFor(productUrl(await db.getLanguage()))) return false
})

export default router
