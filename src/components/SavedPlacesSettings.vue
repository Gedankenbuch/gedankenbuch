<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { MapPinIcon, PencilSquareIcon, PlusIcon, TrashIcon } from '@heroicons/vue/24/outline'
import type { EntryLocation, SavedPlace } from '@/types'
import { useConfigStore } from '@/stores/config'
import { useDialogStore } from '@/stores/dialog'
import LocationPickerModal from './LocationPickerModal.vue'

const { t } = useI18n()
const configStore = useConfigStore()
const dialog = useDialogStore()

// null: closed, 'new': adding a place, otherwise the id of the place being moved
const pickerFor = ref<null | 'new' | string>(null)
const labelInputs = ref<Record<string, HTMLInputElement | null>>({})

function placeBeingMoved(): SavedPlace | undefined {
  return configStore.savedPlaces.find((p) => p.id === pickerFor.value)
}

function defaultLabel(location: EntryLocation): string {
  if (configStore.savedPlaces.length === 0) return t('location.places.defaultHome')
  return location.name || location.address.split(',')[0] || t('location.places.untitled')
}

async function onPicked(location: EntryLocation | null): Promise<void> {
  const target = pickerFor.value
  pickerFor.value = null
  if (!location || !target) return
  if (target === 'new') {
    const place = await configStore.addSavedPlace(defaultLabel(location), location)
    await nextTick()
    const input = labelInputs.value[place.id]
    input?.focus()
    input?.select()
  } else {
    await configStore.updateSavedPlace(target, { location })
  }
}

async function rename(place: SavedPlace, event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const label = input.value.trim()
  if (!label) {
    input.value = place.label
    return
  }
  if (label !== place.label) await configStore.updateSavedPlace(place.id, { label })
}

async function remove(place: SavedPlace): Promise<void> {
  const ok = await dialog.confirmDialog(
    t('location.places.removeConfirm', { label: place.label }),
    t('location.places.removeTitle'),
  )
  if (ok) await configStore.removeSavedPlace(place.id)
}
</script>

<template>
  <div class="space-y-2" data-test="saved-places-settings">
    <div class="text-base font-medium text-gray-900 dark:text-gray-100">
      {{ $t('location.places.title') }}
    </div>
    <p class="text-sm text-gray-500 dark:text-gray-400">
      {{ $t('location.places.description') }}
    </p>

    <ul v-if="configStore.savedPlaces.length" class="space-y-2">
      <li
        v-for="place in configStore.savedPlaces"
        :key="place.id"
        class="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-100 dark:border-gray-800"
        data-test="saved-place-row"
      >
        <MapPinIcon class="w-5 h-5 shrink-0 text-amber-600" />
        <div class="flex-1 min-w-0">
          <input
            :ref="(el) => (labelInputs[place.id] = el as HTMLInputElement | null)"
            :value="place.label"
            :aria-label="$t('location.places.name')"
            class="w-full bg-transparent text-sm font-medium text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-500 rounded px-1 py-1"
            data-test="saved-place-label"
            @change="rename(place, $event)"
            @keyup.enter="($event.target as HTMLInputElement).blur()"
          />
          <div class="text-xs text-gray-500 dark:text-gray-400 truncate px-1" :title="place.location.address">
            {{ place.location.address }}
          </div>
        </div>
        <button
          type="button"
          class="w-11 h-11 shrink-0 flex items-center justify-center rounded-lg text-gray-500 hover:text-amber-600 hover:bg-gray-100 dark:hover:bg-gray-700"
          :title="$t('location.places.move')"
          :aria-label="$t('location.places.move')"
          data-test="saved-place-move"
          @click="pickerFor = place.id"
        >
          <PencilSquareIcon class="w-5 h-5" />
        </button>
        <button
          type="button"
          class="w-11 h-11 shrink-0 flex items-center justify-center rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
          :title="$t('common.delete')"
          :aria-label="$t('common.delete')"
          data-test="saved-place-remove"
          @click="remove(place)"
        >
          <TrashIcon class="w-5 h-5" />
        </button>
      </li>
    </ul>

    <button
      type="button"
      class="btn-secondary inline-flex items-center gap-2 min-h-11"
      data-test="saved-place-add"
      @click="pickerFor = 'new'"
    >
      <PlusIcon class="w-4 h-4" />
      {{ configStore.savedPlaces.length ? $t('location.places.add') : $t('location.places.addHome') }}
    </button>

    <LocationPickerModal
      v-if="pickerFor"
      :initial-location="placeBeingMoved()?.location"
      :title="pickerFor === 'new' ? $t('location.places.add') : $t('location.places.move')"
      :confirm-label="$t('location.places.save')"
      :show-saved-places="false"
      :allow-remove="false"
      @close="pickerFor = null"
      @select="onPicked"
    />
  </div>
</template>
