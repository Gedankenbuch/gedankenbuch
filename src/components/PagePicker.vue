<template>
  <div>
    <label :for="id" class="block text-sm font-medium mb-1">{{ label }}</label>
    <ul v-if="chosen.length" class="flex flex-wrap gap-2 mb-2">
      <li
        v-for="page in chosen"
        :key="page._id"
        class="max-w-full flex items-center gap-1.5 pl-3 rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
        data-test="picked-page"
      >
        <PageKindIcon :kind="page.kind" class="shrink-0" />
        <span class="truncate">{{ nameOf(page) }}</span>
        <button
          type="button"
          class="tap-target p-2 shrink-0 text-gray-500 dark:text-gray-400"
          :aria-label="$t('pages.takeOut', { title: nameOf(page) })"
          :title="$t('pages.takeOut', { title: nameOf(page) })"
          @click="model = model.filter((other) => other !== page._id)"
        >
          <XMarkIcon />
        </button>
      </li>
    </ul>
    <select
      v-if="groups.length"
      :id="id"
      class="input-field"
      :aria-describedby="`${id}-hint`"
      @change="add"
    >
      <option value="">{{ $t('pages.chooseCollection') }}</option>
      <optgroup
        v-for="group in groups"
        :key="group.kind"
        :label="$t(`pages.kindsPlural.${group.kind}`)"
      >
        <option v-for="page in group.pages" :key="page._id" :value="page._id">
          {{ nameOf(page) }}
        </option>
      </optgroup>
    </select>
    <p :id="`${id}-hint`" class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ hint }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import { PAGE_KINDS, type Page } from '@/types/page'
import PageKindIcon from './PageKindIcon.vue'

const props = defineProps<{
  label: string
  hint: string
  /** Ids of collections that can't be chosen */
  without: Set<string>
}>()
/**
 * Ids of the chosen collections. Those that are hidden, or not on this device
 * yet, aren't shown but stay chosen.
 */
const model = defineModel<string[]>({ required: true })

const id = useId()
const { locale } = useI18n()
const lockStore = useLockStore()
const pagesStore = usePagesStore()

const known = computed(() =>
  pagesStore.pages
    .filter((p) => !p.restricted || lockStore.entriesUnlocked)
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b), locale.value)),
)
const chosen = computed(() => known.value.filter((p) => model.value.includes(p._id)))
const kindOf = (page: Page) => PAGE_KINDS.find((k) => k === page.kind) ?? 'other'
const groups = computed(() => {
  const free = known.value.filter((p) => !model.value.includes(p._id) && !props.without.has(p._id))
  return PAGE_KINDS.map((kind) => ({
    kind,
    pages: free.filter((p) => kindOf(p) === kind),
  })).filter((g) => g.pages.length)
})

/** The tag tells apart collections of the same name. */
function nameOf(page: Page): string {
  if (!page.title) return page.tag ?? ''
  const isShared = pagesStore.pages.some((p) => p !== page && p.title === page.title)
  return isShared && page.tag ? `${page.title} (#${page.tag})` : page.title
}

function add(event: Event): void {
  const select = event.target as HTMLSelectElement
  if (select.value) model.value = [...model.value, select.value]
  select.value = ''
}
</script>
