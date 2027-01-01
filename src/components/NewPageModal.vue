<template>
  <BaseModal :title="$t('pages.new')" max-width="max-w-lg" @close="emit('close')">
    <form class="p-6 space-y-4" @submit.prevent="create">
      <PageKindPicker v-model="kind" />
      <label class="block">
        <span class="block text-sm font-medium mb-1">{{
          $t(isPerson ? 'pages.calledName' : 'pages.name')
        }}</span>
        <input ref="nameInput" v-model="name" class="input-field" data-test="page-name" />
      </label>
      <label v-if="usesPlace" class="block">
        <span class="block text-sm font-medium mb-1">{{ $t('pages.place') }}</span>
        <input
          v-model="place"
          class="input-field"
          autocomplete="off"
          :placeholder="$t('pages.placePlaceholder')"
          data-test="page-place"
        />
      </label>
      <div v-if="isJourney" data-test="page-period">
        <div class="flex flex-wrap gap-x-8 gap-y-4">
          <PartialDateInput
            v-model="start"
            :label="$t('pages.periodStart')"
            data-test="page-start"
          />
          <PartialDateInput v-model="end" :label="$t('pages.periodEnd')" data-test="page-end" />
        </div>
        <p v-if="isPeriodWrong" class="mt-1 text-xs text-red-600 dark:text-red-400" role="alert">
          {{ $t('pages.periodInvalid') }}
        </p>
        <p v-else class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {{ $t(initialTag ? 'pages.periodJourneyHint' : 'pages.periodNewHint') }}
        </p>
      </div>
      <p
        v-if="usesPlace"
        class="text-xs"
        :class="takenBy ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'"
        data-test="page-journey-tag"
      >
        <template v-if="tag">{{ $t('pages.readingTag', { tag: `#${tag}` }) }}</template>
        <template v-if="takenBy">
          · {{ $t('pages.tagTaken', { title: takenBy.title || $t('common.untitled') }) }}
        </template>
        <template v-else-if="matches">
          · {{ $t('pages.tagMatches', { n: matches }, matches) }}
        </template>
      </p>
      <div v-if="initialTag" data-test="page-initial-tag">
        <span class="block text-sm font-medium mb-1">{{ $t('pages.tag') }}</span>
        <p>#{{ initialTag }}</p>
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {{ $t('pages.tagMatches', { n: matches }, matches) }}
        </p>
      </div>
      <label v-else-if="!usesPlace" class="block">
        <span class="block text-sm font-medium mb-1">{{
          $t(isPerson ? 'pages.fullName' : 'pages.tag')
        }}</span>
        <input
          v-model="tagText"
          class="input-field"
          list="page-tag-options"
          autocomplete="off"
          data-test="page-tag"
        />
        <datalist id="page-tag-options">
          <option v-for="option in freeTags" :key="option" :value="option" />
        </datalist>
        <span
          class="block mt-1 text-xs"
          :class="takenBy ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'"
          data-test="page-tag-hint"
        >
          <template v-if="takenBy">{{
            $t('pages.tagTaken', { title: takenBy.title || $t('common.untitled') })
          }}</template>
          <template v-else-if="matches">{{
            $t('pages.tagMatches', { n: matches }, matches)
          }}</template>
          <template v-else>{{
            $t(isPerson ? 'pages.fullNameHint' : 'pages.tagHint')
          }}</template>
        </span>
      </label>
      <GroupInput v-if="canHaveGroup(kind)" v-model="group" :kind="kind" :names="groups" />
      <p v-if="failed" class="text-sm text-red-600 dark:text-red-400" role="alert">
        {{ $t('pages.failedToSave') }}
      </p>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" @click="emit('close')">
          {{ $t('common.cancel') }}
        </button>
        <button type="submit" class="btn-primary" :disabled="!canCreate" data-test="page-create">
          {{ $t('pages.create') }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePagesStore } from '@/stores/pages'
import type { Page, PageKind } from '@/types/page'
import { canHaveGroup, groupCalled } from '@/utils/pageGroups'
import { isValidPeriod, parsePartialDate } from '@/utils/partialDate'
import { freeTag, journeyTag } from '@/utils/tagConvention'
import { findTag } from '@/utils/tags'
import BaseModal from './BaseModal.vue'
import GroupInput from './GroupInput.vue'
import PageKindPicker from './PageKindPicker.vue'
import PartialDateInput from './PartialDateInput.vue'

const props = defineProps<{
  /** Existing tag to make the page for */
  initialTag?: string
  initialKind?: PageKind
  /** Number of entries of each tag that has any, in the order to offer them */
  tagCounts: Map<string, number>
}>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'created', page: Page): void }>()

const pagesStore = usePagesStore()
const { locale } = useI18n()

const kind = ref<string>(props.initialKind ?? 'journey')
const name = ref(props.initialTag ?? '')
const isPerson = computed(() => kind.value === 'person')
const isJourney = computed(() => kind.value === 'journey')
/** A journey's tag is made of the place and month, and its name can be anything */
const usesPlace = computed(() => isJourney.value && !props.initialTag)
const place = ref('')
const start = ref<string | null>('')
const end = ref<string | null>('')
/** Not while a date is still being entered, which its own field says */
const isPeriodWrong = computed(
  () => start.value !== null && end.value !== null && !isValidPeriod(start.value, end.value),
)
const canSavePeriod = computed(
  () =>
    !isJourney.value || (start.value !== null && end.value !== null && !isPeriodWrong.value),
)

// The tag follows the name until it is edited itself
const editedTag = ref<string | null>(null)
const placeTag = computed(() => {
  const date = parsePartialDate(start.value ?? undefined)
  const made = journeyTag(place.value.trim() || name.value, date?.year, date?.month)
  // A second journey there in the same month
  return date?.month ? freeTag(made, (t) => !!findTag(t, pagesStore.tags)) : made
})
const tagText = computed({
  // Only the diary's keeper knows the full name of a person
  get: () => editedTag.value ?? (isPerson.value ? '' : name.value),
  set: (v) => (editedTag.value = v),
})
const tag = computed(() => {
  if (props.initialTag) return props.initialTag
  const typed = usesPlace.value
    ? placeTag.value
    : tagText.value.trim() || (isPerson.value ? name.value.trim() : '')
  // "anna" is the existing tag "Anna"
  return findTag(typed, [...props.tagCounts.keys(), ...pagesStore.tags]) ?? typed
})

const group = ref('')
const groups = computed(() => pagesStore.groupsOf(kind.value, locale.value))
// Each kind has its own groups
watch(kind, () => (group.value = ''))

const freeTags = computed(() =>
  [...props.tagCounts.keys()].filter((t) => !pagesStore.byTag.has(t)),
)
const takenBy = computed(() => pagesStore.byTag.get(tag.value))
const matches = computed(() => props.tagCounts.get(tag.value) ?? 0)

const busy = ref(false)
const failed = ref(false)
const canCreate = computed(() => !busy.value && !!name.value.trim() && !!tag.value && !takenBy.value && canSavePeriod.value)

async function create(): Promise<void> {
  if (!canCreate.value) return
  const inGroup = canHaveGroup(kind.value) && groupCalled(group.value, groups.value)
  busy.value = true
  failed.value = false
  try {
    const page = await pagesStore.create({
      kind: kind.value,
      title: name.value.trim(),
      content: '',
      tag: tag.value,
      ...(isJourney.value && start.value && { start: start.value }),
      ...(isJourney.value && end.value && { end: end.value }),
      ...(inGroup && { group: inGroup }),
    })
    emit('created', page)
  } catch (e) {
    console.error('Failed to create page', e)
    failed.value = true
  } finally {
    busy.value = false
  }
}

const nameInput = useTemplateRef<HTMLInputElement>('nameInput')
onMounted(() => nameInput.value?.focus())
</script>
