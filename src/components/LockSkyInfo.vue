<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSlowClock } from '@/composables/useSlowClock'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { moonAt, placeInTimeZone, seasonAt, sunTimes } from '@/lockscreen/sky'
import type { LockSeason } from '@/lockscreen/types'
import { useConfigStore } from '@/stores/config'

const props = defineProps<{ season: LockSeason | 'auto' }>()

const { locale } = useI18n()
const timeLocale = useTimeLocale()
const config = useConfigStore()
const now = useSlowClock()

const moon = computed(() => moonAt(now.value))
const lit = computed(() =>
  new Intl.NumberFormat(locale.value, { style: 'percent' }).format(moon.value.lit),
)

// Only with a saved place: guessed from the time zone, the times could be off by half an hour.
// And not over another season, whose sun keeps other hours.
const sun = computed(() => {
  const place = placeInTimeZone(config.savedPlaces[0]?.location, now.value)
  if (!place || (props.season !== 'auto' && props.season !== seasonAt(now.value))) return null
  const times = sunTimes(now.value, place)
  if (!times) return null
  const clock = (ms: number) =>
    new Date(ms).toLocaleTimeString(timeLocale.value, { hour: '2-digit', minute: '2-digit' })
  return { rise: clock(times.rise), set: clock(times.set) }
})
</script>

<template>
  <div class="text-center text-xs leading-5 tabular-nums" data-test="lock-sky-info">
    <p>{{ $t(`security.moon.${moon.name}`) }} · {{ lit }}</p>
    <p v-if="sun">
      {{ $t('security.sunrise', { time: sun.rise }) }} ·
      {{ $t('security.sunset', { time: sun.set }) }}
    </p>
  </div>
</template>
