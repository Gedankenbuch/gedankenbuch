<template>
  <div class="space-y-6">
    <div>
      <p class="text-sm text-gray-500 mb-3">
        {{ $t('settings.system.currentVersion') }}:
        <span class="font-mono text-gray-700 dark:text-gray-300">{{ version }}</span>
      </p>
      <UpdateNotice class="mb-3 max-w-md" />
      <p v-if="!newVersion && selfHosted && !newestVersion" class="text-sm text-gray-500 mb-3">
        {{ $t('settings.system.noReleaseCheck') }}
      </p>

      <div class="flex flex-wrap gap-2">
        <button
          class="btn-secondary"
          :class="{ '!bg-green-50 !text-green-700 !border-green-200': showUpToDate }"
          @click="handleCheckForUpdates"
          :disabled="isChecking || showUpToDate"
        >
          <ArrowPathIcon v-if="isChecking" class="w-4 h-4 animate-spin mr-2" />
          <CheckCircleIcon v-else-if="showUpToDate" class="w-4 h-4 mr-2" />
          <span v-if="isChecking">{{ $t('common.loading') }}</span>
          <span v-else-if="showUpToDate">{{ $t('settings.system.upToDate') }}</span>
          <span v-else>{{ $t('settings.system.checkForUpdates') }}</span>
        </button>
      </div>
    </div>
    <LegalLinks class="text-sm text-gray-600 dark:text-gray-400" />
    <SettingRow :title="$t('credits.title')" :hint="$t('credits.settingsHint')">
      <RouterLink to="/docs/credits" class="btn-secondary shrink-0" data-test="show-credits">
        {{ $t('credits.show') }}
      </RouterLink>
    </SettingRow>
    <ChangelogList class="pt-6 border-t border-gray-200 dark:border-gray-800" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowPathIcon, CheckCircleIcon } from '@heroicons/vue/24/outline'
import { checkForUpdates } from '@/pwa'
import { newVersion } from '@/release'
import { newestVersion, selfHosted } from '@/selfHost'
import ChangelogList from '../ChangelogList.vue'
import LegalLinks from '../LegalLinks.vue'
import UpdateNotice from '../UpdateNotice.vue'
import SettingRow from './SettingRow.vue'

const version = __APP_VERSION__
const isChecking = ref(false)
const showUpToDate = ref(false)

const handleCheckForUpdates = async () => {
  isChecking.value = true
  showUpToDate.value = false

  try {
    await Promise.all([checkForUpdates(), new Promise((resolve) => setTimeout(resolve, 800))])

    // On a server that hasn't got the newest version, nothing is up to date
    if (!newVersion.value) {
      showUpToDate.value = true
      setTimeout(() => {
        showUpToDate.value = false
      }, 3000)
    }
  } catch (e) {
    console.error('Update check failed', e)
  } finally {
    isChecking.value = false
  }
}
</script>
