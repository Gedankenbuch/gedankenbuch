<!-- The bar below stays in reach: its calendar button closes this too -->
<template>
  <div
    class="above-bottom-bar flex items-end"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-h-full overflow-y-auto rounded-t-2xl bg-gray-100 dark:bg-gray-800 pt-1 pb-3 shadow-lg"
      role="dialog"
      :aria-label="$t('nav.calendar')"
    >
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
