<!-- The libraries in the app with their licenses, at the end of the credits in the documentation -->
<template>
  <div>
    <p
      v-if="failed"
      class="text-sm text-gray-600 dark:text-gray-400"
      data-test="libraries-failed"
    >
      {{ $t('credits.librariesFailed') }}
    </p>
    <template v-else-if="libraries.length">
      <p class="mb-3 text-sm text-gray-600 dark:text-gray-400">
        {{ $t('credits.librariesHint', { n: libraries.length }) }}
      </p>
      <ul class="divide-y divide-gray-100 dark:divide-gray-800">
        <li v-for="library in libraries" :key="`${library.name}@${library.version}`">
          <details data-test="library">
            <summary class="cursor-pointer py-3 text-sm text-gray-900 dark:text-gray-100">
              <span class="break-words">{{ library.name }}</span>
              <span class="ml-2 text-gray-500 dark:text-gray-400">{{ library.identifier }}</span>
            </summary>
            <div class="pb-4 text-xs text-gray-600 dark:text-gray-400">
              <a
                :href="`https://www.npmjs.com/package/${library.name}`"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-block py-1 underline underline-offset-2"
                >{{ $t('credits.version', { version: library.version }) }}</a
              >
              <pre v-if="library.text" class="mt-2 whitespace-pre-wrap break-words font-mono">{{
                library.text
              }}</pre>
            </div>
          </details>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

interface Library {
  name: string
  version: string
  identifier?: string
  text?: string
}

// Written by the build (scripts/licenses.ts), so it always matches what ships.
// The dev server doesn't have it.
const libraries = ref<Library[]>([])
const failed = ref(false)

onMounted(async () => {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}licenses.json`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    libraries.value = await response.json()
  } catch (e) {
    console.error('Failed to load the list of libraries', e)
    failed.value = true
  }
})
</script>
