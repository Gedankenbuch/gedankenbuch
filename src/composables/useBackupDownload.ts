import { backupFileName } from '@/services/backup'
import { useBackupStore } from '@/stores/backup'
import { openSaveTarget, type SaveTarget } from '@/utils/saveFile'

/**
 * Downloads a backup. Call it from a click, as the browser may ask where to.
 * Returns the number of entries in it, null if the user cancelled, and throws
 * if it failed.
 */
export function useBackupDownload() {
  const backup = useBackupStore()

  return async (): Promise<number | null> => {
    let target: SaveTarget | null = null
    try {
      target = await openSaveTarget(
        backupFileName(),
        'Gedankenbuch backup',
        'application/octet-stream',
      )
      if (!target) return null
      const { entries, seq } = await backup.download(target.sink)
      target.done()
      // The backup is fine even if noting it fails
      await backup
        .noteDownload(seq)
        .catch((e) => console.error('Failed to save the backup date', e))
      return entries
    } catch (e) {
      console.error('Backup failed', e)
      await target?.discard()
      throw e
    }
  }
}
