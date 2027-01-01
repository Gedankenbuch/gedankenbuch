<template>
  <div
    v-if="shown"
    class="mx-2.5 mt-2 mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-900/10 dark:text-amber-200"
    role="status"
    data-test="backup-hint"
  >
    <span class="min-w-40 flex-1">
      {{
        $t(
          backup.running
            ? 'backup.keepOpen'
            : failed
              ? 'backup.hint.failed'
              : 'backup.hint.waiting',
        )
      }}
    </span>
    <template v-if="!backup.running">
      <RouterLink v-if="failed" to="/settings?tab=backup" class="btn-secondary">
        {{ $t('backup.hint.fix') }}
      </RouterLink>
      <button v-else type="button" class="btn-secondary" data-test="backup-hint-now" @click="save">
        {{ $t(backup.downloadDue ? 'backup.download' : 'backup.now') }}
      </button>
      <button
        type="button"
        class="tap-target p-1"
        :title="$t('backup.hint.dismiss')"
        :aria-label="$t('backup.hint.dismiss')"
        @click="dismissed = true"
      >
        <XMarkIcon />
      </button>
    </template>
  </div>
</template>

<script lang="ts">
import { ref } from 'vue'

// Until the app starts again
const dismissed = ref(false)
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { useBackupDownload } from '@/composables/useBackupDownload'
import { useBackupStore } from '@/stores/backup'
import { useDialogStore } from '@/stores/dialog'

/** Speaks up only if a backup needs the user. */
const backup = useBackupStore()
const dialog = useDialogStore()
const { t } = useI18n()
const downloadBackup = useBackupDownload()
const failed = computed(() => backup.state === 'failed')
const shown = computed(
  () => !dismissed.value && (failed.value || backup.downloadDue || backup.state === 'waiting'),
)

async function save() {
  if (!backup.downloadDue) return void backup.backUp(true)
  await downloadBackup().catch(() => dialog.alert(t('backup.exportFailed')))
}
</script>
