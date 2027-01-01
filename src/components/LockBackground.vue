<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  useDark,
  useDocumentVisibility,
  useEventListener,
  usePreferredReducedMotion,
  useResizeObserver,
} from '@vueuse/core'
import { fallbackGradient } from '@/lockscreen/palettes'
import { LockScene } from '@/lockscreen/scene'
import { placeInTimeZone, seasonAt, skyAt } from '@/lockscreen/sky'
import { useConfigStore } from '@/stores/config'
import { useSlowClock } from '@/composables/useSlowClock'
import type { LockSeason, LockStyle } from '@/lockscreen/types'
import { FINISHED } from '@/lockscreen/writing'

const props = defineProps<{
  variant: LockStyle
  season: LockSeason | 'auto'
  /** Show a single picture, for the previews in the settings */
  still?: boolean
  /** The element whose place the logo takes in the Zen style; the middle without it */
  logoPlace?: HTMLElement | null
}>()
/** Whether the background is dark right now, so that what's in front can be light */
const emit = defineEmits<{ dark: [value: boolean] }>()

const back = ref<HTMLCanvasElement>()
const front = ref<HTMLCanvasElement>()
const appIsDark = useDark()
const visibility = useDocumentVisibility()
const motion = usePreferredReducedMotion()

const now = useSlowClock()
const config = useConfigStore()

const season = computed(() => (props.season === 'auto' ? seasonAt(now.value) : props.season))
const sky = computed(() =>
  skyAt(now.value, season.value, placeInTimeZone(config.savedPlaces[0]?.location, now.value)),
)
// The hills follow the time of day, the others the light or dark mode of the app
const night = computed(() =>
  props.variant === 'hills' ? sky.value.night : appIsDark.value ? 1 : 0,
)
watch(
  () => night.value > 0.42,
  (dark) => emit('dark', dark),
  { immediate: true },
)

const drawn = ref(true)
const gradient = computed(() => fallbackGradient(props.variant, season.value, night.value))

// Movement this slow needs no more than about 30 pictures a second
const FRAME_MS = 30
let scene: LockScene | null = null
let seconds = 0
let last = 0
let request = 0

const logoBox = () => {
  const { left, top, width, height } = back.value!.getBoundingClientRect()
  if (props.logoPlace) {
    const place = props.logoPlace.getBoundingClientRect()
    return { x: place.left - left, y: place.top - top, size: place.width }
  }
  const size = Math.min(width, height)
  return { x: (width - size) / 2, y: (height - size) / 2, size }
}

const draw = () => {
  if (!scene) return
  drawn.value = scene.draw({
    style: props.variant,
    season: season.value,
    sky: sky.value,
    night: night.value,
    time: seconds,
    logo: logoBox(),
  })
}

const moving = computed(
  () => !props.still && motion.value !== 'reduce' && visibility.value === 'visible',
)

const tick = (at: number) => {
  request = requestAnimationFrame(tick)
  if (last && at - last < FRAME_MS) return
  // After a pause, go on where the animation stopped
  seconds += last ? Math.min(at - last, 100) / 1000 : 0
  last = at
  draw()
}

const stop = () => {
  cancelAnimationFrame(request)
  last = 0
}

const resize = () => {
  scene?.resize()
  draw()
}

onMounted(() => {
  if (!back.value || !front.value) return
  scene = new LockScene(back.value, front.value, draw)
  // The feather begins with an empty page, unless nothing is going to move
  seconds = props.variant === 'zen' && motion.value !== 'reduce' && !props.still ? 0 : FINISHED
  resize()
  watch(
    moving,
    (on) => {
      stop()
      if (on) request = requestAnimationFrame(tick)
    },
    { immediate: true },
  )
})
watch([season, sky, night, () => props.variant], draw)
useResizeObserver(back, resize)
useEventListener(back, 'webglcontextlost', (e: Event) => {
  e.preventDefault()
  drawn.value = false
})
useEventListener(back, 'webglcontextrestored', () => {
  scene?.setUp()
  draw()
})

onBeforeUnmount(() => {
  stop()
  scene?.dispose()
  scene = null
})
</script>

<template>
  <div
    class="absolute inset-0 overflow-hidden"
    :style="{ background: gradient }"
    aria-hidden="true"
  >
    <canvas ref="back" class="absolute inset-0 w-full h-full" :class="{ invisible: !drawn }" />
    <canvas ref="front" class="absolute inset-0 w-full h-full" />
  </div>
</template>
