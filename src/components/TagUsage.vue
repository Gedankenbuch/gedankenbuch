<template>
  <section v-if="tagged.size || failed" class="space-y-4" data-test="tag-usage">
    <h2
      class="text-center text-sm font-medium text-gray-600 dark:text-gray-400 uppercase tracking-widest"
    >
      {{ $t('stats.tags') }}
    </h2>
    <p v-if="failed" class="text-center text-sm text-red-600 dark:text-red-400" role="alert">
      {{ $t('stats.tagsFailed') }}
    </p>
    <template v-else>
      <div
        v-if="year"
        class="flex rounded-lg p-0.5 bg-gray-200 dark:bg-gray-800"
        role="group"
        :aria-label="$t('stats.tagsPeriod')"
      >
        <button
          v-for="all in [true, false]"
          :key="String(all)"
          type="button"
          class="flex-1 min-h-11 rounded-md transition-colors"
          :class="
            all === wholeDiary
              ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
              : 'text-gray-900 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-700'
          "
          :aria-pressed="all === wholeDiary"
          :data-test="all ? 'tags-all-years' : 'tags-year'"
          @click="wholeDiary = all"
        >
          {{ all ? $t('stats.allYears') : year }}
        </button>
      </div>

      <p v-if="!uses.length" class="text-center text-gray-600 dark:text-gray-400">
        {{ $t('stats.noTags') }}
      </p>
      <ul v-else>
        <li v-for="{ tag, count, total, page } in shown" :key="tag">
          <button
            v-if="page"
            type="button"
            class="block w-full rounded text-left"
            :title="fullTag(tag)"
            data-test="tag-use"
            @click="router.push(pageRoute(page._id))"
          >
            <TagUsageRow :tag="tag" :kind="page.kind" :count="count" :most="uses[0].count" />
          </button>
          <TagMenu
            v-else
            :tag="tag"
            :entries="total"
            :disabled="!!removing"
            data-test="tag-use"
            @show="showTagged(tag)"
            @remove="remove(tag)"
            @rename="openTagDialog('rename', tag)"
            @collect="openTagDialog('collect', tag)"
          >
            <TagUsageRow
              :tag="tag"
              :count="count"
              :most="uses[0].count"
              :class="{ 'opacity-50': removing?.tag === tag }"
            />
          </TagMenu>
        </li>
      </ul>
      <p v-if="removing" class="text-center text-sm" role="status">
        {{ $t('tags.removing', removing) }}
      </p>
      <p
        v-else-if="removeFailed"
        class="text-center text-sm text-red-600 dark:text-red-400"
        role="alert"
      >
        {{ $t('tags.removeFailed') }}
      </p>
      <div class="flex flex-wrap justify-center gap-2">
        <button
          v-if="uses.length > SHORT && !onlyOnce"
          type="button"
          class="btn-secondary min-h-11"
          data-test="tags-show-all"
          @click="showAll = !showAll"
        >
          {{ showAll ? $t('stats.fewerTags') : $t('stats.allTags', { n: uses.length }) }}
        </button>
        <!-- Often typos and leftovers, at the end of a long list -->
        <button
          v-if="onlyOnce || (usedOnce.length && uses.length > SHORT)"
          type="button"
          class="btn-secondary min-h-11"
          data-test="tags-used-once"
          @click="onlyOnce = !onlyOnce"
        >
          {{
            onlyOnce
              ? $t('stats.mostUsedTags')
              : $t('stats.tagsUsedOnce', { n: usedOnce.length })
          }}
        </button>
      </div>
    </template>
    <RenameTagModal
      v-if="tagDialog?.action === 'rename'"
      :tag="tagDialog.tag"
      :count="tagDialog.count"
      @close="closeDialog"
    />
    <NewPageModal
      v-if="tagDialog?.action === 'collect'"
      :initial-tag="tagDialog.tag"
      :tag-counts="new Map([[tagDialog.tag, tagDialog.count]])"
      @close="tagDialog = null"
      @created="tagDialog = null"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useShowTagged } from '@/composables/useShowTagged'
import { useTagDialog } from '@/composables/useTagDialog'
import { useTagLabel } from '@/composables/useTagLabel'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { usePagesStore, type EntryRef } from '@/stores/pages'
import { pageRoute } from '@/utils/pageRoute'
import NewPageModal from './NewPageModal.vue'
import RenameTagModal from './RenameTagModal.vue'
import TagMenu from './TagMenu.vue'
import TagUsageRow from './TagUsageRow.vue'

/** How many entries have each tag, in the whole diary or in one year. */
const props = defineProps<{ year: number | null }>()

/** Tags listed before asking for all of them */
const SHORT = 10

const router = useRouter()
const { locale } = useI18n()
const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const pagesStore = usePagesStore()
const { fullTag } = useTagLabel()

const tagged = ref(new Map<string, EntryRef[]>())
const failed = ref(false)
const wholeDiary = ref(true)
const showAll = ref(false)
const onlyOnce = ref(false)

let latest = 0
async function load() {
  const run = ++latest
  try {
    // The collections say which tags are hidden, so they must be known first
    await Promise.all([entriesStore.loadAllTags(), pagesStore.ensureLoaded()])
    const found = await pagesStore.entriesByTag(entriesStore.allTags)
    if (run !== latest) return
    tagged.value = found
    failed.value = false
  } catch (e) {
    console.error('Failed to load the use of tags', e)
    if (run === latest) failed.value = true
  }
}
// Encrypted tags can be read once the diary is unlocked
watch(() => lockStore.keyring, load, { immediate: true })

const uses = computed(() => {
  // Hidden entries and collections tell nothing while they are locked
  const isShown = (item?: { restricted?: boolean }) =>
    !item?.restricted || lockStore.entriesUnlocked
  // The timestamps from entriesByTag are already in the entry's own local time
  const isCounted = (e: EntryRef) =>
    isShown(e) && (wholeDiary.value || new Date(e.timestamp).getFullYear() === props.year)
  return [...tagged.value]
    .filter(([tag]) => isShown(pagesStore.byTag.get(tag)))
    .map(([tag, entries]) => ({
      tag,
      count: entries.filter(isCounted).length,
      /** In all years, also on hidden entries */
      total: entries.length,
      page: pagesStore.byTag.get(tag),
    }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, locale.value))
})
/** Tags that only one entry has */
const usedOnce = computed(() => uses.value.filter(({ total }) => total === 1))
// The last of them may just have been removed
watch(usedOnce, (once) => {
  if (!once.length) onlyOnce.value = false
})
const shown = computed(() => {
  if (onlyOnce.value) return usedOnce.value
  return showAll.value ? uses.value : uses.value.slice(0, SHORT)
})

const showTagged = useShowTagged()
const { tagDialog, openTagDialog } = useTagDialog()
function closeDialog(): void {
  tagDialog.value = null
  void load()
}

const removing = ref<{ tag: string; done: number; total: number } | null>(null)
const removeFailed = ref(false)
/** Takes the tag off all of its entries. */
async function remove(tag: string): Promise<void> {
  if (removing.value) return
  removing.value = { tag, done: 0, total: tagged.value.get(tag)?.length ?? 0 }
  removeFailed.value = false
  try {
    await pagesStore.removeTag(tag, (done, total) => (removing.value = { tag, done, total }))
  } catch (e) {
    console.error('Failed to remove a tag', e)
    removeFailed.value = true
  }
  await load()
  removing.value = null
}
</script>
