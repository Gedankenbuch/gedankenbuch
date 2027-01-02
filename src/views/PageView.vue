<template>
  <div class="px-4 py-6 pb-20">
    <RouterLink
      v-if="!inPeriod"
      :to="{ name: 'collections' }"
      class="tap-target mb-4 gap-1 text-sm text-text-light hover:text-gray-900 dark:hover:text-gray-100"
    >
      <ChevronLeftIcon />
      {{ $t('pages.back') }}
    </RouterLink>

    <p v-if="!page && !pagesStore.loaded" class="text-sm text-gray-500" role="status">
      {{ $t('common.loading') }}
    </p>
    <p v-else-if="!page" class="text-gray-500 dark:text-gray-400 italic" data-test="page-missing">
      {{ $t('pages.notFound') }}
    </p>

    <PageEditForm
      v-else-if="editing"
      :page="page"
      :draft="draft"
      :span="span"
      @close="stopEditing"
    />

    <article v-else class="diary-font space-y-6 [--page-bar:3.5rem]">
      <div
        v-if="page.cover && !isHidden && !inPeriod"
        class="h-56 md:h-80 rounded-xl overflow-hidden bg-gray-200 dark:bg-gray-700"
        data-test="page-cover"
      >
        <PageCover :page="page" />
      </div>

      <header v-if="!inPeriod" :class="{ '!mb-0': !isHidden && canHaveEntries }">
        <!-- The same row as above an entry: what it is on the left, icons on the right -->
        <div class="flex items-center justify-between gap-3">
          <p
            class="flex items-center gap-1.5 min-w-0 text-sm text-gray-500 dark:text-gray-400 break-words"
          >
            <PageKindIcon :kind="page.kind" class="shrink-0" />
            <LockedMark v-if="page.restricted" class="shrink-0 text-red-600 dark:text-red-400" />
            <span class="min-w-0">
              {{ $t(isMe ? 'pages.me' : `pages.kinds.${knownKind}`) }}
              <template v-if="page.tag">
                ·
                <span v-if="isHidden">#{{ page.tag }}</span>
                <button
                  v-else
                  type="button"
                  class="hover:underline"
                  :title="$t('pages.renameTag')"
                  data-test="page-tag-name"
                  @click="startRenaming()"
                >
                  #{{ page.tag }}
                </button>
              </template>
              <template v-if="!isHidden && parents.length">
                · {{ $t('pages.partOfShort') }}
                <template v-for="(parent, i) in parents" :key="parent._id"
                  ><template v-if="i">, </template
                  ><RouterLink
                    :to="pageRoute(parent._id)"
                    class="underline hover:text-gray-900 dark:hover:text-gray-100"
                    data-test="page-parent"
                    >{{ parent.title || parent.tag }}</RouterLink
                  ></template
                >
              </template>
            </span>
          </p>

          <div v-if="!isHidden" class="flex items-center gap-x-2 pointer-coarse:gap-x-0 shrink-0">
            <button
              type="button"
              class="tap-target text-text-light"
              :title="$t('common.edit')"
              :aria-label="$t('common.edit')"
              data-test="page-edit"
              @click="editing = true"
            >
              <PencilIcon />
            </button>
            <button
              type="button"
              class="tap-target text-text-light"
              :disabled="busy"
              :title="pictureLabel"
              :aria-label="pictureLabel"
              data-test="page-choose-picture"
              @click="immichFirst ? (showImmich = true) : choosePicture()"
            >
              <component :is="immichFirst ? ImmichIcon : PhotoIcon" />
            </button>
            <input
              ref="fileInput"
              type="file"
              accept="image/*"
              class="hidden"
              data-test="page-picture"
              @change="onPicture"
            />

            <div ref="menuRef" class="relative flex">
              <button
                type="button"
                class="tap-target text-text-light"
                :title="$t('common.moreOptions')"
                :aria-label="$t('common.moreOptions')"
                :aria-expanded="showMenu"
                data-test="page-more"
                @click="showMenu = !showMenu"
              >
                <EllipsisHorizontalIcon />
              </button>
              <div
                v-if="showMenu"
                class="absolute right-0 top-full mt-2 min-w-[220px] font-sans rounded-xl border border-gray-200 dark:border-gray-700 bg-[var(--color-background)] shadow-lg z-40 py-1"
                @click="showMenu = false"
              >
                <!-- One source of pictures has the icon, the other is here, as in entries -->
                <button
                  v-if="config.immichAuth"
                  type="button"
                  class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                  :disabled="busy"
                  data-test="page-other-picture"
                  @click="immichFirst ? choosePicture() : (showImmich = true)"
                >
                  <component :is="immichFirst ? PhotoIcon : ImmichIcon" class="w-4 h-4" />
                  {{ $t(otherPictureLabel) }}
                </button>
                <button
                  v-if="page.cover"
                  type="button"
                  class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                  :disabled="busy"
                  data-test="page-remove-picture"
                  @click="run(() => pagesStore.setCover(page!._id, null))"
                >
                  <PhotoIcon />
                  {{ $t('pages.removePicture') }}
                </button>
                <button
                  type="button"
                  class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                  :disabled="busy"
                  data-test="page-restrict"
                  @click="
                    run(() => pagesStore.update(page!._id, { restricted: !page!.restricted }))
                  "
                >
                  <component :is="page.restricted ? LockOpenIcon : LockClosedIcon" />
                  {{ $t(page.restricted ? 'pages.unrestrict' : 'pages.restrict') }}
                </button>
                <button
                  v-if="page.tag"
                  type="button"
                  class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                  data-test="page-rename-tag"
                  @click="startRenaming()"
                >
                  <TagIcon />
                  {{ $t('pages.renameTag') }}
                </button>
                <button
                  v-if="ownEntries.length"
                  type="button"
                  class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                  data-test="page-remove-entries"
                  @click="startRemoving"
                >
                  <MinusCircleIcon />
                  {{ $t('pages.removeEntries') }}
                </button>
                <button
                  type="button"
                  class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                  :disabled="busy"
                  data-test="page-delete"
                  @click="deletePage"
                >
                  <TrashIcon />
                  {{ $t('common.delete') }}
                </button>
              </div>
            </div>
          </div>
        </div>
        <!-- A click on the title or the text starts editing, as in entries -->
        <h1
          ref="titleElement"
          class="text-3xl font-bold leading-tight break-words text-gray-900 dark:text-gray-100"
          :class="{ 'cursor-text': !isHidden }"
          data-test="page-title"
          @click="editFromText"
        >
          {{ name }}
        </h1>
      </header>

      <!-- Sticks to the top, so the entries can be switched and added from
           anywhere. Once the title is out of sight, its name is here. It is as
           wide as an entry in full, which has a line beside it. -->
      <div
        v-if="!isHidden && canHaveEntries && !inPeriod"
        class="sticky top-0 z-[35] !mb-2 -mx-2.5 px-2.5 pt-[env(safe-area-inset-top)] bg-[var(--color-background-soft)] border-b"
        :class="titleGone ? 'border-gray-200 dark:border-gray-700' : 'border-transparent'"
        data-test="page-bar"
      >
        <div class="h-[var(--page-bar)] flex items-center justify-between gap-3">
          <button
            v-if="titleGone"
            type="button"
            class="min-w-0 truncate text-left text-lg text-gray-900 dark:text-gray-100"
            :title="$t('pages.toTop')"
            data-test="page-bar-name"
            @click="toTop"
          >
            {{ name }}
          </button>
          <p
            v-else
            class="min-w-0 text-sm leading-tight text-gray-500 dark:text-gray-400"
            data-test="page-span"
          >
            {{ summary }}
          </p>

          <button
            v-if="removing"
            type="button"
            class="btn-secondary !px-3 !py-1.5 shrink-0"
            data-test="page-remove-done"
            @click="removing = false"
          >
            {{ $t('pages.removeDone') }}
          </button>
          <div v-else class="flex items-center gap-x-2 pointer-coarse:gap-x-0 shrink-0">
            <EntryViewSwitch v-if="entries.length" :view="view" @choose="setView" />
            <button
              v-if="entries.length"
              type="button"
              class="tap-target"
              :class="entryViews?.selecting ? 'text-amber-600 dark:text-amber-400' : 'text-text-light'"
              :title="$t('selection.start')"
              :aria-label="$t('selection.start')"
              :aria-pressed="!!entryViews?.selecting"
              data-test="page-select-entries"
              @click="entryViews?.toggleSelecting()"
            >
              <CheckCircleIcon />
            </button>
            <button
              v-if="page.tag"
              type="button"
              class="tap-target text-text-light"
              :title="$t('pages.addEntries')"
              :aria-label="$t('pages.addEntries')"
              data-test="page-add-entries"
              @click="showAdd = true"
            >
              <PlusIcon />
            </button>
          </div>
        </div>
      </div>

      <div v-if="isHidden" class="py-8 text-center space-y-3" data-test="page-hidden">
        <p class="text-gray-500 dark:text-gray-400">{{ $t('pages.hidden') }}</p>
        <button type="button" class="btn-secondary" @click="showLocked">
          <LockOpenIcon class="mr-1.5" />
          {{ $t('pages.unlock') }}
        </button>
      </div>

      <template v-else>
        <div
          v-if="adjustment && !inPeriod && !removing"
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-gray-500 dark:text-gray-400"
          data-test="page-tag-hint"
        >
          <p class="min-w-0 break-words">
            {{
              isPerson
                ? $t('pages.tagNoFullName', { tag: page.tag })
                : $t('pages.tagClearer', { tag: adjustment.tag })
            }}
          </p>
          <div class="flex gap-x-4">
            <button
              type="button"
              class="tap-target text-amber-700 dark:text-amber-400 hover:underline"
              data-test="page-tag-adjust"
              @click="startRenaming(adjustment)"
            >
              {{ $t('pages.adjustTag') }}
            </button>
            <button
              type="button"
              class="tap-target hover:underline"
              :disabled="busy"
              data-test="page-tag-keep"
              @click="run(() => pagesStore.update(page!._id, { tagKept: page!.tag }))"
            >
              {{ $t('pages.keepTag') }}
            </button>
          </div>
        </div>

        <dl
          v-if="!inPeriod && (born || died || timeWith || page.details?.length)"
          class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4"
          data-test="page-details"
        >
          <template v-if="born">
            <dt class="text-gray-500 dark:text-gray-400">
              {{ $t(died ? 'pages.bornDeceased' : 'pages.born') }}
            </dt>
            <dd>{{ born }}</dd>
          </template>
          <template v-if="died">
            <dt class="text-gray-500 dark:text-gray-400">{{ $t('pages.died') }}</dt>
            <dd data-test="page-died">{{ died }}</dd>
          </template>
          <template v-if="timeWith">
            <dt class="text-gray-500 dark:text-gray-400">{{ $t('pages.period') }}</dt>
            <dd data-test="page-period-shown">{{ timeWith }}</dd>
          </template>
          <template v-for="(detail, i) in page.details" :key="i">
            <dt class="text-gray-500 dark:text-gray-400 break-words max-w-[35vw] md:max-w-48">
              {{ detail.label }}
            </dt>
            <dd class="whitespace-pre-line break-words min-w-0">{{ detail.value }}</dd>
          </template>
        </dl>

        <div
          v-if="safeContent && !inPeriod"
          class="prose dark:prose-invert max-w-none break-words cursor-text"
          data-test="page-content"
          @click="editFromText"
          v-html="safeContent"
        />
        <p
          v-else-if="!isMe"
          class="italic text-gray-400 dark:text-gray-500 cursor-text"
          data-test="page-no-content"
          @click="editFromText"
        >
          {{ $t('pages.descriptionPlaceholder') }}
        </p>

        <PageLinks v-if="page.kind === 'journey'" :entries="readableEntries" />
        <LifeTimeline
          v-if="isMe"
          :key="page._id"
          :born="page.born"
          on-page
          :class="{ '[--legend-top:var(--page-bar)]': page.tag }"
        />
        <PageLifeEvents
          v-else-if="isPerson || collectionsIn.length"
          :key="page._id"
          :page="page"
          :entries="entries"
        />

        <PageMap v-if="page.kind === 'journey'" :entries="readableEntries" @open="openEntry" />

        <section
          v-if="canHaveEntries && !inPeriod"
          ref="entriesSection"
          class="space-y-3 scroll-mt-[calc(4.5rem+env(safe-area-inset-top))]"
        >
          <h2 class="sr-only">{{ $t('pages.entries') }}</h2>
          <p
            v-if="removing"
            class="text-sm text-gray-500 dark:text-gray-400"
            data-test="page-remove-hint"
          >
            {{ $t('pages.removeEntriesHint', { tag: page.tag }) }}
          </p>

          <div v-else-if="page.tag && entriesLoaded" class="flex items-center gap-2">
            <button
              type="button"
              class="btn-secondary !px-3 !py-1.5 pointer-coarse:min-h-11 text-sm"
              :disabled="busy"
              data-test="page-new-entry"
              @click="writeOn(suggestDay())"
            >
              <PlusIcon class="mr-1.5" />
              {{ newEntryLabel }}
            </button>
            <button
              v-if="config.immichAuth"
              type="button"
              class="tap-target p-2"
              :disabled="busy"
              :title="$t('immich.newEntry')"
              :aria-label="$t('immich.newEntry')"
              data-test="page-new-from-immich"
              @click="startFromImmich"
            >
              <ImmichIcon />
            </button>
          </div>

          <p v-if="entriesFailed" class="text-sm text-red-600 dark:text-red-400" role="alert">
            {{ $t('pages.failedToLoad') }}
          </p>
          <p v-else-if="!entriesLoaded" class="text-sm text-gray-500" role="status">
            {{ $t('common.loading') }}
          </p>
          <p v-else-if="entries.length === 0" class="text-sm text-gray-500 dark:text-gray-400">
            {{ $t('pages.noEntries') }}
          </p>
          <PageEntryViews
            v-else
            ref="entryViews"
            :key="page._id"
            class="[--sticky-top:var(--page-bar)]"
            :entries="removing ? orderedEntries.filter(hasOwnTag) : orderedEntries"
            :tag="page.tag"
            :view="removing ? 'list' : view"
            :removing="removing"
            @open="openEntry"
            @remove="removeEntry"
          />
        </section>
      </template>
    </article>

    <CoverPickerModal
      v-if="showPictures"
      :photos="photos"
      :locked-count="lockedPhotoCount"
      @close="showPictures = false"
      @choose="setPicture"
      @upload="uploadPicture"
    />
    <ImmichPickerModal
      v-if="immichDay && config.immichAuth && page?.tag"
      :auth="config.immichAuth"
      :start-day="immichDay"
      :tags="[page.tag]"
      @close="(_, entryId) => finishFromImmich(entryId)"
    />
    <ImmichPickerModal
      v-if="showImmich && config.immichAuth"
      :auth="config.immichAuth"
      :start-day="startDay"
      single
      @close="showImmich = false"
      @choose="setPicture"
    />
    <RenameTagModal
      v-if="renamingTag"
      :page-id="renamingTag.pageId"
      :tag="renamingTag.tag"
      :count="renamingTag.count"
      :adjustment="renamingTag.adjustment"
      @close="onRenamed"
    />
    <AddEntriesModal
      v-if="showAdd && page?.tag"
      :tag="page.tag"
      :span="fullSpan"
      @close="showAdd = false"
      @added="onAdded"
      @write="writeOn"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import {
  onClickOutside,
  useIntersectionObserver,
  useLocalStorage,
  watchDebounced,
} from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  CheckCircleIcon,
  ChevronLeftIcon,
  EllipsisHorizontalIcon,
  LockClosedIcon,
  LockOpenIcon,
  MinusCircleIcon,
  PencilIcon,
  PhotoIcon,
  PlusIcon,
  TagIcon,
  TrashIcon,
} from '@heroicons/vue/24/outline'
import AddEntriesModal from '@/components/AddEntriesModal.vue'
import CoverPickerModal from '@/components/CoverPickerModal.vue'
import EntryViewSwitch from '@/components/EntryViewSwitch.vue'
import ImmichIcon from '@/components/ImmichIcon.vue'
import ImmichPickerModal from '@/components/ImmichPickerModal.vue'
import LifeTimeline from '@/components/LifeTimeline.vue'
import LockedMark from '@/components/LockedMark.vue'
import PageCover from '@/components/PageCover.vue'
import PageEditForm from '@/components/PageEditForm.vue'
import PageEntryViews from '@/components/PageEntryViews.vue'
import PageKindIcon from '@/components/PageKindIcon.vue'
import PageLifeEvents from '@/components/PageLifeEvents.vue'
import PageLinks from '@/components/PageLinks.vue'
import PageMap from '@/components/PageMap.vue'
import RenameTagModal from '@/components/RenameTagModal.vue'
import { useOpenEntry } from '@/composables/useOpenEntry'
import { useConfigStore } from '@/stores/config'
import { useDialogStore } from '@/stores/dialog'
import { pictureErrorKey } from '@/utils/pictureError'
import type { ImmichPhoto } from '@/services/immich'
import { useDraftsStore, type EntryDraft } from '@/stores/drafts'
import { useEntriesStore } from '@/stores/entries'
import { useShowLocked } from '@/composables/useConfirmPin'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import type { Entry } from '@/types'
import { PAGE_KINDS, PAGE_NAMESPACE } from '@/types/page'
import { ageAtDeath } from '@/utils/birthday'
import { formatDateSpan } from '@/utils/dateSpan'
import { noonOf } from '@/utils/dayRange'
import { entryPhotos } from '@/utils/entryPhotos'
import { editSession } from '@/utils/editSession'
import { localDateKey } from '@/utils/localDate'
import { newEntryDay } from '@/utils/newEntryDay'
import { overlayStack } from '@/utils/overlayStack'
import type { PageEntryView } from '@/utils/pageEntryView'
import { pageRoute } from '@/utils/pageRoute'
import { parsePeriod } from '@/utils/lifeTimeline'
import { formatEventDates, toPeriod } from '@/utils/lifeEvents'
import { formatPartialDate } from '@/utils/partialDate'
import { tagAdjustment, type TagAdjustment } from '@/utils/tagConvention'
import { isSameTag } from '@/utils/tags'
import { sanitizeEntryHtml } from '@/utils/sanitizeHtml'
import { htmlToSearchText } from '@/utils/textSearch'

import { entryDate, entryTime, oldestFirst, newEntryTime } from '@/utils/entryTime'
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const config = useConfigStore()
const dialog = useDialogStore()
const drafts = useDraftsStore()
const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const showLocked = useShowLocked()
const pagesStore = usePagesStore()
const { openEntry } = useOpenEntry()

const pageId = computed(() => PAGE_NAMESPACE + String(route.params.id))
const page = computed(() => pagesStore.byId.get(pageId.value))
const isHidden = computed(() => !!page.value?.restricted && !lockStore.entriesUnlocked)
/** The own page of the diary's keeper, with the life view on it */
const isMe = computed(() => !!page.value && pagesStore.me?._id === page.value._id)
/** A year or month of the life view is open; it then has the page to itself */
const inPeriod = computed(() => isMe.value && !isHidden.value && !!parsePeriod(route.query).year)
const knownKind = computed(() => PAGE_KINDS.find((k) => k === page.value?.kind) ?? 'other')
// Not on the own page: the life view begins there anyway
const born = computed(() =>
  page.value?.kind === 'person' && !isMe.value
    ? formatPartialDate(page.value.born, locale.value)
    : '',
)
const died = computed(() => {
  if (page.value?.kind !== 'person') return ''
  const date = formatPartialDate(page.value.died, locale.value)
  const age = ageAtDeath(page.value.born, page.value.died)
  return date && age !== null ? t('pages.diedAged', { date, n: age }) : date
})
/** Collections inside this one, whose entries are on it too, and those it is inside of */
const collectionsIn = computed(() => pagesStore.pagesIn(pageId.value))
const parents = computed(() => (page.value ? pagesStore.parentsOf(page.value) : []))
const canHaveEntries = computed(() => !!page.value?.tag || collectionsIn.value.length > 0)
const name = computed(
  () => page.value?.title || page.value?.tag || t(`pages.kinds.${knownKind.value}`),
)
// Synced pages can come from an untrusted server, so sanitize on render
const safeContent = computed(() => {
  const html = sanitizeEntryHtml(page.value?.content)
  return htmlToSearchText(html) ? html : ''
})

pagesStore.preload()

// ------------------------------------------------------------------ editing

const editing = ref(false)
const draft = ref<EntryDraft | null>(null)

// Reopen the form with edits kept from before the diary locked
watch(
  [page, isHidden],
  () => {
    if (!page.value || isHidden.value || editing.value) return
    draft.value = drafts.take(page.value._id)
    if (draft.value) editing.value = true
  },
  { immediate: true },
)

/** Leaves links in the text and selecting text alone. */
function editFromText(event: MouseEvent): void {
  if (isHidden.value || (event.target as HTMLElement).closest('a')) return
  if (window.getSelection()?.toString()) return
  editing.value = true
}

function stopEditing(): void {
  editing.value = false
  draft.value = null
}

const busy = ref(false)
async function run(
  action: () => Promise<unknown>,
  failure: (e: unknown) => string = () => 'pages.failedToSave',
): Promise<void> {
  busy.value = true
  try {
    await action()
  } catch (e) {
    console.error('Failed to change page', e)
    dialog.alert(t(failure(e)))
  } finally {
    busy.value = false
  }
}

// The "..." menu closes like the one of an entry: a click outside only closes
// it, and Esc does too
const showMenu = ref(false)
const menuRef = useTemplateRef<HTMLElement>('menuRef')
const MENU_OVERLAY = 'page-more'
onClickOutside(menuRef, (event) => {
  if (!showMenu.value) return
  showMenu.value = false
  event.stopPropagation()
})
watch(showMenu, (open) => {
  if (open) {
    overlayStack.register(MENU_OVERLAY, () => (showMenu.value = false), {
      lockScroll: false,
      closeOnBack: false,
    })
  } else {
    overlayStack.unregister(MENU_OVERLAY)
  }
})
onBeforeUnmount(() => overlayStack.unregister(MENU_OVERLAY))

const pictureLabel = computed(() =>
  t(page.value?.cover ? 'pages.changePicture' : 'pages.addPicture'),
)
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
// Not from restricted entries: the overview shows the picture to anyone
const photos = computed(() =>
  orderedEntries.value.filter((e) => !e.restricted && !e.isEncrypted).flatMap(entryPhotos),
)
/** How many pictures are missing from the choice for that reason */
const lockedPhotoCount = computed(
  () =>
    orderedEntries.value.filter((e) => e.restricted && !e.isEncrypted).flatMap(entryPhotos).length,
)
const showPictures = ref(false)

const showImmich = ref(false)
/** Whether the picture icon opens Immich; the diary's own pictures are then in the menu */
const immichFirst = computed(() => !!config.immichAuth && config.immichFirst)
const otherPictureLabel = computed(() => {
  if (!immichFirst.value) return 'immich.choosePicture'
  return photos.value.length || lockedPhotoCount.value
    ? 'immich.otherPicture'
    : 'pages.uploadPicture'
})
/** Where Immich opens: the collection's period, or its first entry */
const startDay = computed(() => {
  if (period.value) {
    const { year, month = 1, day = 1 } = period.value.start
    return [String(year).padStart(4, '0'), ...[month, day].map((n) => String(n).padStart(2, '0'))].join('-')
  }
  return span.value ? localDateKey(span.value[0]) : undefined
})

function choosePicture(): void {
  // Also if all are locked, to say so
  if (photos.value.length || lockedPhotoCount.value) showPictures.value = true
  else fileInput.value?.click()
}

function uploadPicture(): void {
  showPictures.value = false
  fileInput.value?.click()
}

async function setPicture(file: File, immichPhoto?: ImmichPhoto): Promise<void> {
  showPictures.value = false
  showImmich.value = false
  await run(() => pagesStore.setCover(pageId.value, file, immichPhoto?.id), pictureErrorKey)
}

async function onPicture(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) await setPicture(file)
  input.value = ''
}

async function deletePage(): Promise<void> {
  const confirmed = await dialog.open({
    type: 'confirm',
    title: t('pages.deleteTitle'),
    message: t('pages.deleteConfirm', { title: page.value?.title || page.value?.tag || '' }),
    confirmText: t('common.delete'),
    cancelText: t('common.cancel'),
    destructive: true,
  })
  if (!confirmed) return
  await run(async () => {
    await pagesStore.remove(pageId.value)
    await router.replace({ name: 'collections' })
  })
}

// ------------------------------------------------------------------ entries

/** Oldest first */
const entries = ref<Entry[]>([])
const entriesLoaded = ref(false)
const entriesFailed = ref(false)
// A journey is told from its start; elsewhere the newest matters most, as in
// the timeline
const orderedEntries = computed(() =>
  page.value?.kind === 'journey' ? entries.value : [...entries.value].reverse(),
)
/** The others are here through a collection inside this one, so they can't be removed here */
const hasOwnTag = (entry: Entry) => !!page.value?.tag && !!entry.tags?.includes(page.value.tag)
const ownEntries = computed(() => entries.value.filter(hasOwnTag))
// The map must not show where a hidden entry was written
const readableEntries = computed(() => entries.value.filter((e) => !isEntryHidden(e)))
const span = computed<[number, number] | null>(() =>
  entries.value.length ? [entryTime(entries.value[0]), entryTime(entries.value.at(-1)!)] : null,
)

/** The period the page is about: its own or, for a journey, that of its entries */
const period = computed(() => (page.value ? toPeriod(page.value, span.value ?? undefined) : null))
const isPerson = computed(() => page.value?.kind === 'person')
const periodText = computed(() => {
  if (!period.value) return ''
  const date = formatEventDates(period.value, locale.value)
  return period.value.ongoing ? t('life.since', { date }) : date
})
/** How long a person was part of the diary keeper's life; their entries can tell another time */
const timeWith = computed(() => (isPerson.value && !isMe.value ? periodText.value : ''))
const summary = computed(() => {
  const parts: string[] = []
  if (entries.value.length) {
    parts.push(t('pages.entryCount', { n: entries.value.length }, entries.value.length))
  }
  if (period.value && !isPerson.value) parts.push(periodText.value)
  else if (span.value) parts.push(formatDateSpan(span.value[0], span.value[1], locale.value))
  return parts.join(' · ')
})
const noonOfKey = (key: number) =>
  new Date(Math.floor(key / 10000), (Math.floor(key / 100) % 100) - 1, key % 100, 12).getTime()
/** Reaches over days of the period that have no entry yet */
const fullSpan = computed<[number, number] | null>(() => {
  const times = [...(span.value ?? [])]
  // The month of a journey is where to look for its entries, or to write them.
  // Otherwise a period known only by month or year says too little
  // about its days, and a chapter of years has too many of them
  const { start, end = start } = (!period.value?.chapter && !isPerson.value && period.value) || {}
  if (page.value?.kind === 'journey' && period.value && start?.month && end?.month) {
    times.push(noonOfKey(period.value.from), noonOfKey(period.value.to))
  } else if (start?.day && end?.day) {
    times.push(
      new Date(start.year, start.month! - 1, start.day, 12).getTime(),
      new Date(end.year, end.month! - 1, end.day, 12).getTime(),
    )
  }
  return times.length ? [Math.min(...times), Math.max(...times)] : null
})

const titleElement = useTemplateRef<HTMLElement>('titleElement')
const titleGone = ref(false)
useIntersectionObserver(titleElement, (changes) => {
  const { isIntersecting, boundingClientRect } = changes.at(-1)!
  titleGone.value = !isIntersecting && boundingClientRect.top < 0
})
const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

const view = useLocalStorage<PageEntryView>('memoir_collection_view', 'list')
async function setView(option: PageEntryView): Promise<void> {
  if (!(await editSession.leave())) return
  view.value = option
  await nextTick()
  // The switch is also at the top, where a change may be out of sight; and
  // another place in the entries means nothing in the new view
  showEntries()
}
function showEntries(): void {
  entriesSection.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// Entries can be edited on the page. The store reports every changed entry
// this way, also those the timeline hasn't loaded.
entriesStore.$onAction(({ name, args, after }) => {
  if (name === 'updateEntryInState') onEntryChanged(args[1])
  else if (name === 'deleteEntry') after(() => dropEntry(args[0]))
  else if (name === '_replaceEntries') onEntriesReplaced(...args)
})

/** In one step, as the list and what is open over it go away without entries */
function onEntriesReplaced(added: Entry[], removedIds: string[]): void {
  const gone = new Set([...removedIds, ...added.map((e) => e._id)])
  entries.value = [
    ...entries.value.filter((e) => !gone.has(e._id)),
    ...added.filter((e) => tags.value.some((tag) => e.tags?.includes(tag))),
  ].sort(oldestFirst)
}

function dropEntry(id: string): void {
  entries.value = entries.value.filter((e) => e._id !== id)
}

function onEntryChanged(entry: Entry): void {
  if (!entries.value.some((e) => e._id === entry._id)) return
  const belongs = tags.value.some((tag) => entry.tags?.includes(tag))
  // Text that is being written must not disappear along with the entry
  if (!belongs && !entry.isEncrypted && !editSession.hasUnsaved()) {
    dropEntry(entry._id)
    return
  }
  entries.value = entries.value
    .map((e) => (e._id === entry._id ? entry : e))
    .sort(oldestFirst)
}

/** Of this collection and those inside it */
const tags = computed(() => (page.value ? pagesStore.tagsWithin(page.value) : []))
let latestLoad = 0
async function loadEntries(): Promise<void> {
  const load = ++latestLoad
  entriesFailed.value = false
  try {
    const found = await pagesStore.entriesWithTag(...tags.value)
    if (load !== latestLoad) return
    entries.value = found
    entriesLoaded.value = true
  } catch (e) {
    console.error('Failed to load the entries of a page', e)
    if (load === latestLoad) entriesFailed.value = true
  }
}
watch([pageId, () => tags.value.join('\n'), () => lockStore.keyring], loadEntries, {
  immediate: true,
})
// Entries tagged on another device show up while the page is open
watchDebounced(
  () => pagesStore.syncedEntries,
  () => {
    if (!editSession.hasUnsaved()) loadEntries()
  },
  { debounce: 500 },
)

/** Set if the tag could follow the convention for journeys and people */
const adjustment = computed(() =>
  page.value && entriesLoaded.value
    ? tagAdjustment(
        page.value,
        span.value ?? undefined,
        (tag) => pagesStore.pages.some((p) => p._id !== pageId.value && isSameTag(p.tag, tag)),
        readableEntries.value.flatMap((e) => e.location?.address ?? []),
      )
    : null,
)

const isEntryHidden = (entry: Entry) => !!entry.restricted && !lockStore.entriesUnlocked

// Kept apart from the page, which is gone once it is merged into another
const renamingTag = ref<{
  pageId: string
  tag: string
  count: number
  adjustment?: TagAdjustment
} | null>(null)
function startRenaming(adjustment?: TagAdjustment): void {
  if (!page.value?.tag) return
  renamingTag.value = {
    pageId: page.value._id,
    tag: page.value.tag,
    count: ownEntries.value.length,
    adjustment,
  }
}
async function onRenamed(newPageId?: string): Promise<void> {
  const merged = newPageId && newPageId !== renamingTag.value?.pageId
  renamingTag.value = null
  if (!merged) return
  await nextTick()
  await overlayStack.historySettled()
  await router.replace(pageRoute(newPageId))
}

const showAdd = ref(false)
async function onAdded(): Promise<void> {
  showAdd.value = false
  await loadEntries()
}

const entryViews = useTemplateRef<InstanceType<typeof PageEntryViews>>('entryViews')
/** The day a new entry is most likely about */
const suggestDay = () =>
  newEntryDay(
    period.value,
    entries.value.map(entryTime),
    { underWay: page.value?.kind === 'journey' && !page.value.end },
  )
const newEntryLabel = computed(() => {
  const day = suggestDay()
  if (day === localDateKey(Date.now())) return t('pages.newEntry')
  const date = noonOf(day).toLocaleDateString(locale.value, { dateStyle: 'medium' })
  return t('pages.newEntryOn', { date })
})
/** Writes a new entry of the collection, beside the page. */
async function writeOn(day: string): Promise<void> {
  showAdd.value = false
  const tag = page.value?.tag
  if (!tag || !(await editSession.leave())) return
  await run(async () => {
    // Added while the index is still filling, it could be left out of it
    await entriesStore.ensureEntryIndexFullyLoaded()
    const entry = await entriesStore.addEntry(
      { ...newEntryTime(day), title: '', content: '', tags: [tag] },
      { show: false },
    )
    await editNew(entry._id)
  })
}
async function editNew(id: string): Promise<void> {
  await loadEntries()
  await nextTick()
  await entryViews.value?.edit(id)
}

/** The day Immich shows first, while photos for a new entry are chosen there */
const immichDay = ref<string | null>(null)
async function startFromImmich(): Promise<void> {
  // Don't drop another entry's unsaved text
  if (await editSession.leave()) immichDay.value = suggestDay()
}
/** Without an id, no photo was chosen and there is no new entry. */
async function finishFromImmich(entryId?: string): Promise<void> {
  immichDay.value = null
  if (entryId) await run(() => editNew(entryId))
}

// Rarely needed, so the list only offers it after choosing it in the menu
const removing = ref(false)
const entriesSection = useTemplateRef<HTMLElement>('entriesSection')
async function startRemoving(): Promise<void> {
  if (!(await editSession.leave())) return
  removing.value = true
  await nextTick()
  showEntries()
}
watch([pageId, () => ownEntries.value.length], ([id, count], [oldId]) => {
  if (id !== oldId || count === 0) removing.value = false
})

const entryName = (entry: Entry) =>
  entry.title || entryDate(entry).toLocaleDateString(locale.value, { dateStyle: 'long' })

async function removeEntry(entry: Entry): Promise<void> {
  const tag = page.value?.tag
  if (!tag) return
  const confirmed = await dialog.open({
    type: 'confirm',
    title: t('pages.removeTag', { tag }),
    message: t('pages.removeTagConfirm', { title: entryName(entry), tag }),
    confirmText: t('pages.removeTagButton'),
    cancelText: t('common.cancel'),
  })
  if (!confirmed) return
  await run(() => entriesStore.setTagOnEntries([entry._id], tag, false))
  await loadEntries()
}
</script>
