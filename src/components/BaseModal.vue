<script setup lang="ts">
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, watch, onBeforeUnmount } from 'vue'
import { useVisualViewport } from '@/composables/useKeyboardInset'
import { overlayStack } from '@/utils/overlayStack'

const props = withDefaults(defineProps<{
  title?: string
  maxWidth?: string
  showClose?: boolean
  isOpen?: boolean
  overflowVisible?: boolean
}>(), {
  maxWidth: 'max-w-2xl',
  showClose: true,
  isOpen: true,
  overflowVisible: false
})

const emit = defineEmits<{
  (e: 'close'): void
}>()

// The on-screen keyboard covers the page without resizing it, so while it is
// open the dialog gets only the part of the screen that is still visible.
const { inset, offsetTop } = useVisualViewport()
const visibleArea = computed(() =>
  inset.value > 0 ? { top: `${offsetTop.value}px`, bottom: `${inset.value}px` } : undefined,
)

// Register/Unregister with overlay stack
const overlayId = `modal-${Math.random().toString(36).substr(2, 9)}`

watch(() => props.isOpen, (isOpen) => {
  if (isOpen) {
    overlayStack.register(overlayId, () => emit('close'))
  } else {
    overlayStack.unregister(overlayId)
  }
}, { immediate: true })

onBeforeUnmount(() => {
  overlayStack.unregister(overlayId)
})
</script>

<template>
  <Teleport to="#modal-container">
    <Transition name="fade">
      <div
        v-if="isOpen"
        class="fixed inset-0 z-[700] flex justify-center bg-black/50 backdrop-blur-sm"
        :class="visibleArea ? 'items-start p-2' : 'items-center p-4'"
        :style="visibleArea"
        @click.self="emit('close')"
      >
        <div
          class="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full flex flex-col relative border border-gray-200 dark:border-gray-800 transition-all duration-300"
          :class="[maxWidth, overflowVisible ? 'overflow-visible' : 'overflow-hidden']"
          style="max-height: min(90vh, 100%)"
        >
          <!-- Header -->
          <div v-if="title || showClose" class="px-5 py-3 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center bg-white dark:bg-gray-900 z-20 rounded-t-xl">
            <h2 v-if="title" class="text-lg font-semibold text-gray-900 dark:text-gray-100">
              {{ title }}
            </h2>
            <div v-else />
            
            <button
              v-if="showClose"
              @click="emit('close')"
              :aria-label="$t('common.close')"
              class="tap-target p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
            >
              <XMarkIcon class="w-5 h-5" />
            </button>
          </div>

          <!-- Content -->
          <div class="flex-1" :class="overflowVisible ? 'overflow-visible' : 'overflow-y-auto custom-scrollbar'">
            <slot />
          </div>

          <!-- Optional Footer Slot -->
          <div v-if="$slots.footer" class="p-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: rgba(156, 163, 175, 0.3);
  border-radius: 3px;
}

.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background-color: rgba(156, 163, 175, 0.5);
}
</style>
