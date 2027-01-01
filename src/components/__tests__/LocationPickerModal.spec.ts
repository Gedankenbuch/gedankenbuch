import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('leaflet', () => {
  const map = { setView: vi.fn(), on: vi.fn(), invalidateSize: vi.fn(), remove: vi.fn() }
  map.setView.mockReturnValue(map)
  const marker = { addTo: vi.fn(), setLatLng: vi.fn() }
  marker.addTo.mockReturnValue(marker)
  return {
    default: {
      map: vi.fn(() => map),
      tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
      marker: vi.fn(() => marker),
      icon: vi.fn(() => ({})),
    },
  }
})

const { getDeviceLocation, DeviceLocationError } = vi.hoisted(() => {
  class DeviceLocationError extends Error {
    constructor(
      message: string,
      public reason: string,
    ) {
      super(message)
    }
  }
  return { getDeviceLocation: vi.fn(), DeviceLocationError }
})
vi.mock('@/utils/getDeviceLocation', () => ({ getDeviceLocation, DeviceLocationError }))

const savedPlaces = [
  { id: 'h', label: 'Home', location: { latitude: 1, longitude: 2, address: 'Home St 1' } },
]
vi.mock('@/stores/config', () => ({ useConfigStore: () => ({ savedPlaces }) }))

vi.mock('@/utils/mapTiles', () => ({ addTiles: vi.fn() }))

const alert = vi.fn()
vi.mock('@/stores/dialog', () => ({ useDialogStore: () => ({ alert }) }))

import LocationPickerModal from '../LocationPickerModal.vue'
import en from '../../i18n/locales/en.json'

const stubs = {
  BaseModal: { template: '<div><slot /><slot name="footer" /></div>' },
}

describe('LocationPickerModal shortcuts', () => {
  beforeEach(() => {
    getDeviceLocation.mockReset()
    alert.mockReset()
  })

  it('applies a saved place with its label as the name', async () => {
    const wrapper = mount(LocationPickerModal, { global: { stubs } })
    const chips = wrapper.findAll('[data-test="location-picker-saved-place"]')
    expect(chips.map((c) => c.text())).toEqual(['Home'])
    await chips[0]!.trigger('click')
    expect(wrapper.emitted('select')).toEqual([[{ ...savedPlaces[0]!.location, name: 'Home' }]])
  })

  it('hides saved places when editing the places themselves', () => {
    const wrapper = mount(LocationPickerModal, {
      props: { showSavedPlaces: false },
      global: { stubs },
    })
    expect(wrapper.findAll('[data-test="location-picker-saved-place"]')).toHaveLength(0)
    expect(wrapper.find('[data-test="location-picker-current"]').exists()).toBe(true)
  })

  it('fills in the current location for confirmation', async () => {
    getDeviceLocation.mockResolvedValue({ latitude: 5, longitude: 6, address: 'Here 1', name: 'Here' })
    const wrapper = mount(LocationPickerModal, { global: { stubs } })
    await wrapper.find('[data-test="location-picker-current"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Here 1')
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('explains a blocked permission', async () => {
    getDeviceLocation.mockRejectedValue(new DeviceLocationError('nope', 'denied'))
    const wrapper = mount(LocationPickerModal, { global: { stubs } })
    await wrapper.find('[data-test="location-picker-current"]').trigger('click')
    await flushPromises()
    expect(alert).toHaveBeenCalledWith(en.location.errors.denied, en.location.errors.title)
  })
})
