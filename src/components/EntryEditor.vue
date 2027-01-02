<template>
  <!-- On a page of a collection: the controls go above the form -->
  <Teleport v-if="isDesktop && props.controlsTarget" :to="props.controlsTarget">
    <div class="flex items-center gap-2">
      <div v-if="props.showWordCount" class="not-prose text-xs whitespace-nowrap">
        {{ wordCount }} {{ wordCount === 1 ? $t('common.word') : $t('common.words') }}
      </div>

      <button
        @click="spellCheck = !spellCheck"
        class="tap-target text-text-light"
        :title="spellCheck ? $t('common.disableSpellcheck') : $t('common.enableSpellcheck')"
      >
        <CheckBadgeIcon :class="{ 'text-green-500': spellCheck, 'text-text-light': !spellCheck }" />
      </button>

      <!-- Entries have this in their "..." menu, which pages lack -->
      <button
        type="button"
        class="tap-target px-1 text-sm font-serif leading-none"
        :class="showFormatBar ? 'text-amber-600 dark:text-amber-500' : 'text-text-light'"
        :title="$t('shortcuts.formatting')"
        :aria-label="$t('shortcuts.formatting')"
        :aria-pressed="showFormatBar"
        data-test="format-toggle"
        @mousedown.prevent
        @click="showFormatBar = !showFormatBar"
      >
        Aa
      </button>

      <EditorButtons @cancel="emit('cancel')" @save="saveValue" />
    </div>
  </Teleport>

  <!-- Mobile: fixed editing bar at the lower edge, in place of the navigation, or
       above the on-screen keyboard while it is open. Kept at z-40, below the app's overlays
       (menu, calendar, modals at z-50+), so they cover it. Inside the grid
       view's side panel (z-500) it goes to z-510, still below modals. -->
  <Teleport v-if="!isDesktop" to="body">
    <!-- Backdrop to close the more-options menu -->
    <div
      v-if="showMobileMenu"
      class="fixed inset-0"
      :class="props.inDrawer ? 'z-[509]' : 'z-[39]'"
      @click="showMobileMenu = false"
    />
    <div
      ref="mobileBar"
      class="fixed left-0 right-0 bg-[var(--color-background)] border-t border-gray-200 dark:border-gray-700 px-3 py-2 shadow-xl"
      :class="props.inDrawer ? 'z-[510]' : 'z-40'"
      :style="{
        bottom: mobileBarBottom,
        paddingBottom: keyboardInset ? undefined : 'calc(0.5rem + env(safe-area-inset-bottom))',
      }"
      data-test="editor-mobile-bar"
    >
      <FormatBar v-if="showFormatBar && editor" :editor="editor" class="mb-1" />
      <div class="flex items-center gap-2">
        <!-- Left: word count + more options -->
        <div class="flex-1 flex items-center min-[430px]:gap-1 relative">
          <span
            v-if="props.showWordCount"
            class="text-sm text-gray-500 dark:text-gray-400 tabular-nums select-none"
          >
            {{ wordCount }}
            <!-- No room for the word next to the buttons on narrow phones -->
            <span class="max-[429px]:sr-only">{{
              wordCount === 1 ? $t('common.word') : $t('common.words')
            }}</span>
          </span>
          <!-- An entry has all of this in its own "..." menu -->
          <button
            v-if="props.controlsTarget"
            @mousedown.prevent
            @click="showMobileMenu = !showMobileMenu"
            class="tap-target text-gray-500 dark:text-gray-400"
            :aria-label="$t('common.moreOptions')"
          >
            <EllipsisHorizontalIcon class="w-5 h-5" />
          </button>
          <!-- Only on phones, whose keyboards hide "#"; elsewhere it is quicker to type -->
          <button
            v-if="props.addTag"
            type="button"
            class="tap-target text-gray-500 dark:text-gray-400"
            :title="$t('tags.insert')"
            :aria-label="$t('tags.insert')"
            data-test="editor-tag"
            @mousedown.prevent
            @click="openTagList"
          >
            <HashtagIcon class="w-5 h-5" />
          </button>
          <!-- More-options popup -->
          <div
            v-if="showMobileMenu"
            class="absolute bottom-full left-0 mb-1 bg-[var(--color-background)] border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg w-72 py-1 z-[111]"
          >
            <button
              @click="spellCheck = !spellCheck; showMobileMenu = false"
              class="flex items-center gap-3 w-full px-4 py-3 min-h-11 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <CheckBadgeIcon
                :class="{ 'text-green-500': spellCheck, 'text-gray-500': !spellCheck }"
                class="w-5 h-5 shrink-0"
              />
              <span class="text-left">{{ spellCheck ? $t('common.disableSpellcheck') : $t('common.enableSpellcheck') }}</span>
            </button>
            <FormatBarToggle @click="showMobileMenu = false; focus()" />
          </div>
        </div>

        <!-- Cancel / Exit -->
        <button
          @click="emit('cancel')"
          data-test="editor-cancel"
          class="flex items-center justify-center gap-1.5 px-2.5 min-[430px]:px-5 py-3 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 font-medium text-sm min-[430px]:text-base min-[430px]:min-w-[90px] active:scale-95 transition-transform"
        >
          <XMarkIcon class="w-5 h-5 max-[429px]:hidden" />
          {{ $t('common.cancel') }}
        </button>

        <!-- Save -->
        <button
          @click="saveValue"
          data-test="editor-save"
          class="flex items-center justify-center gap-1.5 px-2.5 min-[430px]:px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm min-[430px]:text-base min-[430px]:min-w-[90px] active:scale-95 transition-transform"
        >
          <CheckIcon class="w-5 h-5 max-[429px]:hidden" />
          {{ $t('common.save') }}
        </button>
      </div>
    </div>
  </Teleport>

  <!-- On phones, leave room below the text so its last lines can scroll above
       the fixed editing bar and the keyboard. -->
  <div
    class="editor"
    :style="isDesktop ? undefined : { paddingBottom: `calc(${showFormatBar ? 8 : 5}rem + ${keyboardInset}px)` }"
  >
    <!-- Ctrl/Cmd+Enter is handled by the SaveShortcut extension below, not by a
         DOM listener, so TipTap doesn't also insert a hard break. -->
    <EditorContent
      :editor="editor"
      class="editor-container"
      :style="{ paddingBottom: typewriterPadding + 'px' }"
      :spellcheck="spellCheck"
      @keydown.escape.stop
      @mousedown="writeBelow"
    />
    <!-- At the lower edge, as on phones: the text doesn't move when editing begins,
         and the buttons stay in reach in long entries -->
    <div
      v-if="isDesktop && (showFormatBar || !props.controlsTarget)"
      class="editor-actions not-prose sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-x-3 gap-y-2 pt-2 pb-3"
      :class="{ 'on-sheet': !props.controlsTarget, 'in-drawer': props.inDrawer }"
      data-test="editor-actions"
    >
      <FormatBar
        v-if="showFormatBar && editor"
        :editor="editor"
        class="mx-auto p-1 rounded-xl border border-gray-200 dark:border-gray-700 bg-[var(--color-background)]"
        :class="props.controlsTarget ? 'shadow-lg' : ''"
      />
      <template v-if="!props.controlsTarget">
        <span v-if="props.showWordCount" class="text-xs whitespace-nowrap text-gray-500 dark:text-gray-400">
          {{ wordCount }} {{ wordCount === 1 ? $t('common.word') : $t('common.words') }}
        </span>
        <EditorButtons @cancel="emit('cancel')" @save="saveValue" />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { Extension } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import FormatBar from './FormatBar.vue'
import FormatBarToggle from './FormatBarToggle.vue'
import EditorButtons from './EditorButtons.vue'
import { showFormatBar } from '@/composables/useFormatBar'
import { spellCheck } from '@/composables/useSpellCheck'
import { EmojiTyping, convertSmileyBeforeCaret } from '@/utils/emojiTyping'
import { TagTyping, finishTagBeforeCaret } from '@/utils/tagTyping'
import { useKnownTags } from '@/composables/useKnownTags'
import { findTag } from '@/utils/tags'
import { sanitizeEntryHtml } from '@/utils/sanitizeHtml'
import { CheckBadgeIcon, CheckIcon, XMarkIcon, EllipsisHorizontalIcon, HashtagIcon } from '@heroicons/vue/24/outline'
import { useDebounceFn, useMediaQuery, useEventListener } from '@vueuse/core'
import { useConfigStore } from '@/stores/config'
import { useDraftsStore } from '@/stores/drafts'
import { calculateWordCount } from '../utils/calculateWordCount'
import { editorPosition, type ClickedCaret } from '@/utils/clickedCaret'
import { useEditingBar } from '@/composables/useEditingBar'
import { useKeyboardInset } from '@/composables/useKeyboardInset'
import type { JSONContent } from '@tiptap/core'
const { t } = useI18n()
const config = useConfigStore()
const drafts = useDraftsStore()
const isDesktop = useMediaQuery('(min-width: 768px)')

const props = withDefaults(
  defineProps<{
    modelValue: string
    jsonValue?: JSONContent
    placeholder?: string
    showWordCount?: boolean
    entryId: string
    /** Selector of an element above the text that gets the desktop controls, instead of the lower edge */
    controlsTarget?: string
    /**
     * Inside the grid view's side panel, which covers the bottom navigation:
     * the phone editing bar goes above the panel, at the bottom of the screen.
     */
    inDrawer?: boolean
    /** Where the displayed text was clicked to open the editor; the cursor goes there */
    clickedAt?: ClickedCaret | null
    /** Tags what is being written; false if it had the tag. Without it, "#" is just text. */
    addTag?: (tag: string) => boolean
    /** Whether moving up from the first line leaves the text, for a title above it */
    leaveUp?: boolean
    /** Takes back a tag added by `addTag` */
    removeTag?: (tag: string) => void
  }>(),
  {
    placeholder: '',
    showWordCount: true,
    inDrawer: false,
    clickedAt: null,
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'update:jsonValue', value: JSONContent): void
  (e: 'done'): void
  (e: 'cancel'): void
  (e: 'up'): void
  (e: 'paste', event: ClipboardEvent): void
  /** The plain text, shortly after it changed */
  (e: 'text', value: string): void
}>()

const showMobileMenu = ref(false)
const mobileBar = useTemplateRef<HTMLElement>('mobileBar')
const keyboardInset = useKeyboardInset()
useEditingBar()

// Where the keyboard makes the page smaller (see index.html) the lower edge is
// above it. Older iPhones cover the page instead.
const mobileBarBottom = computed(() => `${keyboardInset.value}px`)

// Save on Ctrl+Enter (and Cmd+Enter on macOS). StarterKit's HardBreak binds
// Mod-Enter to "insert line break", so this runs first and stops it; that
// stray break used to end up in the saved entry.
const SaveShortcut = Extension.create({
  name: 'saveShortcut',
  priority: 1000,
  addKeyboardShortcuts() {
    const save = (): boolean => {
      saveValue()
      return true
    }
    return { 'Mod-Enter': save, 'Ctrl-Enter': save }
  },
})

// Esc cancels the edit, unless it closes an open list of emojis or tags. The
// low priority lets the lists go first. A DOM listener can't tell: ProseMirror
// prevents the default of every Esc, list or not.
const CancelShortcut = Extension.create({
  name: 'cancelShortcut',
  priority: 10,
  addKeyboardShortcuts() {
    return {
      Escape: () => {
        emit('cancel')
        return true
      },
    }
  },
})

// Arrow up in the first line, or Backspace in an empty text, goes to the title.
// The low priority lets the lists of emojis and tags go first.
const LeaveUp = Extension.create({
  name: 'leaveUp',
  priority: 10,
  addKeyboardShortcuts() {
    return {
      ArrowUp: ({ editor }) => {
        const { $head, empty } = editor.state.selection
        if (!empty || $head.index(0) > 0 || !editor.view.endOfTextblock('up')) return false
        // Not the first line of a list or quote that has lines above
        for (let depth = 1; depth < $head.depth; depth++) if ($head.index(depth) > 0) return false
        emit('up')
        return true
      },
      Backspace: ({ editor }) => {
        if (!editor.isEmpty || editor.state.selection.$head.depth > 1) return false
        emit('up')
        return true
      },
    }
  },
})

const knownTags = useKnownTags('recent')

/** Free space kept between the caret and what covers the text, in px */
const ROOM = 12

/** In the side panel the title has a line of its own below the icons once it has scrolled away */
const titleBelow = (line: HTMLElement): number =>
  props.inDrawer && line.querySelector('.title-line') ? 36 : 0

/** How far down the window the date and title stick on top of the text */
const coveredAbove = (): number => {
  const entry = editor.value?.view.dom.closest('.entry-container')
  const edges = [...(entry?.querySelectorAll<HTMLElement>('.entry-controls') ?? [])]
    .filter((el) => getComputedStyle(el).position === 'sticky')
    .map((el) => (parseFloat(getComputedStyle(el).top) || 0) + el.offsetHeight + titleBelow(el))
  return Math.max(0, ...edges)
}

/** Read by ProseMirror whenever it scrolls to the caret, so the caret stays clear of what sticks */
const scrollRoom = {
  left: 0,
  right: 0,
  get top() {
    return coveredAbove() + ROOM
  },
  get bottom() {
    if (isDesktop.value) return 96
    if (!mobileBar.value) return ROOM
    const visible = window.visualViewport?.height ?? window.innerHeight
    return Math.max(0, visible - mobileBar.value.getBoundingClientRect().top) + ROOM
  },
}

/** Opens the list of tags, the same way typing "#" does. */
const openTagList = (): void => {
  if (!editor.value) return
  const { $from } = editor.value.state.selection
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, ' ')
  editor.value
    .chain()
    .focus()
    .insertContent(/\S$/.test(before) ? ' #' : '#')
    .run()
}

const emitText = (): void => {
  // Runs late, so the editor may be closed by now
  if (editor.value && !editor.value.isDestroyed) emit('text', editor.value.getText())
}
const emitTextSoon = useDebounceFn(emitText, 400)

// Editor HTML as first loaded, to tell whether the user changed anything
let initialHtml: string | null = null

const editor = useEditor({
  // HTML may come from sync, so sanitize it before TipTap parses it.
  content: props.jsonValue || sanitizeEntryHtml(props.modelValue),
  extensions: [
    SaveShortcut,
    CancelShortcut,
    ...(props.leaveUp ? [LeaveUp] : []),
    EmojiTyping,
    ...(props.addTag
      ? [
          TagTyping.configure({
            tags: () => knownTags.tags.value,
            // The tag of a locked collection isn't offered, but mustn't be made a second time
            onTag: (tag) => props.addTag?.(findTag(tag, knownTags.names.value) ?? tag) ?? false,
            onUntag: (tag) => props.removeTag?.(tag),
          }),
        ]
      : []),
    StarterKit,
    Placeholder.configure({ placeholder: props.placeholder || t('entry.writeThoughts') }),
  ],
  editorProps: {
    // Keep the line being written clear of the format bar floating at the bottom
    scrollThreshold: scrollRoom,
    scrollMargin: scrollRoom,
    handlePaste: (_, event) => {
      emit('paste', event as ClipboardEvent)
      return false
    },
  },
  onUpdate({ editor }) {
    drafts.touch()
    wordCount.value = calculateWordCount(editor.getText())
    keepCursorInView()
    keepCaretAboveMobileBar()
    void emitTextSoon()
  },
  // TipTap focuses after the component's onMounted, so `true` would move the
  // caret back to the start of the text: open at the end, ready to write on.
  // After a click onMounted places the caret instead.
  autofocus: props.clickedAt ? false : 'end',
})

const wordCount = ref(calculateWordCount(props.modelValue))

const getScrollParent = (node: HTMLElement | null): HTMLElement => {
  if (!node || node === document.body || node === document.documentElement) {
    return document.scrollingElement as HTMLElement
  }

  const { overflowY } = window.getComputedStyle(node)
  const isScrollable = ['auto', 'scroll', 'overlay'].includes(overflowY)

  if (isScrollable) {
    return node
  }

  return getScrollParent(node.parentElement)
}

/** Where the caret is in the window. An empty line has no text to measure, so its box counts. */
const caretRect = (): DOMRect | null => {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const range = selection.getRangeAt(0).cloneRange()
  range.collapse(true)
  const rect = range.getBoundingClientRect()
  if (rect.top !== 0 || rect.bottom !== 0) return rect

  const { startContainer: node, startOffset } = range
  const line = node instanceof Element ? (node.childNodes[startOffset] ?? node) : node?.parentElement
  const box = line instanceof HTMLBRElement ? line.parentElement : line
  if (!(box instanceof Element) || !editor.value?.view.dom.contains(box)) return null
  const area = box.getBoundingClientRect()
  return area.height ? area : null
}

const keepCursorInView = (): void => {
  if (!config.typewriterMode || !isDesktop.value) return
  const rect = caretRect()
  if (!rect) return

  const startNode = (editor.value?.options.element as unknown as HTMLElement) || (document.activeElement as unknown as HTMLElement)
  const scroller = getScrollParent(startNode)

  if (!scroller) return

  const isRootScroller =
    scroller === document.scrollingElement ||
    scroller === document.documentElement ||
    scroller === document.body

  const scrollerRect = scroller.getBoundingClientRect()
  const scrollerTop = isRootScroller ? 0 : scrollerRect.top

  const viewportHeight = scroller.clientHeight
  const targetY = viewportHeight * (2 / 3)

  const currentLoc = rect.top - scrollerTop
  const diff = currentLoc - targetY

  const maxScroll = scroller.scrollHeight - viewportHeight
  const newTop = Math.min(Math.max(scroller.scrollTop + diff, 0), maxScroll)
  scroller.scrollTop = newTop
}

// On phones, scroll just enough that the caret isn't hidden behind the fixed
// editing bar (the browser only keeps it clear of the keyboard).
const keepCaretAboveMobileBar = (): void => {
  if (isDesktop.value || !mobileBar.value) return
  const rect = caretRect()
  if (!rect) return

  const limit = mobileBar.value.getBoundingClientRect().top - ROOM
  const overlap = rect.bottom - limit
  if (overlap <= 0) return

  const startNode = (editor.value?.view.dom as HTMLElement | undefined) ?? null
  getScrollParent(startNode).scrollTop += overlap
}

watch([keyboardInset, showFormatBar], () => nextTick(keepCaretAboveMobileBar))
// The keyboard opened, or the browser's own bar came back
useEventListener(window, 'resize', () => {
  if (editor.value?.isFocused) keepCaretAboveMobileBar()
})

const typewriterPadding = ref(0)
const updateTypewriterPadding = (): void => {
  typewriterPadding.value = config.typewriterMode && isDesktop.value ? window.innerHeight / 3 : 0
  keepCursorInView()
}

useEventListener(window, 'resize', updateTypewriterPadding)

onMounted(() => {
  // useEditor creates the editor in its own onMounted, which runs first
  initialHtml = editor.value?.getHTML() ?? null
  emitText()
  if (props.addTag) knownTags.load()
  updateTypewriterPadding()
  nextTick(() => {
    if (!editor.value) return
    const position =
      props.clickedAt && editorPosition(editor.value.schema, props.clickedAt, !!props.jsonValue)
    editor.value.commands.focus(position ?? 'end')
  })
})

onUnmounted(() => {
  editor.value?.destroy()
})

watch([() => config.typewriterMode, isDesktop], updateTypewriterPadding)

/** Current unsaved content, read when the app locks so it can be kept as a draft. */
const getDraft = (): { html: string; json: JSONContent; dirty: boolean } | null => {
  if (!editor.value) return null
  const raw = editor.value.getHTML()
  return {
    html: sanitizeEntryHtml(raw),
    json: editor.value.getJSON(),
    // If the initial HTML is unknown, assume changed rather than lose text
    dirty: raw !== initialHtml,
  }
}

/** Moves focus into the text, with the caret where it was last. */
const focus = (): void => {
  editor.value?.commands.focus()
}

/** A press in the empty space around the text goes on writing at its end. */
const writeBelow = (event: MouseEvent): void => {
  if (event.button !== 0 || editor.value?.view.dom.contains(event.target as Node)) return
  event.preventDefault()
  editor.value?.commands.focus('end')
}

defineExpose({ getDraft, focus })

const saveValue = (): void => {
  if (!editor.value) return
  // A smiley typed last has no space after it that would have converted it
  convertSmileyBeforeCaret(editor.value)
  finishTagBeforeCaret(editor.value)
  const html = sanitizeEntryHtml(editor.value.getHTML())
  const json = editor.value.getJSON()
  emit('update:modelValue', html)
  emit('update:jsonValue', json)
  emit('done')
}
</script>

<style scoped>
@reference "../assets/main.css";

.editor {
  @apply w-full;
}

/* The text fades out above the buttons */
.editor-actions.on-sheet {
  --sheet: var(--color-background-soft);
  background: var(--sheet);
}
.editor-actions.on-sheet.in-drawer {
  --sheet: var(--color-white);
}
.dark .editor-actions.on-sheet.in-drawer {
  --sheet: var(--color-gray-900);
}
.editor-actions.on-sheet::before {
  content: '';
  height: 1.25rem;
  background: linear-gradient(transparent, var(--sheet));
  @apply absolute inset-x-0 bottom-full pointer-events-none;
}

.editor-container {
  @apply w-full min-h-[calc(60vh-3.5rem)] focus:outline-none;
}
</style>
