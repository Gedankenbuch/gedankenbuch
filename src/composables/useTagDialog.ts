import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDialogStore } from '@/stores/dialog'
import { usePagesStore } from '@/stores/pages'

type TagAction = 'rename' | 'collect'

/** The dialog opened from a tag's menu, to rename it or make a collection of it. */
export function useTagDialog() {
  const { t } = useI18n()
  const dialog = useDialogStore()
  const pagesStore = usePagesStore()
  const tagDialog = ref<{ action: TagAction; tag: string; count: number } | null>(null)

  async function openTagDialog(action: TagAction, tag: string): Promise<void> {
    try {
      const count = (await pagesStore.entriesByTag([tag])).get(tag)?.length ?? 0
      tagDialog.value = { action, tag, count }
    } catch (error) {
      console.error('Failed to count the entries of a tag:', error)
      dialog.alert(t('pages.failedToLoad'))
    }
  }

  return { tagDialog, openTagDialog }
}
