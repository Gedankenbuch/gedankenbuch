<!-- One setting: its name on the left, its control on the right, or below it where there is no room -->
<template>
  <div class="flex items-center justify-between gap-x-4 gap-y-2" :class="wrap && 'flex-wrap'">
    <div class="min-w-0" :class="wrap && 'flex-[1_1_12rem]'">
      <component
        :is="labelFor ? 'label' : 'p'"
        :id="labelId"
        :for="labelFor"
        class="block text-base font-medium text-gray-900 dark:text-gray-100"
        >{{ title }}</component
      >
      <p v-if="hint" class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{{ hint }}</p>
    </div>
    <slot />
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; hint?: string; labelFor?: string; labelId?: string; wrap?: boolean }>()
</script>
