import { useRoute, useRouter } from 'vue-router'
import { startTrial } from '@/composables/useFirstUseNotice'
import i18n from '@/i18n'
import { useConfigStore } from '@/stores/config'
import { useDialogStore } from '@/stores/dialog'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { isPictureBlocked, pictureErrorKey } from '@/utils/pictureError'

/**
 * What the links of the product page ask for: "lang" keeps the language someone
 * has been reading, "samples" fills the diary with sample entries. A diary that
 * is in use is left alone.
 */
export function useProductLink(): () => Promise<void> {
  const route = useRoute()
  const router = useRouter()
  const config = useConfigStore()
  const entries = useEntriesStore()
  const lock = useLockStore()
  const dialog = useDialogStore()

  return async () => {
    await router.isReady()
    const { lang, samples } = route.query
    if (route.path !== '/' || (lang === undefined && samples === undefined)) return
    // A reload must not ask again
    await router.replace({ path: '/', query: { start: null } })
    if (await entries.checkHasEntries()) return
    if (lang === 'en' || lang === 'de') await config.saveLanguage(lang)
    if (samples === undefined || lock.locked) return
    try {
      const { addDemoDiary } = await import('@/services/demoDiary')
      await addDemoDiary(config.language)
      // They already chose to try it out
      startTrial()
    } catch (e) {
      console.error('Failed to load the sample entries', e)
      const key = isPictureBlocked(e) ? pictureErrorKey(e) : 'notice.samplesFailed'
      void dialog.alert(i18n.global.t(key))
    }
  }
}
