import i18n from '@/i18n'
import { reverseGeocode } from '@/services/places'
import { useConfigStore } from '@/stores/config'
import { useDialogStore } from '@/stores/dialog'
import type { Entry } from '@/types'
import { entryDate, type FixedMoment } from './entryTime'
import { extractExifDate, extractExifLocation } from './exif'
import { timeLocale } from './timeFormat'

type PhotoDetails = Pick<Partial<Entry>, 'timestamp' | 'utcOffset' | 'location'>
type Coordinates = { latitude: number; longitude: number }

/** Offers to use the date and place a photo was taken for its entry. */
export async function askForPhotoDetails(file: File): Promise<PhotoDetails | null> {
  const [taken, coords] = await Promise.all([extractExifDate(file), extractExifLocation(file)])
  return offerPhotoDetails(taken, coords)
}

/** What an entry takes over from a photo. Looking up the place sends its coordinates. */
async function photoDetails(
  taken: FixedMoment | null,
  coords: Coordinates | null,
): Promise<PhotoDetails> {
  const changes: PhotoDetails = { ...taken }
  if (coords) {
    const { latitude, longitude } = coords
    changes.location = { latitude, longitude, address: `${latitude}, ${longitude}` }
    try {
      const geo = await reverseGeocode(latitude, longitude)
      changes.location.address = geo.address
      if (geo.name) changes.location.name = geo.name
    } catch (err) {
      console.error('Failed to reverse geocode location', err)
    }
  }
  return changes
}

/** Asks before the coordinates leave the device to find the name of the place. */
function ask(message: string): Promise<boolean> {
  const { t } = i18n.global
  return useDialogStore().open({
    type: 'confirm',
    title: t('entry.imageUpdateTitle'),
    message,
    confirmText: t('entry.imageUpdateConfirm'),
    cancelText: t('entry.imageUpdateCancel'),
  })
}

/**
 * Asks whether to use this date and place for an entry. Resolves to the
 * changes to make, or null if there are none or the user declined.
 */
export async function offerPhotoDetails(
  taken: FixedMoment | null,
  coords: Coordinates | null,
  count = 1,
): Promise<PhotoDetails | null> {
  if (!taken && !coords) return null
  const { t, locale } = i18n.global
  const parts: string[] = []

  if (taken) {
    const clockLocale = timeLocale(locale.value, useConfigStore().timeFormat)
    const date = entryDate(taken).toLocaleString(clockLocale)
    parts.push(
      t(count > 1 ? 'entry.imagesUpdatePrompt' : 'entry.imageUpdatePrompt', {
        details: t('entry.takenOn', { date }),
        fields: t(coords ? 'entry.dateAndLocation' : 'entry.fieldDate'),
      }),
    )
  } else {
    parts.push(t('entry.photoPlacePrompt'))
  }
  if (coords) parts.push(t('entry.photoPlaceLookup'))

  return (await ask(parts.join('\n\n'))) ? photoDetails(taken, coords) : null
}

/** For an entry that begins with a photo: takes its time, and asks about its place. */
export async function newEntryDetails(
  taken: FixedMoment | null,
  coords: Coordinates | null,
): Promise<PhotoDetails> {
  const { t } = i18n.global
  const usePlace =
    !!coords && (await ask([t('entry.photoPlacePrompt'), t('entry.photoPlaceLookup')].join('\n\n')))
  return photoDetails(taken, usePlace ? coords : null)
}
