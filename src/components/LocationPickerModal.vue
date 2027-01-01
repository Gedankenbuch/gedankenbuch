<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { ArrowPathIcon, MagnifyingGlassIcon, MapPinIcon } from '@heroicons/vue/24/outline'
import { useI18n } from 'vue-i18n'
import type { EntryLocation, SavedPlace } from '@/types'
import { useConfigStore } from '@/stores/config'
import { useDialogStore } from '@/stores/dialog'
import { getDeviceLocation, DeviceLocationError } from '@/utils/getDeviceLocation'
import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png'
import shadowUrl from 'leaflet/dist/images/marker-shadow.png'
import { reverseGeocode } from '@/utils/exif'
import BaseModal from './BaseModal.vue'

const props = withDefaults(
  defineProps<{
    initialLocation?: EntryLocation
    title?: string
    confirmLabel?: string
    /** Show saved places as one-tap shortcuts (off when editing the places themselves). */
    showSavedPlaces?: boolean
    allowRemove?: boolean
  }>(),
  { showSavedPlaces: true, allowRemove: true },
)

const { t } = useI18n()
const configStore = useConfigStore()
const dialog = useDialogStore()
const locating = ref(false)

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', location: EntryLocation | null): void
}>()

interface NominatimResult {
  place_id: number
  display_name: string
  lat: string
  lon: string
  name?: string
}

const mapContainer = ref<HTMLDivElement | null>(null)
const searchQuery = ref('')
const isSearching = ref(false)
const searchResults = ref<NominatimResult[]>([])
// Clone the initial location to avoid mutating the prop directly
const selectedLocation = ref<Partial<EntryLocation>>(props.initialLocation ? { ...props.initialLocation } : {})

let map: L.Map | null = null
let marker: L.Marker | null = null
const markerIcon = L.icon({
  iconUrl,
  iconRetinaUrl,
  shadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
})

onMounted(() => {
  // Wait for modal transition to finish or at least next tick for container to exist
  nextTick(() => {
     initMap()
  })
})

function initMap() {
  if (!mapContainer.value) return

  const initialLat = props.initialLocation?.latitude ?? 51.505
  const initialLon = props.initialLocation?.longitude ?? -0.09
  // If we have a location, zoom in. If not, show world view.
  const initialZoom = props.initialLocation ? 16 : 2

  map = L.map(mapContainer.value).setView([initialLat, initialLon], initialZoom)

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: "&copy; <a href='http://osm.org/copyright'>OpenStreetMap</a> contributors",
  }).addTo(map)

  if (props.initialLocation) {
    marker = L.marker([initialLat, initialLon], { icon: markerIcon }).addTo(map)
  }

  map.on('click', async (e: L.LeafletMouseEvent) => {
    const { lat, lng } = e.latlng
    updateMarker(lat, lng)
    await fetchAddress(lat, lng)
  })
  
  // Invalidate size after a short delay to ensure it renders correctly inside the modal
  setTimeout(() => {
      map?.invalidateSize()
  }, 100)
}

function updateMarker(lat: number, lon: number) {
  if (!map) return
  if (marker) {
    marker.setLatLng([lat, lon])
  } else {
    marker = L.marker([lat, lon], { icon: markerIcon }).addTo(map)
  }
  selectedLocation.value.latitude = lat
  selectedLocation.value.longitude = lon
}

async function fetchAddress(lat: number, lon: number) {
  try {
    const geo = await reverseGeocode(lat, lon)
    selectedLocation.value.address = geo.address
    selectedLocation.value.name = geo.name
  } catch (error) {
    console.error('Failed to reverse geocode:', error)
    selectedLocation.value.address = `${lat.toFixed(6)}, ${lon.toFixed(6)}`
  }
}

async function search() {
  if (!searchQuery.value.trim()) return
  isSearching.value = true
  searchResults.value = []
  
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery.value)}`,
    )
    const data = await res.json()
    searchResults.value = data

    // Logic: If on 'Enter' we find results, automatically pick the first one if it's a good match?
    // Or just show them? The user said "searching does not work... map doesnt move".
    // Let's automatically fly to the first result if available, confusing if we don't.
    if (data && data.length > 0) {
        selectSearchResult(data[0])
    }
    
  } catch (error) {
    console.error('Search failed:', error)
  } finally {
    isSearching.value = false
  }
}

function selectSearchResult(result: NominatimResult) {
  const lat = parseFloat(result.lat)
  const lon = parseFloat(result.lon)
  updateMarker(lat, lon)
  selectedLocation.value.address = result.display_name
  selectedLocation.value.name = result.name || result.display_name.split(',')[0]
  map?.setView([lat, lon], 16)
  
  // Keep the search query but hide the dropdown (or keep it open if there are many? better hide it)
  searchResults.value = []
}

function showOnMap(location: EntryLocation) {
  updateMarker(location.latitude, location.longitude)
  selectedLocation.value.address = location.address
  selectedLocation.value.name = location.name
  map?.setView([location.latitude, location.longitude], 16)
}

async function useCurrentLocation() {
  if (locating.value) return
  locating.value = true
  try {
    showOnMap(await getDeviceLocation())
  } catch (error) {
    const reason = error instanceof DeviceLocationError ? error.reason : 'unavailable'
    dialog.alert(t(`location.errors.${reason}`), t('location.errors.title'))
  } finally {
    locating.value = false
  }
}

function applySavedPlace(place: SavedPlace) {
  // Show the place's own label (e.g. "Home") on the entry; the address is kept.
  emit('select', { ...place.location, name: place.label })
}

function confirmSelection() {
  if (selectedLocation.value.latitude !== undefined && selectedLocation.value.longitude !== undefined) {
    emit('select', selectedLocation.value as EntryLocation)
  }
}

function removeLocation() {
    emit('select', null)
}

onBeforeUnmount(() => {
  map?.remove()
})
</script>

<template>
  <BaseModal :title="title ?? $t('location.selectLocation')" @close="emit('close')">
      <div class="p-4 space-y-4 flex flex-col h-[600px] max-h-[75vh]">
        <div class="flex flex-wrap gap-2" data-test="location-picker-shortcuts">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-full border text-sm border-gray-200 dark:border-gray-700 dark:text-gray-200 hover:border-amber-400 disabled:opacity-60"
            :disabled="locating"
            data-test="location-picker-current"
            @click="useCurrentLocation"
          >
            <ArrowPathIcon v-if="locating" class="w-4 h-4 animate-spin" />
            <MapPinIcon v-else class="w-4 h-4" />
            {{ locating ? $t('location.locating') : $t('location.useCurrent') }}
          </button>
          <template v-if="showSavedPlaces">
            <button
              v-for="place in configStore.savedPlaces"
              :key="place.id"
              type="button"
              class="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-full border text-sm border-gray-200 dark:border-gray-700 dark:text-gray-200 hover:border-amber-400"
              :title="place.location.address"
              data-test="location-picker-saved-place"
              @click="applySavedPlace(place)"
            >
              <span class="truncate max-w-[10rem]">{{ place.label }}</span>
            </button>
          </template>
        </div>
        <div class="relative z-[1001]"> <!-- High z-index for autocomplete -->
          <div class="flex gap-2">
            <div class="relative flex-1">
              <input
                v-model="searchQuery"
                type="text"
                :placeholder="$t('location.searchHint')"
                class="w-full pl-10 pr-4 py-2 bg-gray-100 dark:bg-gray-800 border dark:border-gray-700 rounded-lg dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 transition-shadow"
                @keyup.enter="search"
              />
              <MagnifyingGlassIcon class="w-5 h-5 absolute left-3 top-2.5 text-gray-400" />
            </div>
            <button
              @click="search"
              :disabled="isSearching"
              class="px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 disabled:opacity-50 transition-colors font-medium"
            >
              {{ isSearching ? $t('location.searching') : $t('common.search') }}
            </button>
          </div>

          <div
            v-if="searchResults.length > 1"
            class="absolute left-0 right-0 mt-1 bg-white dark:bg-gray-800 rounded-lg shadow-xl border dark:border-gray-700 overflow-hidden max-h-60 overflow-y-auto"
          >
            <button
              v-for="result in searchResults"
              :key="result.place_id"
              @click="selectSearchResult(result)"
              class="w-full text-left px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 dark:text-gray-200 text-sm border-b dark:border-gray-700 last:border-0"
            >
               <div class="font-medium truncate">{{ result.display_name.split(',')[0] }}</div>
               <div class="text-xs text-gray-500 truncate">{{ result.display_name }}</div>
            </button>
          </div>
        </div>

        <div class="flex-1 relative rounded-lg overflow-hidden border dark:border-gray-700 shadow-inner bg-gray-100 dark:bg-gray-900">
          <div ref="mapContainer" class="absolute inset-0 z-0" />
        </div>

        <div v-if="selectedLocation.address" class="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-900/30 rounded-lg flex gap-3 items-start transition-all">
          <MapPinIcon class="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
          <div class="text-sm dark:text-gray-200">
            <div class="font-medium">{{ selectedLocation.name }}</div>
            <div class="text-xs opacity-80">{{ selectedLocation.address }}</div>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex justify-between w-full">
            <button
                v-if="initialLocation && allowRemove"
                @click="removeLocation"
                class="px-4 py-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors font-medium border border-red-200 dark:border-red-900/50"
            >
                {{ $t('location.removeLocation') }}
            </button>
            <div v-else></div> <!-- Spacer -->
            
            <div class="flex gap-3">
              <button
                @click="emit('close')"
                class="px-4 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors font-medium border border-gray-300 dark:border-gray-600"
              >
                {{ $t('common.cancel') }}
              </button>
              <button
                @click="confirmSelection"
                :disabled="!selectedLocation.latitude"
                class="px-6 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 disabled:opacity-50 font-medium shadow-sm transition-colors"
              >
                {{ confirmLabel ?? $t('common.setLocation') }}
              </button>
            </div>
        </div>
      </template>
  </BaseModal>
</template>

<style>
/* Scoped styles don't work well with Leaflet internals unless deep selected, but global is easier for the filter inversion */
.dark .leaflet-layer,
.dark .leaflet-control-zoom-in,
.dark .leaflet-control-zoom-out,
.dark .leaflet-control-attribution {
  filter: invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%);
}
</style>
