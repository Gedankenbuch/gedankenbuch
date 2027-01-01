<template>
  <BaseModal :title="$t('life.chapterList')" max-width="max-w-lg" @close="emit('close')">
    <div class="p-6 space-y-4">
      <label class="flex items-center gap-3 min-h-11">
        <input v-model="shown" type="checkbox" class="size-5 shrink-0" data-test="chapters-shown" />
        <span class="font-medium">{{ $t('life.showChapters') }}</span>
      </label>
      <ul
        class="border-t border-gray-200 dark:border-gray-700 pt-2"
        :class="{ 'opacity-50': !shown }"
      >
        <li v-for="c in chapters" :key="c.id">
          <label class="flex items-center gap-3 min-h-11">
            <input
              type="checkbox"
              class="size-5 shrink-0"
              :checked="c.chapter"
              :disabled="!shown || readOnly || saving.has(c.id)"
              data-test="chapter-shown"
              @change="choose(c, ($event.target as HTMLInputElement).checked)"
            />
            <span
              class="w-[3px] bg-current h-4 shrink-0 rounded-full"
              :class="colors.get(c.id)"
            ></span>
            <span class="min-w-0 flex-1 break-words">{{ c.title || $t('common.untitled') }}</span>
            <span class="shrink-0 text-sm text-gray-600 dark:text-gray-400">{{ years(c) }}</span>
          </label>
        </li>
      </ul>
      <p v-if="failed" class="text-sm text-red-600 dark:text-red-400" role="alert">
        {{ $t('pages.failedToSave') }}
      </p>
      <p
        v-if="shown && withoutRoom.length"
        class="text-sm text-amber-700 dark:text-amber-400"
        data-test="chapters-without-room"
      >
        {{ $t('life.noRoom', { n: max, names }) }}
      </p>
      <p class="text-xs text-gray-500 dark:text-gray-400">{{ $t('life.chapterListHint') }}</p>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePagesStore } from '@/stores/pages'
import { chapterChoice } from '@/utils/lifeChapters'
import type { LifeEvent } from '@/utils/lifeEvents'
import BaseModal from './BaseModal.vue'

/**
 * Chooses the chapters of the life view. Whether any are shown is up to this
 * device; which ones is kept with the collections, as on their edit page.
 */
const props = defineProps<{
  chapters: LifeEvent[]
  /** Chosen ones that no lane was left for */
  withoutRoom: LifeEvent[]
  /** How many fit side by side */
  max: number
  colors: Map<string, string>
  readOnly?: boolean
}>()
const shown = defineModel<boolean>('shown', { required: true })
const emit = defineEmits<{ (e: 'close'): void }>()

const { t } = useI18n()
const pagesStore = usePagesStore()

const names = computed(() =>
  props.withoutRoom.map((c) => c.title || t('common.untitled')).join(', '),
)

function years({ start, to, ongoing }: LifeEvent): string {
  if (ongoing) return t('life.since', { date: start.year })
  const last = Math.floor(to / 10000)
  return last === start.year ? String(last) : `${start.year}–${last}`
}

const saving = ref(new Set<string>())
const failed = ref(false)
async function choose(chapter: LifeEvent, on: boolean): Promise<void> {
  saving.value.add(chapter.id)
  failed.value = false
  try {
    await pagesStore.update(chapter.id, { chapter: chapterChoice(on, !!chapter.long) })
  } catch (e) {
    console.error('Failed to change a chapter', e)
    failed.value = true
  } finally {
    saving.value.delete(chapter.id)
  }
}
</script>
