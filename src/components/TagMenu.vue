<template>
  <span ref="root" class="relative max-w-full" :class="$slots.default ? 'flex' : 'inline-flex'">
    <button
      type="button"
      :class="
        $slots.default
          ? 'w-full text-left rounded'
          : 'max-w-full truncate px-2 py-1 rounded bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600'
      "
      :disabled="disabled"
      :title="$t('tags.options', { tag })"
      aria-haspopup="true"
      :aria-expanded="open"
      data-test="tag-options"
      @mousedown.prevent
      @click="toggle"
    >
      <slot>{{ tag }}</slot>
    </button>
    <div
      v-if="open"
      ref="menu"
      class="absolute z-40 w-60 font-sans max-w-[calc(100vw-1rem)] rounded-xl border border-gray-200 dark:border-gray-700 bg-[var(--color-background)] shadow-lg py-1"
      :class="above ? 'bottom-full mb-1' : 'top-full mt-1'"
      :style="{ left: `${shift}px` }"
      data-test="tag-menu"
    >
      <!-- Cancel is where "Remove" was, so tapping twice by accident removes nothing -->
      <div v-if="asking" class="px-4 py-2 space-y-2 text-sm" role="group" :aria-label="question">
        <p>{{ question }}</p>
        <button
          ref="cancel"
          type="button"
          class="btn-secondary w-full min-h-11"
          data-test="tag-remove-cancel"
          @click="open = false"
        >
          {{ $t('common.cancel') }}
        </button>
        <button
          type="button"
          class="w-full min-h-11 px-4 py-2 rounded-md font-medium bg-red-600 hover:bg-red-700 text-white"
          data-test="tag-remove-confirm"
          @click="choose('remove')"
        >
          {{ $t('tags.remove') }}
        </button>
      </div>
      <button
        v-for="item in asking ? [] : ITEMS"
        :key="item.event"
        type="button"
        class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
        :data-test="`tag-${item.event}`"
        @mousedown.prevent
        @click="item.event === 'remove' && entries ? ask() : choose(item.event)"
      >
        <component :is="item.icon" class="shrink-0" />
        <span>{{ item.event === 'remove' && entries ? $t('tags.remove') : $t(item.label) }}</span>
      </button>
    </div>
  </span>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onClickOutside } from '@vueuse/core'
import { BookOpenIcon, PencilIcon, RectangleStackIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { overlayStack } from '@/utils/overlayStack'

/**
 * A tag that has no collection, with a menu of what to do with it. What is
 * tapped to open it can be replaced through the slot.
 */
const props = defineProps<{
  tag: string
  /** Set if the tag is removed from all of its entries, this many: asks first */
  entries?: number
  disabled?: boolean
}>()
const emit = defineEmits<{
  (e: 'show'): void
  (e: 'remove'): void
  (e: 'rename'): void
  (e: 'collect'): void
}>()

const { t } = useI18n()

const ITEMS = [
  { event: 'show', label: 'tags.showEntries', icon: BookOpenIcon },
  { event: 'remove', label: 'tags.removeFromEntry', icon: XMarkIcon },
  { event: 'rename', label: 'pages.renameTag', icon: PencilIcon },
  { event: 'collect', label: 'tags.createCollection', icon: RectangleStackIcon },
] as const

/** Room to keep free at the bottom, where phones have the app's bar */
const BOTTOM_BAR = 80
const MARGIN = 8

const open = ref(false)
const above = ref(false)
/** How far the menu is moved sideways to stay on the screen */
const shift = ref(0)
const root = useTemplateRef<HTMLElement>('root')
const menu = useTemplateRef<HTMLElement>('menu')

/** Whether to remove the tag everywhere, which takes the place of the actions */
const asking = ref(false)
const question = computed(() =>
  t('tags.confirmRemove', { tag: props.tag, n: props.entries ?? 0 }, props.entries ?? 0),
)
const cancel = useTemplateRef<HTMLButtonElement>('cancel')

async function ask(): Promise<void> {
  asking.value = true
  await place()
  cancel.value?.focus({ preventScroll: true })
}

async function toggle(): Promise<void> {
  open.value = !open.value
  asking.value = false
  if (open.value) await place()
}

/** Puts the menu where there is room for it. */
async function place(): Promise<void> {
  above.value = false
  shift.value = 0
  await nextTick()
  if (!root.value || !menu.value) return
  const tag = root.value.getBoundingClientRect()
  const { width, height } = menu.value.getBoundingClientRect()
  const screen = document.documentElement.clientWidth
  shift.value = Math.max(MARGIN - tag.left, Math.min(0, screen - MARGIN - width - tag.left))
  above.value = tag.bottom + height > window.innerHeight - BOTTOM_BAR && tag.top > height
}

function choose(event: 'show' | 'remove' | 'rename' | 'collect'): void {
  open.value = false
  if (event === 'show') emit('show')
  else if (event === 'remove') emit('remove')
  else if (event === 'rename') emit('rename')
  else emit('collect')
}

// As with the entry's "..." menu, a tap outside only closes the menu
onClickOutside(root, (event) => {
  if (!open.value) return
  open.value = false
  event.stopPropagation()
})

const overlayId = `tag-menu-${useId()}`
watch(open, (isOpen) => {
  if (isOpen) {
    overlayStack.register(overlayId, () => (open.value = false), {
      lockScroll: false,
      closeOnBack: false,
    })
  } else {
    overlayStack.unregister(overlayId)
  }
})
onBeforeUnmount(() => overlayStack.unregister(overlayId))
</script>
