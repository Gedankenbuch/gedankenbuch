<template>
  <!-- mousedown.prevent keeps the caret in the text and a phone's keyboard open -->
  <div
    class="flex items-center gap-1 pointer-coarse:gap-0"
    :class="{ 'one-row': oneRow }"
    role="toolbar"
    :aria-label="$t('shortcuts.formatting')"
    data-test="format-bar"
    @mousedown.prevent
  >
    <button
      v-for="item in shownItems"
      :key="item.name"
      type="button"
      class="tap-target size-8 max-md:size-11 shrink-0"
      :class="
        item.active
          ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100'
          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
      "
      :title="tooltip(item)"
      :aria-label="$t(`shortcuts.${item.name}`)"
      :aria-pressed="item.active"
      :data-test="`format-${item.name}`"
      @click="item.run"
    >
      <component :is="item.icon" v-if="item.icon" class="no-global-icon-hover" />
      <span v-else class="font-serif font-bold leading-none" :class="item.signClass" aria-hidden="true">{{
        item.sign
      }}</span>
    </button>
    <button
      type="button"
      class="tap-target size-8 max-md:size-11 shrink-0 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
      :title="$t('formatting.clear')"
      :aria-label="$t('formatting.clear')"
      data-test="format-clear"
      @click="clearFormatting"
    >
      <!-- A T with a cross, as in most editors -->
      <svg
        data-slot="icon"
        class="no-global-icon-hover"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M4 7V4.5h13V7M10.5 4.5v15M7.5 19.5h5M15.5 14.5l5 5M20.5 14.5l-5 5" />
      </svg>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Editor } from '@tiptap/core'
import { AllSelection, TextSelection } from '@tiptap/pm/state'
import {
  BoldIcon,
  ItalicIcon,
  ListBulletIcon,
  NumberedListIcon,
  UnderlineIcon,
} from '@heroicons/vue/24/outline'
import { withKeys } from '@/utils/shortcuts'

const props = defineProps<{
  editor: Editor
  /** For phones: scrolls sideways, with what is needed most in front */
  oneRow?: boolean
}>()

interface FormatItem {
  /** Also the key of its name in `shortcuts` */
  name: string
  keys: string
  /** The Markdown for it */
  typed?: string
  active: boolean
  run: () => void
  icon?: Component
  /** Shown instead of an icon */
  sign?: string
  signClass?: string
}

const { t } = useI18n()

/** E.g. "Bold (Ctrl+B or type **…**)" */
const tooltip = (item: FormatItem): string => {
  const label = withKeys(t(`shortcuts.${item.name}`), item.keys)
  return item.typed ? `${label.slice(0, -1)} ${t('shortcuts.orType')} ${item.typed})` : label
}

/** Turns the selected text, or the paragraph with the caret, into plain text. */
const clearFormatting = (): void => {
  const { $from, empty } = props.editor.state.selection
  const chained = chain()
  if (empty) chained.setTextSelection({ from: $from.start(), to: $from.end() })
  chained.clearNodes().unsetAllMarks()
  if (empty) {
    chained.command(({ tr }) => {
      tr.setSelection(TextSelection.near(tr.doc.resolve(tr.selection.from + $from.parentOffset)))
      tr.setStoredMarks([])
      return true
    })
  }
  chained.run()
}

/**
 * Starts a change. After "select all", the empty line that the editor keeps
 * below a list or quote is left out: it isn't formatted itself, so pressing a
 * button again would format the text twice instead of taking the format back.
 */
const chain = () => {
  const { doc, selection } = props.editor.state
  const chained = props.editor.chain().focus()
  if (!(selection instanceof AllSelection)) return chained
  const last = doc.lastChild
  const emptyEnd = doc.childCount > 1 && last?.isTextblock && !last.content.size
  const to = doc.content.size - (emptyEnd ? last.nodeSize : 0)
  return chained.setTextSelection({ from: 0, to })
}

const items = computed<FormatItem[]>(() => [
  {
    name: 'bold',
    keys: 'Mod+B',
    typed: '**…**',
    icon: BoldIcon,
    active: props.editor.isActive('bold'),
    run: () => chain().toggleBold().run(),
  },
  {
    name: 'italic',
    keys: 'Mod+I',
    typed: '*…*',
    icon: ItalicIcon,
    active: props.editor.isActive('italic'),
    run: () => chain().toggleItalic().run(),
  },
  {
    name: 'underline',
    keys: 'Mod+U',
    icon: UnderlineIcon,
    active: props.editor.isActive('underline'),
    run: () => chain().toggleUnderline().run(),
  },
  {
    name: 'heading',
    keys: 'Mod+Alt+2',
    typed: '##',
    sign: 'H',
    active: props.editor.isActive('heading'),
    run: () =>
      // Level 2, because level 1 is bigger than the entry's own title. A heading
      // of any level goes back to normal text.
      props.editor.isActive('heading')
        ? chain().setParagraph().run()
        : chain().setHeading({ level: 2 }).run(),
  },
  {
    name: 'bulletList',
    keys: 'Mod+Shift+8',
    typed: '-',
    icon: ListBulletIcon,
    active: props.editor.isActive('bulletList'),
    run: () => chain().toggleBulletList().run(),
  },
  {
    name: 'numberedList',
    keys: 'Mod+Shift+7',
    typed: '1.',
    icon: NumberedListIcon,
    active: props.editor.isActive('orderedList'),
    run: () => chain().toggleOrderedList().run(),
  },
  {
    name: 'quote',
    keys: 'Mod+Shift+B',
    typed: '>',
    sign: '“',
    signClass: 'text-3xl translate-y-2',
    active: props.editor.isActive('blockquote'),
    run: () => chain().toggleBlockquote().run(),
  },
])

const FIRST = ['bold', 'italic', 'bulletList', 'quote']
const shownItems = computed(() =>
  props.oneRow
    ? [
        ...items.value.filter((item) => FIRST.includes(item.name)),
        ...items.value.filter((item) => !FIRST.includes(item.name)),
      ]
    : items.value,
)
</script>

<style scoped>
/* Fades at both ends, so that the cut-off button shows there is more */
.one-row {
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  padding-inline: 0.5rem;
  mask-image: linear-gradient(to right, transparent, black 0.75rem calc(100% - 1.5rem), transparent);
}
/* Wide enough that the last one is cut off on common phones */
.one-row > button {
  width: 3.125rem;
}
</style>
