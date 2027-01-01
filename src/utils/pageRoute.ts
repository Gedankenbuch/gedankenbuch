import type { LocationQuery, RouteLocationRaw } from 'vue-router'
import { PAGE_NAMESPACE } from '@/types/page'

/** Where a page is shown. */
export function pageRoute(pageId: string): RouteLocationRaw {
  return { name: 'page', params: { id: pageId.slice(PAGE_NAMESPACE.length) } }
}

/** The life view on a page, for the period in the query. */
export function lifeRoute(pageId: string, query: LocationQuery): RouteLocationRaw {
  return { name: 'page', params: { id: pageId.slice(PAGE_NAMESPACE.length) }, query }
}
