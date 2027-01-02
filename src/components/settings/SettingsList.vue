<!-- All pages of the settings: on phones a page of its own, on wide screens beside the chosen one -->
<template>
  <nav :aria-label="$t('settings.title')">
    <RouterLink
      :to="to('safety')"
      class="flex items-center gap-3 p-3 rounded-xl"
      :class="CARD[safety.state]"
      :aria-current="current === 'safety' ? 'page' : undefined"
      data-test="settings-safety"
    >
      <component
        :is="safety.todoCount ? ShieldExclamationIcon : ShieldCheckIcon"
        class="settings-shield no-global-icon-hover shrink-0"
      />
      <span class="flex-1 min-w-0">
        <span class="block font-medium">{{ $t(`safety.headline.${safety.state}`) }}</span>
        <span v-if="safety.todoCount" class="block text-sm opacity-90">{{
          $t('safety.todo', { n: safety.todoCount }, safety.todoCount)
        }}</span>
      </span>
      <ChevronRightIcon class="@3xl:hidden shrink-0" />
    </RouterLink>

    <section v-for="group in SETTINGS_GROUPS" :key="group.id" class="mt-5 @3xl:mt-3">
      <h2 class="px-3 mb-1 text-sm text-gray-600 dark:text-gray-400">
        {{ $t(`settings.groups.${group.id}`) }}
      </h2>
      <ul
        class="rounded-xl bg-white dark:bg-gray-800 divide-y divide-gray-100 dark:divide-gray-700 @3xl:bg-transparent @3xl:dark:bg-transparent @3xl:divide-y-0"
      >
        <li v-for="page in group.pages" :key="page">
          <RouterLink
            :to="to(page)"
            class="flex items-center gap-3 px-3 py-1.5 min-h-12 @3xl:min-h-8 @3xl:py-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700/60"
            :class="current === page && '@3xl:bg-gray-200 @3xl:font-medium @3xl:dark:bg-gray-700'"
            :aria-current="current === page ? 'page' : undefined"
            :data-test="`settings-${page}`"
          >
            <component :is="ICONS[page]" class="settings-icon shrink-0" />
            <span class="flex-1 min-w-0">
              <span class="block">{{ $t(`settings.pages.${page}`) }}</span>
              <span class="block text-xs text-gray-500 dark:text-gray-400 @3xl:hidden">{{
                summary(page)
              }}</span>
            </span>
            <UpdateDot v-if="page === 'about'" class="static!" />
            <span
              v-if="attention(page)"
              role="img"
              :aria-label="$t('safety.groups.todo')"
              class="size-2.5 shrink-0 rounded-full"
              :class="attention(page) === 'bad' ? 'bg-red-600' : 'bg-amber-600'"
              data-test="settings-attention"
            />
            <ChevronRightIcon class="@3xl:hidden shrink-0 text-gray-400" />
          </RouterLink>
        </li>
      </ul>
    </section>
  </nav>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  ArchiveBoxIcon,
  ArrowDownTrayIcon,
  ArrowPathIcon,
  ArrowUpTrayIcon,
  ChartBarIcon,
  ChevronRightIcon,
  CircleStackIcon,
  InformationCircleIcon,
  KeyIcon,
  LanguageIcon,
  LockClosedIcon,
  MapPinIcon,
  PencilIcon,
  PuzzlePieceIcon,
  ShieldCheckIcon,
  ShieldExclamationIcon,
  SwatchIcon,
} from '@heroicons/vue/24/outline'
import { SETTINGS_GROUPS, type SettingsPage } from '@/data/settingsPages'
import { useSafetyStore } from '@/stores/safety'
import type { SafetyCheck } from '@/utils/safetyChecks'
import UpdateDot from '../UpdateDot.vue'

defineProps<{ current?: SettingsPage }>()

const ICONS = {
  lock: LockClosedIcon,
  sync: ArrowPathIcon,
  backup: ArchiveBoxIcon,
  look: SwatchIcon,
  writing: PencilIcon,
  places: MapPinIcon,
  language: LanguageIcon,
  integrations: PuzzlePieceIcon,
  statistics: ChartBarIcon,
  export: ArrowUpTrayIcon,
  import: ArrowDownTrayIcon,
  storage: CircleStackIcon,
  permissions: KeyIcon,
  about: InformationCircleIcon,
}
const CARD = {
  ok: 'bg-green-100 text-green-900 dark:bg-green-900/30 dark:text-green-200',
  pending: 'bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-200',
  warn: 'bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200',
  bad: 'bg-red-100 text-red-900 dark:bg-red-900/30 dark:text-red-200',
}
type Listed = keyof typeof ICONS

/** What the safety check looks at on each of these pages, the most telling last */
const CHECKS: Partial<Record<Listed, SafetyCheck['id'][]>> = {
  lock: ['autoLock', 'pin', 'encryption'],
  sync: ['https', 'sync', 'complete'],
  backup: ['backup'],
}
const LEVELS = ['bad', 'warn', 'pending', 'hint', 'ok']

const { t } = useI18n()
const safety = useSafetyStore()

const to = (page: SettingsPage) => ({ name: 'settings', params: { page } })

/** The check to mention: the most urgent one, or the most telling if all is well */
function check(page: Listed): SafetyCheck | undefined {
  const ids = CHECKS[page] ?? []
  return safety.checks
    .filter((c) => ids.includes(c.id))
    .sort(
      (a, b) =>
        LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || ids.indexOf(b.id) - ids.indexOf(a.id),
    )[0]
}

function summary(page: Listed): string {
  const found = check(page)
  return found
    ? t(`safety.checks.${found.id}.${found.result}.title`)
    : t(`settings.summaries.${page}`)
}

function attention(page: Listed): 'bad' | 'warn' | undefined {
  const level = check(page)?.level
  return level === 'bad' || level === 'warn' ? level : undefined
}
</script>

<style>
/* unlayered, like the rule in main.css that sets the size of all icons */
.settings-icon[data-slot='icon'] {
  width: 1.25rem;
  height: 1.25rem;
}
.settings-shield[data-slot='icon'] {
  width: 1.75rem;
  height: 1.75rem;
}
</style>
