import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, expect, it, vi } from 'vitest'
import L from 'leaflet'
import { useConfigStore } from '@/stores/config'
import { reverseGeocode } from '../exif'
import { addTiles } from '../mapTiles'

vi.mock('@/services/db', () => ({
  default: { saveMapSettings: vi.fn(), onSyncChange: vi.fn() },
}))

beforeEach(() => setActivePinia(createPinia()))

it('loads the map as long as maps are turned on, and offers to turn them on', async () => {
  const config = useConfigStore()
  const element = document.createElement('div')
  const map = L.map(element).setView([0, 0], 3)
  const layers = () => element.querySelectorAll('.leaflet-tile-pane .leaflet-layer').length
  const cover = () => element.querySelector('[data-test="maps-off"]')
  addTiles(map)
  expect(layers()).toBe(1)
  expect(cover()).toBeNull()

  await config.saveMaps(false)
  await nextTick()
  expect(layers()).toBe(0)

  cover()!.querySelector('button')!.click()
  await nextTick()
  expect(config.maps).toBe(true)
  expect(layers()).toBe(1)
  expect(cover()).toBeNull()
})

it('sends no coordinates while place names are turned off', async () => {
  const fetchMock = vi.fn(async () => ({ json: async () => ({ display_name: 'Hill 1, Town' }) }))
  vi.stubGlobal('fetch', fetchMock)
  expect((await reverseGeocode(1, 2)).address).toBe('Hill 1, Town')

  await useConfigStore().savePlaceNames(false)
  expect((await reverseGeocode(1, 2)).address).toBe('1.000000, 2.000000')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  vi.unstubAllGlobals()
})
