<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import L from 'leaflet'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import db from '@/services/db'
import { entryDomId } from '@/utils/entryDomId'
import { useEntriesStore, decryptEntry } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { useI18n } from 'vue-i18n'
import { focusMode } from '@/composables/useFocusMode'
import { entryLatLng, entryMarker } from '@/utils/entryMarkers'
import { addTiles } from '@/utils/mapTiles'

const mapContainer = ref<HTMLDivElement | null>(null)
let map: L.Map | null = null

const router = useRouter()
const entriesStore = useEntriesStore()
const { locale, t } = useI18n()
const lockStore = useLockStore()

// Where a locked entry was written shows only while those are unlocked
const cluster = L.markerClusterGroup({ chunkedLoading: true })
const lockedMarkers: L.Layer[] = []
watch(
  () => lockStore.entriesUnlocked,
  (unlocked) => {
    if (unlocked) cluster.addLayers(lockedMarkers)
    else cluster.removeLayers(lockedMarkers)
  },
)

async function openEntry(id: string) {
  await entriesStore.jumpToEntry(id)
  await router.push({ name: 'timeline', hash: '#' + entryDomId(id) })
}

function closeMap() {
  router.push({ name: 'timeline' })
}

const isProcessing = ref(false)
const processedCount = ref(0)
const totalCount = ref(0)
const progressPercentage = computed(() => {
  if (totalCount.value === 0) return 0
  return Math.round((processedCount.value / totalCount.value) * 100)
})

onMounted(async () => {
  if (!mapContainer.value) return
  map = L.map(mapContainer.value).setView([0, 0], 3)
  addTiles(map)
  cluster.addTo(map!)

  isProcessing.value = true
  const rawEntries = await db.getEntriesWithLocation()
  totalCount.value = rawEntries.length
  
  const BATCH_SIZE = 50
  let bounds: L.LatLngBounds | null = null

  for (let i = 0; i < rawEntries.length; i += BATCH_SIZE) {
    const batch = rawEntries.slice(i, i + BATCH_SIZE)
    const decryptedBatch = await Promise.all(batch.map(decryptEntry))
    const markers: L.Layer[] = []

    decryptedBatch.forEach((e) => {
      const latLng = entryLatLng(e)
      if (!latLng) return
      const note = e.restricted ? t('common.locked') : undefined
      const marker = entryMarker(e, latLng, locale.value, () => openEntry(e._id), note)
      if (e.restricted) {
        lockedMarkers.push(marker)
        if (!lockStore.entriesUnlocked) return
      }
      markers.push(marker)
      if (!bounds) {
        bounds = L.latLngBounds(latLng, latLng)
      } else {
        bounds.extend(latLng)
      }
    })

    if (markers.length > 0) {
      cluster.addLayers(markers)
    }

    processedCount.value = Math.min(i + BATCH_SIZE, totalCount.value)
    
    // Zoom to bounds after first batch or periodically to show progress
    if (i === 0 && bounds) {
       map!.fitBounds((bounds as L.LatLngBounds).pad(0.2))
    }

    // Yield to main thread
    await new Promise(resolve => setTimeout(resolve, 10))
  }

  isProcessing.value = false

  if (bounds) {
    map!.fitBounds((bounds as L.LatLngBounds).pad(0.2))
  }
})
</script>

<template>
  <!-- isolate: Leaflet's high z-index values stay below the app's menus. On a
       phone the map ends at the bottom navigation, which is 3rem high: App.vue
       leaves 5rem for it, so the margin takes back the rest. -->
  <div
    class="isolate relative w-full md:h-screen"
    :class="focusMode ? 'h-dvh' : 'h-[calc(100dvh-3rem)] max-md:-mb-[calc(2rem+env(safe-area-inset-bottom))]'"
    data-test="map-view"
  >
    <div ref="mapContainer" class="w-full h-full" />
    
    <!-- Loading Overlay -->
    <transition
      enter-active-class="transition duration-300 ease-out"
      enter-from-class="opacity-0 translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-200 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 translate-y-2"
    >
      <div v-if="isProcessing" class="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1000] w-64 px-4 py-3 bg-white/90 dark:bg-black/80 backdrop-blur-sm rounded-xl shadow-xl border border-gray-100 dark:border-gray-800 text-gray-900 dark:text-gray-100">
        <div class="flex flex-col gap-2">
          <div class="flex justify-between text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            <span>{{ $t('common.loading') }}</span>
            <span>{{ progressPercentage }}%</span>
          </div>
          <div class="h-1.5 w-full bg-gray-200 dark:bg-gray-800 rounded-full overflow-hidden">
            <div 
              class="h-full bg-blue-600 transition-all duration-300 ease-out"
              :style="{ width: `${progressPercentage}%` }"
            ></div>
          </div>
          <p class="text-[10px] text-center text-gray-400 dark:text-gray-500 italic">
            {{ processedCount }} / {{ totalCount }}
          </p>
        </div>
      </div>
    </transition>

    <button
      @click="closeMap"
      :aria-label="$t('common.closeMap')"
      class="absolute top-4 right-4 z-[1000] rounded-full bg-white/90 dark:bg-black/90 p-1 shadow hover:bg-white dark:hover:bg-black transition-colors"
    >
      <XMarkIcon class="h-6 w-6" />
    </button>
  </div>
</template>

<style>
@reference "../assets/main.css";

.dark .leaflet-layer,
.dark .leaflet-control-zoom-in,
.dark .leaflet-control-zoom-out,
.dark .leaflet-control-attribution {
  filter: invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%);
}

.leaflet-popup-content-wrapper {
  @apply !rounded-lg !bg-white/90 dark:!bg-black/90 !backdrop-blur-sm !shadow-xl !border !border-gray-100 dark:!border-gray-800;
}

.leaflet-popup-tip {
  @apply dark:!bg-black/90;
}

.leaflet-popup-content {
  @apply !m-3;
}
</style>
