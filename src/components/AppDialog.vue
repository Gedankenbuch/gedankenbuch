<template>
  <div
    v-if="dialog.isOpen"
    class="fixed inset-0 bg-black/50 z-[3000] flex items-center justify-center p-4"
    @click.self="dialog.cancel()"
  >
    <div
      ref="panel"
      role="alertdialog"
      aria-modal="true"
      :aria-labelledby="dialog.title ? 'app-dialog-title' : undefined"
      aria-describedby="app-dialog-message"
      class="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-sm w-full space-y-4 shadow-xl border border-gray-200 dark:border-gray-700 transform transition-all"
      @keydown.tab="trapFocus"
    >
      <h3
        v-if="dialog.title"
        id="app-dialog-title"
        class="text-lg font-bold text-gray-900 dark:text-white"
      >
        {{ dialog.title }}
      </h3>
      <p id="app-dialog-message" class="text-sm text-gray-500 dark:text-gray-400 whitespace-pre-wrap">
        {{ dialog.message }}
      </p>
      <div class="flex justify-end gap-3 pt-2">
        <button
          v-if="dialog.type === 'confirm'"
          ref="cancelBtn"
          @click="dialog.cancel()"
          class="px-4 py-2 min-h-11 rounded border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          data-test="dialog-cancel"
        >
          {{ dialog.cancelText }}
        </button>
        <button
          ref="confirmBtn"
          @click="dialog.confirm()"
          class="px-4 py-2 min-h-11 rounded text-white font-medium shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          :class="
            isDestructive
              ? 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-500'
              : 'bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-500'
          "
          data-test="dialog-confirm"
        >
          {{ dialog.confirmText }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDialogStore } from '../stores/dialog'
import { computed, nextTick, watch, useTemplateRef } from 'vue'
import { overlayStack } from '@/utils/overlayStack'

const dialog = useDialogStore()
const panel = useTemplateRef<HTMLElement>('panel')
const confirmBtn = useTemplateRef<HTMLButtonElement>('confirmBtn')
const cancelBtn = useTemplateRef<HTMLButtonElement>('cancelBtn')

const overlayId = 'app-dialog'
let returnFocusTo: HTMLElement | null = null

watch(
  () => dialog.isOpen,
  (open) => {
    if (open) {
      returnFocusTo = document.activeElement as HTMLElement | null
      // Esc and the Back button cancel, like the Cancel button
      overlayStack.register(overlayId, () => dialog.cancel())
      // Start on the safe choice, so Enter never confirms a question by accident
      nextTick(() => (cancelBtn.value ?? confirmBtn.value)?.focus())
    } else {
      overlayStack.unregister(overlayId)
      returnFocusTo?.focus?.({ preventScroll: true })
      returnFocusTo = null
    }
  },
)

/** Keep Tab inside the dialog while it is open. */
function trapFocus(e: KeyboardEvent): void {
  const buttons = Array.from(panel.value?.querySelectorAll<HTMLElement>('button') ?? [])
  if (!buttons.length) return
  const first = buttons[0]
  const last = buttons[buttons.length - 1]
  const current = document.activeElement
  if (e.shiftKey && (current === first || !panel.value?.contains(current))) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && (current === last || !panel.value?.contains(current))) {
    e.preventDefault()
    first.focus()
  }
}

const isDestructive = computed(() => {
  if (dialog.destructive) return true
  // Fallback for callers that don't say: words that mean data goes away
  const text = (dialog.title + dialog.message).toLowerCase()
  return ['delete', 'remove', 'reset', 'lösch', 'entfern', 'zurücksetz'].some((w) =>
    text.includes(w),
  )
})
</script>
