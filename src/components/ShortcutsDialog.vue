<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from './BaseModal.vue'
import { SHORTCUT_KEYS, keyNames } from '@/utils/shortcuts'

defineProps<{ isOpen: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const { t } = useI18n()

const groups = computed(() => [
  {
    title: t('shortcuts.app'),
    items: [
      { label: t('shortcuts.search'), keys: SHORTCUT_KEYS.search },
      { label: t('common.addEntry'), keys: SHORTCUT_KEYS.newEntry },
      { label: t('common.lockDiary'), keys: SHORTCUT_KEYS.lock },
      { label: t('common.toggleDrawer'), keys: SHORTCUT_KEYS.sidebar },
      { label: t('common.toggleFocusMode'), keys: SHORTCUT_KEYS.focusMode },
      { label: t('shortcuts.previousNext'), keys: 'Ctrl+← / →' },
      { label: t('shortcuts.close'), keys: 'Esc' },
      { label: t('shortcuts.showList'), keys: SHORTCUT_KEYS.help },
    ],
  },
  {
    title: t('shortcuts.writing'),
    items: [
      { label: t('common.save'), keys: 'Mod+Enter' },
      { label: t('common.cancel'), keys: 'Esc' },
      { label: t('shortcuts.undo'), keys: 'Mod+Z' },
      { label: t('shortcuts.redo'), keys: 'Mod+Shift+Z' },
      { label: t('shortcuts.lineBreak'), keys: 'Shift+Enter' },
      { label: t('shortcuts.toTitle'), keys: '↑' },
    ],
  },
  {
    title: t('shortcuts.formatting'),
    items: [
      { label: t('shortcuts.bold'), keys: 'Mod+B', typed: '**…**' },
      { label: t('shortcuts.italic'), keys: 'Mod+I', typed: '*…*' },
      { label: t('shortcuts.underline'), keys: 'Mod+U' },
      { label: t('shortcuts.strike'), keys: 'Mod+Shift+S', typed: '~~…~~' },
      { label: t('shortcuts.heading'), keys: 'Mod+Alt+1', typed: '#' },
      { label: t('shortcuts.bulletList'), keys: 'Mod+Shift+8', typed: '-' },
      { label: t('shortcuts.numberedList'), keys: 'Mod+Shift+7', typed: '1.' },
      { label: t('shortcuts.quote'), keys: 'Mod+Shift+B', typed: '>' },
    ],
  },
])
</script>

<template>
  <BaseModal
    :is-open="isOpen"
    :title="$t('shortcuts.title')"
    max-width="max-w-4xl"
    @close="emit('close')"
  >
    <div class="p-5 grid gap-x-10 gap-y-6 md:grid-cols-2" data-test="shortcuts-dialog">
      <section
        v-for="(group, index) in groups"
        :key="group.title"
        :class="index === 2 && 'md:col-start-2 md:row-start-1 md:row-span-2'"
      >
        <h3 class="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
          {{ group.title }}
        </h3>
        <dl class="text-sm text-gray-700 dark:text-gray-300">
          <div
            v-for="item in group.items"
            :key="item.label"
            class="flex items-center justify-between gap-4 py-1.5"
          >
            <dt>{{ item.label }}</dt>
            <dd class="flex items-center gap-1 whitespace-nowrap">
              <kbd
                v-for="key in keyNames(item.keys)"
                :key="key"
                class="px-1.5 py-0.5 rounded border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-800 text-xs"
                >{{ key }}</kbd
              >
              <template v-if="'typed' in item && item.typed">
                <span class="mx-1 text-xs text-gray-500 dark:text-gray-400">{{
                  $t('shortcuts.orType')
                }}</span>
                <code class="text-xs">{{ item.typed }}</code>
              </template>
            </dd>
          </div>
        </dl>
      </section>
    </div>
  </BaseModal>
</template>
