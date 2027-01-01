import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { getPhotoFile, photoMoment, type ImmichAuth, type ImmichPhoto } from '@/services/immich'
import { useEntriesStore } from '@/stores/entries'
import { editSession } from '@/utils/editSession'
import { newEntryDetails } from '@/utils/photoDetails'

/** Whether the picker that starts a new entry from Immich photos is open */
export const newFromImmichOpen = ref(false)
/** The day it begins with (YYYY-MM-DD), if not today */
export const newFromImmichDay = ref<string>()

export function useNewFromImmich() {
  const router = useRouter()
  const entriesStore = useEntriesStore()

  async function openDay(day?: string): Promise<void> {
    // Don't drop another entry's unsaved text
    if (!(await editSession.leave())) return
    newFromImmichDay.value = day
    newFromImmichOpen.value = true
  }

  /** Opens the entry the photos went to, if there is one, for writing. */
  async function finish(entryId?: string): Promise<void> {
    newFromImmichOpen.value = false
    if (!entryId) return
    if (router.currentRoute.value.name !== 'timeline') await router.push({ name: 'timeline' })
    entriesStore.editRequestId = entryId
  }

  /** Starts an entry with one photo, at its time and place, without the picker. */
  async function startWith(auth: ImmichAuth, photo: ImmichPhoto): Promise<void> {
    if (!(await editSession.leave())) return
    // First, so that nothing is left behind if Immich can't be reached
    const file = await getPhotoFile(auth, photo)
    const details = await newEntryDetails(photoMoment(photo), photo.place)
    // Something else can have been opened for writing meanwhile
    if (!(await editSession.leave())) return
    const entry = await entriesStore.addEntry({
      timestamp: Date.now(),
      title: '',
      content: '',
      ...details,
    })
    try {
      await entriesStore.uploadEntryImages((store) => store(entry._id, file, photo.id))
    } finally {
      await finish(entry._id)
    }
  }

  return { open: () => openDay(), openDay, finish, startWith }
}
