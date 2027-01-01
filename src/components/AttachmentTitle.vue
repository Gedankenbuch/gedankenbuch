<template>
  <input
    v-if="editing"
    ref="input"
    v-model="text"
    type="text"
    maxlength="200"
    enterkeyhint="done"
    class="w-full min-w-0 bg-transparent border-0 border-b border-current/40 focus:border-current focus:outline-none px-0 py-1 text-base [text-align:inherit] pointer-coarse:min-h-11"
    :placeholder="placeholder"
    :aria-label="placeholder"
    data-test="attachment-title-input"
    @blur="save()"
    @keydown.stop
    @keydown.enter.prevent="onEnter"
    @keydown.escape.prevent="stop(true)"
    @touchstart.stop
    @touchend.stop
  />
  <button
    v-else-if="editable"
    ref="button"
    type="button"
    class="inline-flex max-w-full min-w-0 items-center gap-1.5 text-left pointer-coarse:min-h-11 hover:opacity-80"
    :title="title ? $t('attachments.change') : placeholder"
    data-test="attachment-title"
    @click="start"
  >
    <span class="min-w-0 break-words" :class="title ? 'text-base' : 'text-sm opacity-70'">{{
      title || fallback || placeholder
    }}</span>
    <PencilIcon class="shrink-0 opacity-60" />
  </button>
  <span v-else-if="title" class="break-words" data-test="attachment-title">{{ title }}</span>
</template>

<script setup lang="ts">
/** The user's title of a file of an entry, which turns into a text field when pressed. */
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { PencilIcon } from '@heroicons/vue/24/outline'
import type { Entry } from '@/types'
import { useEntriesStore } from '@/stores/entries'
import { useDialogStore } from '@/stores/dialog'

const props = defineProps<{
  entry: Entry
  /** Of the attachment */
  name: string
  /** Asks for a title */
  placeholder: string
  /** Shown while there is no title, in place of `placeholder` */
  fallback?: string
  editable?: boolean
}>()

const { t } = useI18n()
const entriesStore = useEntriesStore()
const dialog = useDialogStore()

const title = computed(() => props.entry.attachmentTitles?.[props.name] ?? '')
const editing = ref(false)
const text = ref('')
let saving = false
const input = useTemplateRef<HTMLInputElement>('input')
const button = useTemplateRef<HTMLButtonElement>('button')

async function start(): Promise<void> {
  text.value = title.value
  editing.value = true
  await nextTick()
  input.value?.focus()
}

async function stop(refocus = false): Promise<void> {
  editing.value = false
  if (!refocus) return
  await nextTick()
  button.value?.focus()
}

function onEnter(event: KeyboardEvent): void {
  if (!event.isComposing) void save(true)
}

/** Also when the field loses the focus, like the title of an entry. */
async function save(refocus = false): Promise<void> {
  if (!editing.value || saving) return
  if (text.value.trim() === title.value) return stop(refocus)
  saving = true
  try {
    await entriesStore.setAttachmentTitle(props.entry._id, props.name, text.value)
    await nextTick() // the saved title reaches `entry` with the next render
    await stop(refocus)
  } catch (error) {
    // The field stays open, so the text isn't lost
    console.error('Failed to save the title of an attachment:', error)
    dialog.alert(t('entry.failedToSave'))
  } finally {
    saving = false
  }
}
</script>
