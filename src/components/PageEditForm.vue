<template>
  <div class="space-y-5" data-test="page-form">
    <!-- The text editor puts its word count, Cancel and Save here -->
    <div
      id="page-editor-controls"
      class="hidden md:flex justify-end sticky top-0 z-30 py-3 bg-[var(--color-background-soft)]"
    ></div>

    <label class="block">
      <span class="block text-sm font-medium mb-1">{{ $t('pages.name') }}</span>
      <input v-model="form.title" class="input-field !text-lg" data-test="edit-title" />
    </label>

    <div v-if="page.tag" data-test="page-tag-rule">
      <span class="block text-sm font-medium mb-1">{{ $t('pages.tag') }}</span>
      <p>#{{ page.tag }}</p>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
        {{ $t('pages.tagRule', { tag: page.tag }) }}
      </p>
    </div>

    <div>
      <span class="block text-sm font-medium mb-1">{{ $t('pages.kind') }}</span>
      <PageKindPicker v-model="form.kind" />
    </div>

    <GroupInput
      v-if="canHaveGroup(form.kind) && !isKeeper"
      v-model="group"
      :kind="form.kind"
      :names="groups"
    />

    <div v-if="form.kind === 'person'" class="flex flex-wrap gap-x-8 gap-y-4">
      <PartialDateInput v-model="born" :label="$t('pages.born')" data-test="page-born" />
      <PartialDateInput v-model="died" :label="$t('pages.diedOptional')" data-test="page-died" />
    </div>

    <label v-if="form.kind === 'person'" class="flex items-start gap-3">
      <input v-model="isMe" type="checkbox" class="mt-1 size-5 shrink-0" data-test="page-self" />
      <span>
        <span class="block text-sm font-medium">{{ $t('pages.self') }}</span>
        <span class="block mt-1 text-xs text-gray-500 dark:text-gray-400">
          {{
            otherMe
              ? $t('pages.selfMoves', { name: otherMe.title || $t('common.untitled') })
              : $t('pages.selfHint')
          }}
        </span>
      </span>
    </label>

    <div v-if="canHavePeriod" data-test="page-period">
      <div class="flex flex-wrap gap-x-8 gap-y-4">
        <div>
          <PartialDateInput v-model="start" :label="$t('pages.periodStart')" />
          <button
            v-if="offered.start"
            type="button"
            class="tap-target mt-1"
            data-test="period-start-from-entries"
            @click="start = offered.start"
          >
            <span class="px-2 py-0.5 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-xs text-gray-700 dark:text-gray-200">{{ $t('pages.useFirstEntry', { date: formatPartialDate(offered.start, locale) }) }}</span>
          </button>
        </div>
        <div v-if="!ongoing">
          <PartialDateInput v-model="end" :label="$t('pages.periodEnd')" />
          <button
            v-if="offered.end"
            type="button"
            class="tap-target mt-1"
            data-test="period-end-from-entries"
            @click="end = offered.end"
          >
            <span class="px-2 py-0.5 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-xs text-gray-700 dark:text-gray-200">{{ $t('pages.useLastEntry', { date: formatPartialDate(offered.end, locale) }) }}</span>
          </button>
        </div>
      </div>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
        {{ $t(periodHint) }}
      </p>
      <div v-if="start" class="mt-3 space-y-3">
        <label class="flex items-start gap-3">
          <input
            v-model="ongoing"
            type="checkbox"
            class="mt-0.5 size-5 shrink-0"
            data-test="page-ongoing"
          />
          <span class="text-sm font-medium">{{ $t('pages.ongoing') }}</span>
        </label>
        <label class="flex items-start gap-3">
          <input
            v-model="showsChapter"
            type="checkbox"
            class="mt-0.5 size-5 shrink-0"
            data-test="page-chapter"
          />
          <span>
            <span class="block text-sm font-medium">{{ $t('pages.chapter') }}</span>
            <span class="block mt-1 text-xs text-gray-500 dark:text-gray-400">
              {{ $t('pages.chapterHint') }}
            </span>
          </span>
        </label>
      </div>
    </div>

    <template v-if="!isKeeper">
      <PagePicker
        v-model="partOf"
        :label="$t('pages.partOf')"
        :hint="$t('pages.partOfHint')"
        :without="notAround"
        data-test="page-part-of"
      />
      <PagePicker
        v-model="pagesIn"
        :label="$t('pages.contains')"
        :hint="$t('pages.containsHint')"
        :without="notInside"
        data-test="page-contains"
      />
    </template>

    <div>
      <span class="block text-sm font-medium mb-1">{{ $t('pages.details') }}</span>
      <div v-for="(detail, i) in form.details" :key="i" class="flex items-start gap-2 mb-2">
        <input
          v-model="detail.label"
          class="input-field !w-2/5 md:!w-1/3"
          :placeholder="$t('pages.detailLabel')"
          :aria-label="$t('pages.detailLabel')"
          data-test="detail-label"
        />
        <textarea
          :ref="(el) => (valueInputs[i] = el as HTMLTextAreaElement | null)"
          v-model="detail.value"
          rows="1"
          class="input-field detail-value"
          :placeholder="$t('pages.detailValue')"
          :aria-label="$t('pages.detailValue')"
          data-test="detail-value"
        ></textarea>
        <button
          type="button"
          class="tap-target p-2 text-gray-500 dark:text-gray-400"
          :aria-label="$t('pages.removeDetail')"
          :title="$t('pages.removeDetail')"
          @click="form.details.splice(i, 1)"
        >
          <XMarkIcon />
        </button>
      </div>
      <div class="flex flex-wrap gap-x-4 gap-y-1">
        <button
          v-for="label in suggestions"
          :key="label"
          type="button"
          class="tap-target text-sm text-text-light hover:text-gray-900 dark:hover:text-gray-100"
          data-test="detail-suggestion"
          @click="addDetail(label)"
        >
          + {{ label }}
        </button>
        <button
          type="button"
          class="tap-target text-sm text-text-light hover:text-gray-900 dark:hover:text-gray-100"
          data-test="detail-add"
          @click="addDetail('')"
        >
          + {{ $t('pages.addDetail') }}
        </button>
      </div>
    </div>

    <div>
      <span class="block text-sm font-medium mb-1">{{ $t('pages.description') }}</span>
      <div
        class="diary-font prose dark:prose-invert max-w-none rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2"
      >
        <EntryEditor
          v-if="ready"
          ref="editor"
          v-model="form.content"
          v-model:json-value="form.contentJSON"
          :entry-id="page._id"
          controls-target="#page-editor-controls"
          :placeholder="$t('pages.descriptionPlaceholder')"
          @done="save"
          @cancel="cancel"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { useDialogStore } from '@/stores/dialog'
import { useDraftsStore, type EntryDraft } from '@/stores/drafts'
import { usePagesStore } from '@/stores/pages'
import type { Page, PageBody } from '@/types/page'
import { confirmDiscard, editSession } from '@/utils/editSession'
import { chapterChoice } from '@/utils/lifeChapters'
import { hasPeriod, toPeriod } from '@/utils/lifeEvents'
import { localDateKey } from '@/utils/localDate'
import { canHaveGroup, groupCalled } from '@/utils/pageGroups'
import { formatPartialDate, isValidPeriod, parsePartialDate } from '@/utils/partialDate'
import EntryEditor from './EntryEditor.vue'
import GroupInput from './GroupInput.vue'
import PageKindPicker from './PageKindPicker.vue'
import PagePicker from './PagePicker.vue'
import PartialDateInput from './PartialDateInput.vue'

const props = defineProps<{
  page: Page
  /** Unsaved edits from before the diary locked */
  draft?: EntryDraft | null
  /** Times of its first and last entry, to offer them as its period */
  span?: [number, number] | null
}>()
const emit = defineEmits<{ (e: 'close'): void }>()

const { t, tm, rt, locale } = useI18n()
const dialog = useDialogStore()
const drafts = useDraftsStore()
const pagesStore = usePagesStore()

/** The fields this form edits. */
function fieldsOf(page: Partial<PageBody>) {
  return {
    title: page.title ?? '',
    kind: page.kind ?? 'other',
    details: (page.details ?? []).map((d) => ({ ...d })),
  }
}

// What the form started from: only fields that differ from it are saved, so
// a change made on another device meanwhile isn't undone
const original = {
  ...fieldsOf(props.page),
  born: props.page.born ?? '',
  died: props.page.died ?? '',
  self: pagesStore.me?._id === props.page._id,
  start: props.page.start ?? '',
  end: props.page.end ?? '',
  ongoing: !!props.page.ongoing,
  partOf: props.page.partOf ?? [],
  group: props.page.group ?? '',
  // Also hidden ones, so saving doesn't take them out
  pagesIn: pagesStore.pages.filter((p) => p.partOf?.includes(props.page._id)).map((p) => p._id),
}

const form = ref({
  ...fieldsOf({
    ...props.page,
    title: props.draft?.title ?? props.page.title,
    ...props.draft?.page,
  }),
  content: props.draft?.content ?? props.page.content,
  contentJSON:
    props.draft?.content !== undefined ? props.draft.contentJSON : props.page.contentJSON,
})
const born = ref<string | null>(props.draft?.page?.born ?? original.born)
const died = ref<string | null>(props.draft?.page?.died ?? original.died)
const isMe = ref(props.draft?.page?.self ?? original.self)
const otherMe = computed(() => (pagesStore.me?._id === props.page._id ? undefined : pagesStore.me))
const start = ref<string | null>(props.draft?.page?.start ?? original.start)
const end = ref<string | null>(props.draft?.page?.end ?? original.end)

const partOf = ref(props.draft?.page?.partOf ?? original.partOf)
const pagesIn = ref(props.draft?.pagesIn ?? original.pagesIn)
/** The own page of the diary's keeper is about everything already */
const isKeeper = computed(() => form.value.kind === 'person' && isMe.value)
const keeper = computed(() => (pagesStore.me ? [pagesStore.me._id] : []))
// Nothing can be inside itself, not even by way of others
const notAround = computed(
  () => new Set([...keeper.value, ...pagesStore.idsWithin([props.page._id, ...pagesIn.value])]),
)
const notInside = computed(
  () => new Set([...keeper.value, ...pagesStore.idsAround([props.page._id, ...partOf.value])]),
)
const isSameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id))

const group = ref(props.draft?.page?.group ?? original.group)
const groups = computed(() => pagesStore.groupsOf(form.value.kind, locale.value, props.page._id))
// Each kind has its own groups
watch(
  () => form.value.kind,
  (kind) => (group.value = kind === original.kind ? original.group : ''),
)

// Its controls need #page-editor-controls to be on the page
const ready = ref(false)
const editor = useTemplateRef<InstanceType<typeof EntryEditor>>('editor')

const isPerson = computed(() => form.value.kind === 'person')

const ongoing = ref(props.draft?.page?.ongoing ?? original.ongoing)
/** A person's period is the time with the diary's keeper, who has none with themselves */
const canHavePeriod = computed(() => hasPeriod(form.value.kind) && !(isPerson.value && isMe.value))
const periodHint = computed(() => {
  if (isPerson.value) return 'pages.periodPersonHint'
  return form.value.kind === 'journey' ? 'pages.periodJourneyHint' : 'pages.periodHint'
})
/** Days of the first and last entry, for a start and an end that are still empty */
const offered = computed(() => {
  const [first, last] = (props.span ?? []).map(localDateKey)
  const to = ongoing.value ? '' : (end.value ?? '')
  return {
    start: first && start.value === '' && isValidPeriod(first, to) ? first : undefined,
    end: last && end.value === '' && isValidPeriod(start.value ?? '', last) ? last : undefined,
  }
})
/** The choice made here, or undefined to go by the length of the period */
const chapter = ref(props.draft?.page ? props.draft.page.chapter : props.page.chapter)
const isLong = computed(
  () =>
    !!toPeriod({
      ...props.page,
      kind: form.value.kind,
      start: start.value || undefined,
      end: (!ongoing.value && end.value) || undefined,
      ongoing: ongoing.value,
    })?.long,
)
const showsChapter = computed({
  get: () => chapter.value ?? isLong.value,
  set: (on) => (chapter.value = chapterChoice(on, isLong.value)),
})

/** Details that say something; a line without text is left out. */
const filledDetails = () =>
  form.value.details
    .map((d) => ({ label: d.label.trim(), value: d.value.trim() }))
    .filter((d) => d.value)

function changedFields(): Partial<PageBody> {
  const changes: Partial<PageBody> = {}
  const title = form.value.title.trim()
  if (title !== original.title) changes.title = title
  if (form.value.kind !== original.kind) changes.kind = form.value.kind
  if (isPerson.value && born.value !== null && born.value !== original.born) {
    changes.born = born.value || undefined
  }
  if (isPerson.value && died.value !== null && died.value !== original.died) {
    changes.died = died.value || undefined
  }
  if (isPerson.value && isMe.value !== original.self) changes.self = isMe.value || undefined
  if (canHavePeriod.value) {
    if (start.value !== null && start.value !== original.start) {
      changes.start = start.value || undefined
    }
    const isOngoing = ongoing.value && !!start.value
    const newEnd = isOngoing ? '' : end.value
    if (newEnd !== null && newEnd !== original.end) changes.end = newEnd || undefined
    if (isOngoing !== original.ongoing) changes.ongoing = isOngoing || undefined
    if (chapter.value !== props.page.chapter) changes.chapter = chapter.value
  }
  if (!isSameList(partOf.value, original.partOf)) {
    changes.partOf = partOf.value.length ? partOf.value : undefined
  }
  if (group.value.trim() !== original.group) {
    changes.group = groupCalled(group.value, groups.value) || undefined
  }
  const details = filledDetails()
  if (JSON.stringify(details) !== JSON.stringify(original.details)) changes.details = details
  return changes
}

const isTextDirty = () => !!props.draft?.content || !!editor.value?.getDraft()?.dirty
const isDirty = () =>
  isTextDirty() ||
  Object.keys(changedFields()).length > 0 ||
  !isSameList(pagesIn.value, original.pagesIn)

function currentDraft(): Omit<EntryDraft, 'savedAt'> | null {
  if (!isDirty()) return null
  const draft: Omit<EntryDraft, 'savedAt'> = {
    entryId: props.page._id,
    title: form.value.title,
    page: {
      kind: form.value.kind,
      details: form.value.details.map((d) => ({ ...d })),
      born: born.value ?? undefined,
      died: died.value ?? undefined,
      self: isMe.value,
      start: start.value ?? undefined,
      end: end.value ?? undefined,
      ongoing: ongoing.value,
      chapter: chapter.value,
      partOf: partOf.value,
      group: group.value,
    },
    pagesIn: pagesIn.value,
  }
  const text = editor.value?.getDraft()
  if (text && isTextDirty()) {
    draft.content = text.html
    draft.contentJSON = text.json
  }
  return draft
}

const unregisterDraft = drafts.register(props.page._id, currentDraft)
watch(
  [form, born, died, isMe, start, end, ongoing, chapter, partOf, pagesIn, group],
  () => drafts.touch(),
  { deep: true },
)
editSession.start({ entryId: props.page._id, isDirty, close: () => emit('close') })
onBeforeUnmount(() => {
  unregisterDraft()
  editSession.end(props.page._id)
})
onMounted(() => (ready.value = true))

async function cancel(): Promise<void> {
  if (isDirty() && !(await confirmDiscard())) return
  emit('close')
}

let saving = false
/** Runs after the editor has put its text into the form. */
async function save(): Promise<void> {
  if (saving) return
  if (isPerson.value && born.value === null) {
    dialog.alert(t('pages.dateInvalid'), t('pages.born'))
    return
  }
  if (isPerson.value && died.value === null) {
    dialog.alert(t('pages.dateInvalid'), t('pages.died'))
    return
  }
  // Without both years there is nothing to compare
  const hasYear = (date: string | null) => parsePartialDate(date ?? '')?.year !== undefined
  if (
    isPerson.value &&
    hasYear(born.value) &&
    hasYear(died.value) &&
    !isValidPeriod(born.value!, died.value!)
  ) {
    dialog.alert(t('pages.diedBeforeBorn'), t('pages.died'))
    return
  }
  if (
    canHavePeriod.value &&
    (start.value === null ||
      (!ongoing.value && end.value === null) ||
      !isValidPeriod(start.value, ongoing.value ? '' : end.value!))
  ) {
    dialog.alert(t('pages.periodInvalid'), t('pages.period'))
    return
  }
  const changes = changedFields()
  if (isTextDirty()) {
    changes.content = form.value.content
    changes.contentJSON = form.value.contentJSON
  }
  saving = true
  try {
    if (Object.keys(changes).length) await pagesStore.update(props.page._id, changes)
    if (!isSameList(pagesIn.value, original.pagesIn)) {
      await pagesStore.setPagesIn(props.page._id, pagesIn.value)
    }
    emit('close')
  } catch (e) {
    console.error('Failed to save page', e)
    dialog.alert(t('pages.failedToSave'))
  } finally {
    saving = false
  }
}

const suggestions = computed(() => {
  const labels = tm(`pages.suggestions.${form.value.kind}`) as unknown
  if (!Array.isArray(labels)) return []
  const used = new Set(form.value.details.map((d) => d.label))
  return labels.map((l) => rt(l)).filter((l) => !used.has(l))
})

const valueInputs = ref<(HTMLTextAreaElement | null)[]>([])
async function addDetail(label: string): Promise<void> {
  form.value.details.push({ label, value: '' })
  await nextTick()
  const input = valueInputs.value[form.value.details.length - 1]
  if (label) input?.focus()
  else (input?.previousElementSibling as HTMLElement | null)?.focus()
}
</script>

<style scoped>
.detail-value {
  field-sizing: content;
}
</style>
