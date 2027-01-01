<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { useNewFromImmich } from '@/composables/useNewFromImmich'
import type { PhotoDay } from '@/composables/usePhotoDays'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { ImmichError, type ImmichAuth, type ImmichPhoto } from '@/services/immich'
import { useDialogStore } from '@/stores/dialog'
import { localDateKey, localDay } from '@/utils/localDate'
import { pictureErrorKey } from '@/utils/pictureError'
import { livedDay } from '@/utils/writingTime'
import ImmichThumbnail from './ImmichThumbnail.vue'

const props = defineProps<{
  auth: ImmichAuth
  days: PhotoDay[]
  /** Below the daily question, whose cross hides both */
  belowPrompt?: boolean
}>()
defineEmits<{ (e: 'dismiss'): void }>()

const { t, locale } = useI18n()
const clockLocale = useTimeLocale()
const dialog = useDialogStore()
const { openDay, startWith } = useNewFromImmich()

/** Places for a day: photos, or one less and a button for all of them */
const PLACES = 4

/** Spread over the day, as the last ones are often of the same moment. */
function pick(photos: ImmichPhoto[], count: number): ImmichPhoto[] {
  if (photos.length <= count) return photos
  const step = (photos.length - 1) / (count - 1)
  return Array.from({ length: count }, (_, i) => photos[Math.round(i * step)]!)
}

const rows = computed(() => {
  const today = livedDay(new Date())
  const yesterday = localDay(today)
  yesterday.setDate(yesterday.getDate() - 1)
  const names = {
    [today]: t('dates.today'),
    [localDateKey(yesterday)]: t('dates.yesterday'),
  }
  return props.days.map(({ day, photos, count }) => {
    const shown = pick(photos, count > PLACES ? PLACES - 1 : PLACES)
    return {
      day,
      count,
      shown,
      more: count - shown.length,
      label:
        names[day] ??
        localDay(day).toLocaleDateString(locale.value, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }),
    }
  })
})

function describe(label: string, photo: ImmichPhoto): string {
  const time = new Date(photo.takenAt).toLocaleTimeString(clockLocale.value, { timeStyle: 'short' })
  return t('photoDays.write', { day: label, time })
}

/** The photo whose entry is being made */
const starting = ref('')

async function start(photo: ImmichPhoto): Promise<void> {
  if (starting.value) return
  starting.value = photo.id
  try {
    await startWith(props.auth, photo)
  } catch (e) {
    console.error('Failed to start an entry from a photo', e)
    const reason =
      e instanceof ImmichError
        ? t(`immich.problems.${e.problem}`, {
            origin: window.location.origin,
            status: e.status ?? '',
          })
        : t(pictureErrorKey(e))
    void dialog.alert(reason)
  } finally {
    starting.value = ''
  }
}
</script>

<template>
  <section
    class="mx-2.5 mb-8"
    :class="belowPrompt ? '-mt-5' : 'mt-2'"
    aria-labelledby="photo-days-title"
    data-test="photo-days"
  >
    <div class="flex items-center justify-between gap-2">
      <h3 id="photo-days-title" class="text-sm text-gray-500 dark:text-gray-400">
        {{ $t('photoDays.title') }}
      </h3>
      <button
        v-if="!belowPrompt"
        type="button"
        class="tap-target shrink-0 p-1 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700"
        :title="$t('dailyPrompt.dismiss')"
        :aria-label="$t('dailyPrompt.dismiss')"
        data-test="photo-days-dismiss"
        @click="$emit('dismiss')"
      >
        <XMarkIcon />
      </button>
    </div>

    <!-- One line however many days there are; the padding leaves room for the ring -->
    <div class="flex gap-5 overflow-x-auto -mx-1 p-1">
      <div v-for="row in rows" :key="row.day" class="shrink-0" data-test="photo-day">
        <h4 class="text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">{{ row.label }}</h4>
        <ul class="flex gap-1.5">
          <li v-for="photo in row.shown" :key="photo.id">
            <button
              type="button"
              class="block w-16 rounded-lg ring-amber-500 hover:ring-2 focus-visible:ring-2 focus:outline-none transition-opacity"
              :class="{
                'opacity-40': starting && starting !== photo.id,
                'animate-pulse': starting === photo.id,
              }"
              :title="describe(row.label, photo)"
              :aria-label="describe(row.label, photo)"
              :aria-busy="starting === photo.id"
              :disabled="!!starting"
              data-test="photo-day-photo"
              @click="start(photo)"
            >
              <ImmichThumbnail :auth="auth" :photo="photo" />
            </button>
          </li>
          <li v-if="row.more > 0">
            <button
              type="button"
              class="flex items-center justify-center w-16 h-16 rounded-lg text-sm bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 ring-amber-500 hover:ring-2 focus-visible:ring-2 focus:outline-none"
              :title="$t('photoDays.all', { n: row.count })"
              :aria-label="`${$t('photoDays.all', { n: row.count })}, ${row.label}`"
              :disabled="!!starting"
              data-test="photo-day-all"
              @click="openDay(row.day)"
            >
              +{{ row.more }}
            </button>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
