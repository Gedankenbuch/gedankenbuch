<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ShieldCheckIcon, ShieldExclamationIcon } from '@heroicons/vue/24/outline'
import { useSafetyStore } from '@/stores/safety'

defineProps<{ label?: boolean }>()

const { t } = useI18n()
const safety = useSafetyStore()

const summary = computed(() =>
  safety.state === 'warn' || safety.state === 'bad'
    ? t('safety.todo', { n: safety.todoCount }, safety.todoCount)
    : t(`safety.headline.${safety.state}`),
)
</script>

<!-- The menu's link to the safety check, in the color of its outcome -->
<template>
  <RouterLink
    :to="{ name: 'settings', params: { page: 'safety' } }"
    class="flex items-center gap-2"
    :title="summary"
    :aria-label="`${$t('safety.title')}: ${summary}`"
    data-test="safety-shield"
    :data-state="safety.state"
  >
    <!-- The shape differs too, for those who can't tell the colors apart -->
    <component
      :is="safety.state === 'warn' || safety.state === 'bad' ? ShieldExclamationIcon : ShieldCheckIcon"
      class="safety-shield no-global-icon-hover flex-shrink-0 -mx-0.5"
      :class="{
        'text-green-600 dark:text-green-400': safety.state === 'ok',
        'text-gray-400': safety.state === 'pending',
        'text-amber-600 dark:text-amber-400': safety.state === 'warn',
        'text-red-600 dark:text-red-400': safety.state === 'bad',
      }"
    />
    <span v-if="label" class="whitespace-nowrap">{{ $t('safety.title') }}</span>
  </RouterLink>
</template>

<style scoped>
/* A bit larger than the other icons; main.css sizes them, so no utility class */
.safety-shield[data-slot='icon'] {
  width: 1.25rem;
  height: 1.25rem;
}
</style>
