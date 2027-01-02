import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router'

/** The pages of the settings, one per purpose. What protects the diary comes first. */
export const SETTINGS_GROUPS = [
  { id: 'protect', pages: ['lock', 'sync', 'backup'] },
  { id: 'personal', pages: ['look', 'writing', 'places', 'language', 'integrations'] },
  { id: 'data', pages: ['statistics', 'export', 'import', 'storage'] },
  { id: 'app', pages: ['permissions', 'about'] },
] as const

type Listed = (typeof SETTINGS_GROUPS)[number]['pages'][number]
/** The safety check is a card above the groups */
export type SettingsPage = Listed | 'safety'

const PAGES: readonly string[] = ['safety', ...SETTINGS_GROUPS.flatMap((group) => group.pages)]

export const isSettingsPage = (page: unknown): page is SettingsPage =>
  PAGES.includes(page as string)

/** Where the tabs went that the settings had until 2027, for links to them */
const OLD_TABS: Record<string, SettingsPage> = {
  security: 'lock',
  data: 'export',
  system: 'about',
}

/** The right address for links with an old tab or a page that doesn't exist */
export function settingsRedirect(to: RouteLocationNormalized): RouteLocationRaw | undefined {
  const { tab } = to.query
  const { page } = to.params
  if (tab === undefined && (!page || isSettingsPage(page))) return
  const wanted = page || OLD_TABS[tab as string] || tab
  return {
    name: 'settings',
    params: { page: isSettingsPage(wanted) ? wanted : '' },
    replace: true,
  }
}
