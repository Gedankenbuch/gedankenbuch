<template>
  <span
    ref="root"
    class="inline-flex max-w-full"
    :class="{ 'on-picture': onPicture, asking }"
    role="group"
    :aria-label="label"
    @focusout="onFocusOut"
    @click="close()"
  >
    <button
      v-if="!asking"
      ref="trash"
      type="button"
      class="trash tap-target"
      :title="label"
      :aria-label="label"
      :data-test="dataTest"
      @click.stop="ask"
    >
      <TrashIcon />
    </button>
    <!-- Cancel is where the trash icon was, so tapping twice by accident deletes nothing -->
    <span v-else class="choices">
      <button
        type="button"
        class="choice bg-red-600 hover:bg-red-700 border-red-600 text-white"
        :disabled="busy"
        :data-test="`${dataTest}-confirm`"
        @click.stop="confirm"
      >
        {{ $t('common.delete') }}
      </button>
      <button
        ref="cancel"
        type="button"
        class="choice bg-white hover:bg-gray-50 border-gray-300 text-gray-700 dark:bg-gray-800 dark:hover:bg-gray-700 dark:border-gray-600 dark:text-gray-200"
        :disabled="busy"
        :data-test="`${dataTest}-cancel`"
        @click.stop="close(true)"
      >
        {{ $t('common.cancel') }}
      </button>
    </span>
  </span>
</template>

<script setup lang="ts">
/** A trash icon that turns into "Delete" and "Cancel" when pressed, instead of opening a dialog. */
import { nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onClickOutside } from '@vueuse/core'
import { TrashIcon } from '@heroicons/vue/24/outline'
import { useDialogStore } from '@/stores/dialog'
import { overlayStack } from '@/utils/overlayStack'

const props = withDefaults(
  defineProps<{
    /** What is deleted, for screen readers and as a tooltip */
    label: string
    /** Deletes it. The buttons are off until it is done. */
    action: () => Promise<unknown>
    /** In the corner of a picture, and faint until pointed at */
    onPicture?: boolean
    dataTest?: string
  }>(),
  { dataTest: 'inline-delete' },
)

const { t } = useI18n()
const dialog = useDialogStore()
const asking = ref(false)
const busy = ref(false)
const root = useTemplateRef<HTMLElement>('root')
const trash = useTemplateRef<HTMLButtonElement>('trash')
const cancel = useTemplateRef<HTMLButtonElement>('cancel')

async function ask(): Promise<void> {
  asking.value = true
  await nextTick()
  cancel.value?.focus({ preventScroll: true })
}

async function close(refocus = false): Promise<void> {
  if (busy.value) return
  asking.value = false
  if (!refocus) return
  await nextTick()
  trash.value?.focus({ preventScroll: true })
}

async function confirm(): Promise<void> {
  if (busy.value) return
  busy.value = true
  try {
    await props.action()
  } catch (error) {
    console.error('Failed to delete an attachment:', error)
    dialog.alert(t('attachments.failedToDelete'))
  } finally {
    busy.value = false
    asking.value = false
  }
}

onClickOutside(root, () => void close())

// Moving on with the keyboard. Without a new target, the window lost the focus.
function onFocusOut(event: FocusEvent): void {
  const target = event.relatedTarget as Node | null
  if (asking.value && target && !root.value?.contains(target)) void close()
}

const overlayId = `inline-delete-${useId()}`
watch(asking, (open) => {
  if (open) {
    overlayStack.register(overlayId, () => close(true), { lockScroll: false, closeOnBack: false })
  } else {
    overlayStack.unregister(overlayId)
  }
})
onBeforeUnmount(() => overlayStack.unregister(overlayId))
</script>

<style scoped>
@reference "../assets/main.css";

.trash {
  @apply p-1 transition-opacity hover:text-red-500;
}

.choices {
  @apply flex justify-end gap-1.5;
}

.choice {
  @apply inline-flex items-center justify-center px-3 py-1.5 border rounded-md shadow-sm text-sm font-medium transition-colors disabled:opacity-50 pointer-coarse:min-h-11;
}

/* The parent has to be positioned. While asking, all of the picture is covered,
   so a tap beside the buttons only cancels and doesn't open it. */
.on-picture {
  @apply absolute bottom-0 right-0 p-2;
}

.on-picture.asking {
  @apply inset-0 items-end justify-end;
  container-type: size;
}

/* A small picture has no room for two buttons side by side */
@container (width < 190px) {
  .on-picture .choices {
    @apply flex-col w-full h-full max-h-24;
  }
  .on-picture .choice {
    @apply flex-1 min-h-0 py-0;
  }
}

.on-picture .trash {
  @apply opacity-20 focus-visible:opacity-80;
}

*:hover > .on-picture .trash {
  @apply text-red-500 opacity-80;
}

/* Nothing to point with: always visible, on light and dark pictures */
@media (hover: none) {
  .on-picture .trash,
  *:hover > .on-picture .trash {
    @apply text-white opacity-90;
    filter: drop-shadow(0 0 2px rgb(0 0 0 / 0.9));
  }
}
</style>
