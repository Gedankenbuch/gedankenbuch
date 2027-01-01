<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import DocsLink from '@/components/DocsLink.vue'
import { ImmichError, normalizeImmichUrl, testImmich } from '@/services/immich'
import { useConfigStore } from '@/stores/config'
import { useLockStore } from '@/stores/lock'

const { t } = useI18n()
const lock = useLockStore()
const config = useConfigStore()

const url = ref('')
const apiKey = ref('')
const testing = ref(false)
const error = ref('')
const version = ref('')
const pictures = ref<{ id: string; fileName: string; src: string }[]>([])

const appOrigin = window.location.origin
const canTest = computed(
  () => !!lock.encryptionKey && !testing.value && !!url.value.trim() && !!apiKey.value.trim(),
)

function clearResult(): void {
  error.value = ''
  version.value = ''
  pictures.value.forEach((p) => URL.revokeObjectURL(p.src))
  pictures.value = []
}

const immichFirst = computed({
  get: () => config.immichFirst,
  set: (first: boolean) => void config.saveImmichFirst(first),
})

const immichSuggest = computed({
  get: () => config.immichSuggest,
  set: (suggest: boolean) => void config.saveImmichSuggest(suggest),
})

let unmounted = false

onMounted(() => {
  const auth = config.immichAuth
  if (!auth) return
  url.value = auth.url
  apiKey.value = auth.apiKey
})

onUnmounted(() => {
  unmounted = true
  clearResult()
})

// Like sync, Immich is only contacted when asked to, never while typing.
async function saveAndTest(): Promise<void> {
  if (!canTest.value || !lock.encryptionKey) return
  clearResult()
  testing.value = true
  try {
    const auth = { url: normalizeImmichUrl(url.value), apiKey: apiKey.value.trim() }
    url.value = auth.url
    await config.saveImmichAuth(auth)
    const result = await testImmich(auth)
    if (unmounted) return
    version.value = result.version
    pictures.value = result.thumbnails.map(({ photo, image }) => ({
      ...photo,
      src: URL.createObjectURL(image),
    }))
  } catch (e) {
    if (e instanceof ImmichError) {
      error.value = t(`immich.problems.${e.problem}`, { origin: appOrigin, status: e.status ?? '' })
    } else {
      console.error('Immich test failed', e)
      error.value = t('immich.problems.unknown')
    }
  } finally {
    testing.value = false
  }
}

async function remove(): Promise<void> {
  await config.removeImmichAuth()
  url.value = ''
  apiKey.value = ''
  clearResult()
}
</script>

<template>
  <form class="space-y-4" data-test="immich-settings" @submit.prevent="saveAndTest">
    <div>
      <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">{{ $t('immich.title') }}</h3>
      <p class="text-sm text-gray-600 dark:text-gray-400 mt-1">{{ $t('immich.description') }}</p>
      <DocsLink page="immich" />
    </div>

    <div class="space-y-2">
      <label for="immich-url" class="block text-sm font-medium text-gray-900 dark:text-gray-100">{{
        $t('immich.url')
      }}</label>
      <input
        id="immich-url"
        v-model="url"
        type="text"
        inputmode="url"
        class="input-field"
        placeholder="https://immich.example.com"
        :disabled="!lock.hasPin || testing"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        data-bwignore
        data-1p-ignore
        data-lpignore="true"
        data-form-type="other"
      />
    </div>

    <div class="space-y-2">
      <label for="immich-key" class="block text-sm font-medium text-gray-900 dark:text-gray-100">{{
        $t('immich.apiKey')
      }}</label>
      <input
        id="immich-key"
        v-model="apiKey"
        type="text"
        class="input-field masked-input"
        :disabled="!lock.hasPin || testing"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        data-bwignore
        data-1p-ignore
        data-lpignore="true"
        data-form-type="other"
      />
      <p class="text-sm text-gray-500 dark:text-gray-400">{{ $t('immich.apiKeyHint') }}</p>
    </div>

    <p v-if="!lock.hasPin" class="text-sm text-amber-600 dark:text-amber-500">
      {{ $t('immich.pinRequired') }}
    </p>

    <div v-if="config.immichAuth" class="flex items-center justify-between gap-4">
      <div>
        <label
          for="immich-first"
          class="text-base font-medium text-gray-900 dark:text-gray-100 cursor-pointer"
          >{{ $t('immich.first') }}</label
        >
        <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{{ $t('immich.firstHint') }}</p>
      </div>
      <input
        id="immich-first"
        v-model="immichFirst"
        type="checkbox"
        class="toggle-checkbox shrink-0"
        data-test="immich-first"
      />
    </div>

    <div v-if="config.immichAuth" class="flex items-center justify-between gap-4">
      <div>
        <label
          for="immich-suggest"
          class="text-base font-medium text-gray-900 dark:text-gray-100 cursor-pointer"
          >{{ $t('immich.suggest') }}</label
        >
        <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
          {{ $t('immich.suggestHint') }}
        </p>
      </div>
      <input
        id="immich-suggest"
        v-model="immichSuggest"
        type="checkbox"
        class="toggle-checkbox shrink-0"
        data-test="immich-suggest"
      />
    </div>

    <div class="flex flex-wrap gap-3">
      <button type="submit" class="btn-primary" :disabled="!canTest" data-test="immich-test">
        {{ testing ? $t('immich.testing') : $t('immich.saveAndTest') }}
      </button>
      <button
        v-if="config.immichAuth"
        type="button"
        class="btn-secondary"
        :disabled="testing"
        data-test="immich-remove"
        @click="remove"
      >
        {{ $t('immich.remove') }}
      </button>
    </div>

    <div aria-live="polite">
      <p
        v-if="error"
        class="text-sm text-red-600 dark:text-red-400 break-words"
        data-test="immich-error"
      >
        {{ error }}
      </p>
      <div v-else-if="version" class="space-y-3" data-test="immich-ok">
        <p class="text-sm text-green-700 dark:text-green-400">
          {{ $t(pictures.length ? 'immich.works' : 'immich.worksEmpty', { version }) }}
        </p>
        <div v-if="pictures.length" class="grid grid-cols-4 gap-2">
          <img
            v-for="picture in pictures"
            :key="picture.id"
            :src="picture.src"
            :alt="picture.fileName"
            class="aspect-square w-full object-cover rounded-md"
          />
        </div>
      </div>
    </div>
  </form>
</template>
