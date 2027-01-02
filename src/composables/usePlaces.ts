import { computed, type Component } from 'vue'
import { useRoute, type RouteLocationRaw } from 'vue-router'
import {
  BookmarkIcon,
  ChartBarIcon,
  MapIcon,
  PhotoIcon,
  RectangleStackIcon,
} from '@heroicons/vue/24/outline'
import { usePagesStore } from '@/stores/pages'
import { pageRoute } from '@/utils/pageRoute'

export type PlaceId = 'collections' | 'life' | 'gallery' | 'map' | 'stats'

export interface Place {
  id: PlaceId
  /** i18n key */
  label: string
  icon: Component
  to: RouteLocationRaw
}

/** The pages beside the timeline, in the order of the sidebar and the phone menu */
export const places: Place[] = [
  { id: 'collections', label: 'nav.collections', icon: BookmarkIcon, to: { name: 'collections' } },
  { id: 'life', label: 'nav.life', icon: RectangleStackIcon, to: { name: 'life' } },
  { id: 'gallery', label: 'nav.gallery', icon: PhotoIcon, to: { name: 'gallery' } },
  { id: 'map', label: 'nav.map', icon: MapIcon, to: { name: 'map' } },
  { id: 'stats', label: 'nav.stats', icon: ChartBarIcon, to: { name: 'stats' } },
]

/** Which item of the menu the page on show belongs to */
export function useCurrentPlace() {
  const route = useRoute()
  const pages = usePagesStore()

  return computed<string>(() => {
    if (route.name !== 'page') return String(route.name ?? '')
    // The life view is on the own page of the diary's keeper
    const own = pages.me && pageRoute(pages.me._id)
    const isOwn =
      !!own && typeof own === 'object' && 'params' in own && own.params?.id === route.params.id
    return isOwn ? 'life' : 'collections'
  })
}
