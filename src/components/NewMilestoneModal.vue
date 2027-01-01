<template>
  <BaseModal :title="$t('milestones.new')" max-width="max-w-lg" @close="emit('close')">
    <form class="p-6 space-y-4" @submit.prevent="create">
      <label class="block">
        <span class="block text-sm font-medium mb-1">{{ $t('milestones.what') }}</span>
        <input ref="titleInput" v-model="title" class="input-field" data-test="milestone-title" />
      </label>
      <PartialDateInput
        v-model="date"
        :label="$t('milestones.when')"
        :hint="$t('milestones.dateHint')"
      />
      <p
        v-if="outOfRange"
        class="text-xs text-red-600 dark:text-red-400"
        data-test="milestone-range"
      >
        {{ $t('milestones.outOfRange', { min: MIN_YEAR }) }}
      </p>
      <p v-if="failed" class="text-sm text-red-600 dark:text-red-400" role="alert">
        {{ $t('milestones.failedToSave') }}
      </p>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" @click="emit('close')">
          {{ $t('common.cancel') }}
        </button>
        <button
          type="submit"
          class="btn-primary"
          :disabled="!canCreate"
          data-test="milestone-create"
        >
          {{ $t('milestones.create') }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useEntriesStore } from '@/stores/entries'
import { MIN_YEAR } from '@/utils/lifeEvents'
import { parsePartialDate } from '@/utils/partialDate'
import BaseModal from './BaseModal.vue'
import PartialDateInput from './PartialDateInput.vue'

const emit = defineEmits<{ (e: 'close'): void; (e: 'created'): void }>()

const entriesStore = useEntriesStore()

const title = ref('')
const date = ref<string | null>('')

const time = computed(() => {
  const { year, month, day } = parsePartialDate(date.value ?? undefined) ?? {}
  if (year === undefined || month === undefined || day === undefined) return null
  // Noon, so the entry is on the same day in the timeline
  return new Date(year, month - 1, day, 12)
})
const outOfRange = computed(
  () =>
    !!time.value &&
    (time.value.getFullYear() < MIN_YEAR || new Date(time.value).setHours(0) > Date.now()),
)

const busy = ref(false)
const failed = ref(false)
const canCreate = computed(
  () => !busy.value && !!title.value.trim() && !!time.value && !outOfRange.value,
)

async function create(): Promise<void> {
  if (!canCreate.value) return
  busy.value = true
  failed.value = false
  try {
    await entriesStore.addEntry(
      { timestamp: time.value!.getTime(), title: title.value.trim(), milestone: true },
      { show: false },
    )
    emit('created')
  } catch (e) {
    console.error('Failed to add a milestone', e)
    failed.value = true
  } finally {
    busy.value = false
  }
}

const titleInput = useTemplateRef<HTMLInputElement>('titleInput')
onMounted(() => titleInput.value?.focus())
</script>
