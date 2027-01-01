<template>
  <BaseModal :title="$t('life.setup.title')" max-width="max-w-lg" @close="emit('close')">
    <form class="p-6 space-y-4" @submit.prevent="save">
      <label v-if="people.length" class="block">
        <span class="block text-sm font-medium mb-1">{{ $t('life.setup.who') }}</span>
        <select v-model="personId" class="input-field" data-test="me-person">
          <option value="">{{ $t('life.setup.newPerson') }}</option>
          <option v-for="p in people" :key="p._id" :value="p._id">
            {{ p.title || p.tag || $t('common.untitled') }}
          </option>
        </select>
      </label>
      <label v-if="!person" class="block">
        <span class="block text-sm font-medium mb-1">{{ $t('life.setup.name') }}</span>
        <input v-model="name" class="input-field" autocomplete="off" data-test="me-name" />
      </label>
      <PartialDateInput
        :key="personId"
        v-model="born"
        :label="$t('pages.born')"
        :hint="$t('life.setup.bornHint')"
      />
      <p v-if="failed" class="text-sm text-red-600 dark:text-red-400" role="alert">
        {{ $t('pages.failedToSave') }}
      </p>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" @click="emit('close')">
          {{ $t('common.cancel') }}
        </button>
        <button type="submit" class="btn-primary" :disabled="!canSave" data-test="me-save">
          {{ $t('life.setup.save') }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { usePagesStore } from '@/stores/pages'
import BaseModal from './BaseModal.vue'
import PartialDateInput from './PartialDateInput.vue'

/** Makes a page the own one of the diary's keeper: a person's, or a new one. */
const emit = defineEmits<{ (e: 'close'): void }>()

const pagesStore = usePagesStore()

const people = computed(() =>
  pagesStore.pages
    .filter((p) => p.kind === 'person')
    .sort((a, b) => a.title.localeCompare(b.title)),
)
const personId = ref('')
const person = computed(() => people.value.find((p) => p._id === personId.value))
const name = ref('')
const born = ref<string | null>('')
watch(personId, () => (born.value = person.value?.born ?? ''), { flush: 'sync' })

const saving = ref(false)
const failed = ref(false)
const canSave = computed(
  () => !saving.value && born.value !== null && (!!person.value || !!name.value.trim()),
)

async function save(): Promise<void> {
  if (!canSave.value) return
  saving.value = true
  failed.value = false
  const fields = { born: born.value || undefined, self: true }
  try {
    if (person.value) await pagesStore.update(person.value._id, fields)
    else {
      await pagesStore.create({ kind: 'person', title: name.value.trim(), content: '', ...fields })
    }
    emit('close')
  } catch (e) {
    console.error('Failed to set up the own page', e)
    failed.value = true
  } finally {
    saving.value = false
  }
}
</script>
