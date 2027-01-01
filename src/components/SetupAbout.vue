<!-- Name and date of birth, which go on the own page of the diary's keeper, and a saved place for home -->
<template>
  <form class="space-y-5" @submit.prevent="save">
    <label class="block">
      <span class="block text-sm font-medium mb-1">{{ $t('setup.about.name') }}</span>
      <input v-model="name" class="input-field" autocomplete="name" data-test="setup-name" />
    </label>
    <PartialDateInput
      v-model="born"
      :label="$t('setup.about.born')"
      :hint="$t('setup.about.bornHint')"
    />
    <fieldset>
      <legend class="block text-sm font-medium mb-1">{{ $t('setup.about.place') }}</legend>
      <div v-if="home" class="flex items-center gap-3">
        <MapPinIcon class="size-5 shrink-0 text-amber-600" />
        <span class="flex-1 min-w-0" data-test="setup-place">{{ home.address }}</span>
        <button type="button" class="btn-secondary min-h-11" @click="picking = true">
          {{ $t('setup.about.changePlace') }}
        </button>
      </div>
      <div v-else class="flex gap-2">
        <button
          v-if="canLocate"
          type="button"
          class="btn-secondary min-h-11"
          :disabled="locating"
          data-test="setup-locate"
          @click="locate"
        >
          {{ $t(locating ? 'setup.about.locating' : 'setup.about.locate') }}
        </button>
        <button
          type="button"
          class="btn-secondary min-h-11"
          data-test="setup-map"
          @click="picking = true"
        >
          {{ $t('setup.about.map') }}
        </button>
      </div>
      <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">{{ $t('setup.about.placeHint') }}</p>
      <div class="mt-4 space-y-3"><MapSettings /></div>
    </fieldset>
    <p v-if="problem" class="text-sm text-amber-700 dark:text-amber-400" role="alert">
      {{ problem }}
    </p>
    <div class="flex justify-end gap-2">
      <!-- The button to skip -->
      <slot />
      <button
        type="submit"
        class="btn-primary min-h-11"
        :disabled="!name.trim() || born === null || saving"
        data-test="setup-about-save"
      >
        {{ $t('setup.next') }}
      </button>
    </div>
  </form>
  <LocationPickerModal
    v-if="picking"
    :initial-location="home"
    :title="$t('setup.about.place')"
    :confirm-label="$t('location.places.save')"
    :show-saved-places="false"
    :allow-remove="false"
    @close="picking = false"
    @select="pick"
  />
</template>

<script setup lang="ts">
import { defineAsyncComponent, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { MapPinIcon } from '@heroicons/vue/24/outline'
import { useConfigStore } from '@/stores/config'
import { usePagesStore } from '@/stores/pages'
import type { EntryLocation } from '@/types'
import { getDeviceLocation } from '@/utils/getDeviceLocation'
import MapSettings from './MapSettings.vue'
import PartialDateInput from './PartialDateInput.vue'

const LocationPickerModal = defineAsyncComponent(() => import('./LocationPickerModal.vue'))

const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()
const config = useConfigStore()
const pages = usePagesStore()

const canLocate = !!navigator.geolocation
const name = ref('')
/** null while it isn't valid */
const born = ref<string | null>('')
const home = ref<EntryLocation>()
const picking = ref(false)
const locating = ref(false)
const saving = ref(false)
const problem = ref('')

async function locate(): Promise<void> {
  locating.value = true
  problem.value = ''
  try {
    const { latitude, longitude, address, name } = await getDeviceLocation()
    home.value = { latitude, longitude, address, name }
  } catch (e) {
    console.warn('Failed to find the place', e)
    problem.value = t('setup.about.notFound')
  } finally {
    locating.value = false
  }
}

function pick(location: EntryLocation | null): void {
  picking.value = false
  problem.value = ''
  if (location) home.value = location
}

async function save(): Promise<void> {
  if (saving.value) return
  saving.value = true
  problem.value = ''
  try {
    await pages.ensureLoaded()
    // An own page can have come up meanwhile, which stays as it is
    if (!pages.me) {
      await pages.create({
        kind: 'person',
        title: name.value.trim(),
        content: '',
        self: true,
        born: born.value || undefined,
      })
    }
    if (home.value) await config.addSavedPlace(t('location.places.defaultHome'), home.value)
    emit('done')
  } catch (e) {
    console.error('Failed to save the own page', e)
    problem.value = t('pages.failedToSave')
  } finally {
    saving.value = false
  }
}
</script>
