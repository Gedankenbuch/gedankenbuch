<template>
  <!-- isolate: Leaflet's high z-index values stay below the page's menus -->
  <div
    v-if="places.length"
    ref="container"
    class="isolate h-64 md:h-80 rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700"
    role="region"
    :aria-label="$t('pages.map')"
    data-test="page-map"
  />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import L from 'leaflet'
import type { Entry } from '@/types'
import { entryLatLng, entryMarker } from '@/utils/entryMarkers'
import { addTiles } from '@/utils/mapTiles'

const props = defineProps<{ entries: Entry[] }>()
const emit = defineEmits<{ (e: 'open', id: string): void }>()

const { locale, t } = useI18n()
const container = useTemplateRef<HTMLDivElement>('container')

const places = computed(() =>
  props.entries.flatMap((entry) => {
    const position = entryLatLng(entry)
    return position ? [{ entry, position }] : []
  }),
)

let map: L.Map | null = null
let markers: L.MarkerClusterGroup | null = null

function removeMap(): void {
  map?.remove()
  map = null
  markers = null
}

watch(
  [container, places, locale],
  ([element]) => {
    if (!element) return removeMap()
    if (!map) {
      // Scrolling over the map scrolls the page: it zooms with its buttons, a
      // double click or two fingers
      map = L.map(element, { scrollWheelZoom: false, dragging: !L.Browser.mobile })
      addTiles(map)
      markers = L.markerClusterGroup().addTo(map)
    }
    markers!.clearLayers()
    map.fitBounds(L.latLngBounds(places.value.map((p) => p.position)).pad(0.15), {
      maxZoom: 13,
      animate: false,
    })
    markers!.addLayers(
      places.value.map(({ entry, position }) =>
        entryMarker(
          entry,
          position,
          locale.value,
          () => emit('open', entry._id),
          entry.restricted ? t('common.locked') : undefined,
        ),
      ),
    )
  },
  { flush: 'post', immediate: true },
)
onBeforeUnmount(removeMap)
</script>
