import { describe, it, expect, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { nextTick } from 'vue'
import type { EntryLocation } from '@/types'

const mapSetView = vi.fn().mockReturnThis()
const mapRemove = vi.fn()
const mapMock = { setView: mapSetView, remove: mapRemove }
const tileLayerMock = { addTo: vi.fn() }
const markerSetLatLng = vi.fn()
const markerMock = { addTo: vi.fn().mockReturnThis(), setLatLng: markerSetLatLng }

vi.mock('leaflet', () => ({
  default: {
    map: vi.fn(() => mapMock),
    tileLayer: vi.fn(() => tileLayerMock),
    icon: vi.fn(() => ({})),
    marker: vi.fn(() => markerMock),
  },
}))

vi.mock('@/utils/mapTiles', () => ({ addTiles: vi.fn() }))
vi.mock('leaflet/dist/leaflet.css', () => ({}))

import EntryLocationMap from '../EntryLocationMap.vue'

describe('EntryLocationMap', () => {
  it('updates marker position when location changes', async () => {
    const initialLoc: EntryLocation = { latitude: 1, longitude: 2, address: '' }
    const newLoc: EntryLocation = { latitude: 3, longitude: 4, address: '' }

    const wrapper = shallowMount(EntryLocationMap, {
      props: { location: initialLoc },
    })

    markerSetLatLng.mockClear()
    mapSetView.mockClear()

    await wrapper.setProps({ location: newLoc })
    await nextTick()

    expect(mapSetView).toHaveBeenCalledWith([newLoc.latitude, newLoc.longitude], 16)
    expect(markerSetLatLng).toHaveBeenCalledWith([
      newLoc.latitude,
      newLoc.longitude,
    ])
  })
})

