<template>
  <div class="space-y-6">
    <SettingChoice
      id="font"
      v-model="font"
      :title="$t('settings.general.font')"
      :hint="$t('settings.general.fontDescription')"
      :options="fonts"
    />
    <SettingRow
      :title="$t('settings.general.typewriterMode')"
      :hint="$t('settings.general.typewriterModeDescription')"
      label-for="typewriter-mode"
    >
      <input id="typewriter-mode" v-model="typewriter" type="checkbox" class="on-off" />
    </SettingRow>
    <!-- Shortcuts need a keyboard, so not on phones -->
    <SettingRow
      :title="$t('shortcuts.title')"
      :hint="$t('shortcuts.settingsHint')"
      class="hidden! md:flex!"
    >
      <button
        type="button"
        class="btn-secondary shrink-0"
        data-test="show-shortcuts"
        @click="shortcutsOpen = true"
      >
        {{ $t('shortcuts.showAll') }}
      </button>
    </SettingRow>
    <WritingReminderSettings />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { shortcutsOpen } from '@/composables/useAppShortcuts'
import { useConfigStore } from '@/stores/config'
import WritingReminderSettings from '../WritingReminderSettings.vue'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

const config = useConfigStore()

const fonts = [
  { id: 'serif', label: 'Classic' },
  { id: 'ibm-plex', label: 'Plex' },
  { id: 'sans', label: 'Modern' },
].map((font) => ({ ...font, style: { fontFamily: `var(--font-${font.id})` } }))
const font = computed({
  get: () => config.font,
  set: (value: string) => config.saveFont(value),
})

const typewriter = computed({
  get: () => config.typewriterMode,
  set: (value: boolean) => config.saveTypewriterMode(value),
})
</script>
