import { nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { until } from '@vueuse/core'
import { diaryOpen } from '@/composables/useFirstUseNotice'
import i18n from '@/i18n'
import { useDialogStore } from '@/stores/dialog'
import { useDraftsStore } from '@/stores/drafts'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import type { Entry } from '@/types'
import { isAudioAttachment } from '@/utils/audioAttachment'
import { editSession } from '@/utils/editSession'
import { askForPhotoDetails } from '@/utils/photoDetails'
import { pictureErrorKey } from '@/utils/pictureError'
import { pendingShares, sharedEntryText, type SharedContent } from '@/utils/sharedContent'

/** How much of a shared text the question shows */
const PREVIEW_LENGTH = 200

let opening = false

/**
 * Makes an entry of what other apps shared with the diary, and opens it for
 * writing. Call it whenever the diary becomes readable: until then a share waits.
 */
export function useSharedContent(): () => Promise<void> {
  const router = useRouter()
  const entriesStore = useEntriesStore()
  const lockStore = useLockStore()
  const drafts = useDraftsStore()
  const dialog = useDialogStore()

  const canWrite = () =>
    diaryOpen.value &&
    lockStore.initialized &&
    !lockStore.locked &&
    (!lockStore.encryptionEnabled || (!!lockStore.keyring && !lockStore.encryptionOffElsewhere))

  const hasUnsaved = () => Object.keys(drafts.restored).length > 0 || editSession.hasUnsaved()

  /** Waits for the timeline's own loading, which replaces the loaded entries. */
  async function timelineLoaded() {
    await router.isReady()
    await nextTick()
    if (!entriesStore.entries.length) await entriesStore.loadEntries()
    await until(() => entriesStore.loading).toBe(false)
    await nextTick()
  }

  /**
   * Any website can send a form to the address that Android's share menu uses,
   * and nothing in the request tells the two apart. So the user decides.
   */
  function isWanted(share: SharedContent): Promise<boolean> {
    const { t } = i18n.global
    const text = [share.title, share.text, share.url].filter(Boolean).join('\n')
    const preview = text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH)}…` : text
    const files = share.files.length ? t('share.files', share.files.length) : ''
    return dialog.open({
      type: 'confirm',
      title: t('share.confirmTitle'),
      message: [t('share.confirm'), preview, files].filter(Boolean).join('\n\n'),
      confirmText: t('share.add'),
      cancelText: t('share.discard'),
    })
  }

  async function addShare(share: SharedContent, show: boolean): Promise<Entry> {
    const isAudio = (file: File) => isAudioAttachment(file.name, file.type)
    const photo = share.files.find((file) => !isAudio(file))
    // Before the entry is added, as the date decides its place in the timeline
    const details = photo ? await askForPhotoDetails(photo) : null
    const entry = await entriesStore.addEntry(
      { timestamp: Date.now(), ...sharedEntryText(share), ...details },
      { show },
    )
    let failure: unknown
    for (const file of share.files) {
      try {
        if (isAudio(file)) await entriesStore.uploadEntryAudio(entry._id, file)
        else await entriesStore.uploadEntryImage(entry._id, file)
      } catch (error) {
        console.error('Failed to add shared file:', error)
        failure = error
      }
    }
    await share.remove()
    if (failure) await dialog.alert(i18n.global.t(pictureErrorKey(failure)))
    return entry
  }

  return async () => {
    if (opening || !canWrite()) return
    opening = true
    try {
      const shares = await pendingShares()
      if (!shares.length) return
      // Text left unsaved is open again after the start: leave it alone, and
      // the part of the timeline it is in
      let unsaved = hasUnsaved()
      await timelineLoaded()
      unsaved ||= hasUnsaved()

      let entry: Entry | undefined
      for (const share of shares) {
        if (await isWanted(share)) entry = await addShare(share, !unsaved)
        else await share.remove()
      }
      if (!entry) return
      if (unsaved) {
        await dialog.alert(i18n.global.t('share.savedAside'), i18n.global.t('share.savedAsideTitle'))
        return
      }
      if (router.currentRoute.value.name !== 'timeline') await router.push({ name: 'timeline' })
      entriesStore.editRequestId = entry._id
    } catch (error) {
      // It stays where it is, for the next start
      console.error('Failed to add shared content:', error)
      await dialog.alert(i18n.global.t('share.failed'), i18n.global.t('share.failedTitle'))
    } finally {
      opening = false
    }
  }
}
