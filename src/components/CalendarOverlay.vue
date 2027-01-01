<template>
  <div
    class="fixed inset-0 bg-black/50 flex items-center justify-center z-[150]"
    @click.self="emit('close')"
  >
    <div
      class="relative bg-white dark:bg-gray-800 rounded p-4 max-h-[90vh] overflow-y-auto"
    >
      <button
        class="tap-target absolute top-1 right-1 text-gray-700 dark:text-gray-300"
        @click="emit('close')"
        :aria-label="$t('common.close')"
      >
        <XMarkIcon class="w-6 h-6" />
      </button>
      <EntryCalendar show-controls @navigate="emit('close')" />
      <div class="flex justify-center">
        <button type="button" class="btn-secondary min-h-11" data-test="calendar-life" @click="openLife">
          {{ $t('life.seeWholeLife') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import EntryCalendar from './EntryCalendar.vue'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { overlayStack } from '@/utils/overlayStack'
import { onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'

const emit = defineEmits<{ (e: 'close'): void }>()

const router = useRouter()

async function openLife() {
  await router.push({ name: 'life' })
  emit('close')
}

// Register with overlay stack
const overlayId = 'calendar-overlay'

onMounted(() => {
    overlayStack.register(overlayId, () => emit('close'))
})

onBeforeUnmount(() => {
    overlayStack.unregister(overlayId)
})
</script>

<style scoped></style>
