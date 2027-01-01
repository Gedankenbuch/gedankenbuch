import i18n from '@/i18n'
import { useConfigStore } from '@/stores/config'
import { useDialogStore } from '@/stores/dialog'
import type { Entry } from '@/types'
import { entryDate, type FixedMoment } from './entryTime'
import { extractExifDate, extractExifLocation, reverseGeocode } from './exif'
import { timeLocale } from './timeFormat'

type PhotoDetails = Pick<Partial<Entry>, 'timestamp' | 'utcOffset' | 'location'>
type Coordinates = { latitude: number; longitude: number }

/** Offers to use the date and place a photo was taken for its entry. */
export async function askForPhotoDetails(file: File): Promise<PhotoDetails | null> {
  const [taken, coords] = await Promise.all([extractExifDate(file), extractExifLocation(file)])
  return offerPhotoDetails(taken, coords)
}

/** What an entry takes over from a photo; the place is looked up by name. */
export async function photoDetails(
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
  const changes = await photoDetails(taken, coords)
  const detailsParts: string[] = []
  const fieldParts: string[] = []

  if (taken) {
    const clockLocale = timeLocale(locale.value, useConfigStore().timeFormat)
    detailsParts.push(t('entry.takenOn', { date: entryDate(taken).toLocaleString(clockLocale) }))
    fieldParts.push(t('entry.fieldDate'))
  }
  if (changes.location) {
    const location = changes.location.name || changes.location.address
    detailsParts.push(t(taken ? 'entry.atLocation' : 'entry.takenAt', { location }))
    fieldParts.push(t('entry.fieldLocation'))
  }

  const apply = await useDialogStore().open({
    type: 'confirm',
    title: t('entry.imageUpdateTitle'),
    message: t(count > 1 ? 'entry.imagesUpdatePrompt' : 'entry.imageUpdatePrompt', {
      details: detailsParts.join(' '),
      fields: fieldParts.length === 2 ? t('entry.dateAndLocation') : fieldParts[0],
    }),
    confirmText: t('entry.imageUpdateConfirm'),
    cancelText: t('entry.imageUpdateCancel'),
  })
  return apply ? changes : null
}
