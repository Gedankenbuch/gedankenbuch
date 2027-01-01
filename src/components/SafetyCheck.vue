<template>
  <div class="space-y-8" data-test="safety-check">
    <div class="flex items-center gap-4 p-4 rounded-lg border" :class="banner" role="status">
      <component
        :is="todo.length ? ShieldExclamationIcon : ShieldCheckIcon"
        class="safety-shield-large no-global-icon-hover shrink-0"
      />
      <div>
        <p class="text-lg font-medium">{{ $t(`safety.headline.${safety.state}`) }}</p>
        <p class="text-sm opacity-90">
          {{
            todo.length
              ? $t('safety.todo', { n: todo.length }, todo.length)
              : $t('safety.description')
          }}
        </p>
      </div>
    </div>

    <section v-for="group in groups" :key="group.id" class="space-y-2">
      <h3 class="text-sm font-medium text-gray-500 dark:text-gray-400">
        {{ $t(`safety.groups.${group.id}`) }}
      </h3>
      <ul class="divide-y divide-gray-100 dark:divide-gray-800">
        <li
          v-for="check in group.checks"
          :key="check.id"
          class="flex flex-wrap items-start gap-x-3 gap-y-2 py-3"
          :data-test="`safety-${check.id}`"
          :data-level="check.level"
        >
          <component
            :is="ICONS[check.level]"
            class="safety-check-icon no-global-icon-hover shrink-0 mt-0.5"
            :class="COLORS[check.level]"
          />
          <div class="flex-1 min-w-48">
            <p class="text-base font-medium text-gray-900 dark:text-gray-100">
              {{ text(check, 'title') }}
            </p>
            <p class="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
              {{ text(check, 'detail') }}
            </p>
            <p
              v-if="check.id === 'storage' && persistRefused"
              class="text-sm text-amber-700 dark:text-amber-400 mt-1"
            >
              {{ $t('safety.persistRefused') }}
            </p>
          </div>
          <button
            v-if="check.action"
            type="button"
            class="btn-secondary shrink-0 ml-8 sm:ml-0"
            :disabled="check.action.kind === 'compare' && safety.comparing"
            @click="run(check.action)"
          >
            {{
              check.action.kind === 'compare' && safety.comparing
                ? $t('common.processing')
                : $t(`safety.checks.${check.id}.action`)
            }}
          </button>
        </li>
      </ul>
    </section>

    <PermissionList />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  CheckCircleIcon,
  ClockIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  ShieldCheckIcon,
  ShieldExclamationIcon,
} from '@heroicons/vue/24/outline'
import PermissionList from './PermissionList.vue'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { openReleaseNotes } from '@/release'
import { useSafetyStore } from '@/stores/safety'
import type { SafetyAction, SafetyCheck, SafetyLevel } from '@/utils/safetyChecks'

const emit = defineEmits<{ (e: 'openTab', tab: string): void }>()

const ICONS = {
  ok: CheckCircleIcon,
  hint: InformationCircleIcon,
  pending: ClockIcon,
  warn: ExclamationTriangleIcon,
  bad: ExclamationCircleIcon,
}
const COLORS: Record<SafetyLevel, string> = {
  ok: 'text-green-600 dark:text-green-400',
  hint: 'text-gray-500 dark:text-gray-400',
  pending: 'text-gray-400',
  warn: 'text-amber-600 dark:text-amber-400',
  bad: 'text-red-600 dark:text-red-400',
}

const { t } = useI18n()
const clockLocale = useTimeLocale()
const safety = useSafetyStore()
const persistRefused = ref(false)

const withLevel = (...levels: SafetyLevel[]) =>
  levels.flatMap((level) => safety.checks.filter((c) => c.level === level))

// The most urgent first
const todo = computed(() => withLevel('bad', 'warn'))
const groups = computed(() =>
  [
    { id: 'todo', checks: todo.value },
    { id: 'pending', checks: withLevel('pending') },
    { id: 'hint', checks: withLevel('hint') },
    { id: 'ok', checks: withLevel('ok') },
  ].filter((g) => g.checks.length),
)

const banner = computed(
  () =>
    ({
      ok: 'bg-green-50 border-green-200 text-green-800 dark:bg-green-900/10 dark:border-green-900/50 dark:text-green-300',
      pending:
        'bg-gray-50 border-gray-200 text-gray-700 dark:bg-gray-800/50 dark:border-gray-700 dark:text-gray-300',
      warn: 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-900/10 dark:border-amber-900/50 dark:text-amber-300',
      bad: 'bg-red-50 border-red-200 text-red-800 dark:bg-red-900/10 dark:border-red-900/50 dark:text-red-300',
    })[safety.state],
)

function text(check: SafetyCheck, part: 'title' | 'detail'): string {
  const params: Record<string, string | number> = { ...check.params }
  if (check.date) {
    // The sync check is from today; a backup is days or months old
    params.date = new Intl.DateTimeFormat(
      clockLocale.value,
      check.id === 'backup' ? { dateStyle: 'long' } : { timeStyle: 'short' },
    ).format(check.date)
  }
  const key = `safety.checks.${check.id}.${check.result}.${part}`
  return typeof params.n === 'number' ? t(key, params, params.n) : t(key, params)
}

async function run(action: SafetyAction) {
  if (action.kind === 'tab') emit('openTab', action.tab)
  else if (action.kind === 'compare') {
    // The outcome, also a failure, shows in the list
    await safety.compareWithServer().catch((e) => console.warn('Sync check failed', e))
  } else if (action.kind === 'update') openReleaseNotes('new')
  else persistRefused.value = !(await safety.requestPersistence())
}

onMounted(() => safety.refresh())
</script>

<style scoped>
/* main.css sizes all icons, so utility classes don't apply */
.safety-shield-large[data-slot='icon'] {
  width: 2.5rem;
  height: 2.5rem;
}
.safety-check-icon[data-slot='icon'] {
  width: 1.25rem;
  height: 1.25rem;
}
</style>
