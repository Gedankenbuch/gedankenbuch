<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { EntryLocation } from '@/types'
import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png'
import shadowUrl from 'leaflet/dist/images/marker-shadow.png'

const props = defineProps<{ location: EntryLocation }>()

const mapContainer = ref<HTMLDivElement | null>(null)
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
  if (!mapContainer.value || !isValidLocation(props.location)) {
    return
  }
  const { latitude, longitude } = props.location
  map = L.map(mapContainer.value).setView([latitude, longitude], 16)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: "&copy; <a href='http://osm.org/copyright'>OpenStreetMap</a> contributors",
  }).addTo(map)
  marker = L.marker([latitude, longitude], {
    icon: markerIcon,
  }).addTo(map)
})

watch(
  () => props.location,
  (loc) => {
    if (!map || !isValidLocation(loc)) return

    map.setView([loc.latitude, loc.longitude], 16)
    if (marker) {
      marker.setLatLng([loc.latitude, loc.longitude])
    } else {
      marker = L.marker([loc.latitude, loc.longitude], { icon: markerIcon }).addTo(map)
    }
  },
)

function isValidLocation(loc: EntryLocation | undefined | null): boolean {
  if (!loc) return false
  const lat = Number(loc.latitude)
  const lng = Number(loc.longitude)
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat < Number.MAX_VALUE &&
    lng < Number.MAX_VALUE
  )
}

onBeforeUnmount(() => {
  map?.remove()
})
</script>

<template>
  <div ref="mapContainer" class="h-full w-full z-0 rounded" v-if="isValidLocation(props.location)" />
</template>

<style>
.dark .leaflet-layer,
.dark .leaflet-control-zoom-in,
.dark .leaflet-control-zoom-out,
.dark .leaflet-control-attribution {
  filter: invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%);
}
</style>
