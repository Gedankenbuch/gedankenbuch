import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { getPhotoFile, ImmichError } from '@/services/immich'
import { newFromImmichDay, newFromImmichOpen } from '@/composables/useNewFromImmich'
import PhotoDays from '../PhotoDays.vue'

const store = vi.hoisted(() => ({
  editRequestId: null as string | null,
  addEntry: vi.fn(),
  storePhoto: vi.fn(),
  uploadEntryImages: (upload: (s: unknown) => Promise<void>) => upload(store.storePhoto),
}))
const alert = vi.hoisted(() => vi.fn())
vi.mock('@/stores/entries', () => ({ useEntriesStore: () => store }))
vi.mock('@/stores/config', () => ({ useConfigStore: () => ({ timeFormat: '24h' }) }))
vi.mock('@/stores/dialog', () => ({ useDialogStore: () => ({ alert }) }))
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), currentRoute: { value: { name: 'timeline' } } }),
}))
vi.mock('@/services/immich', async (original) => ({
  ...(await original<typeof import('@/services/immich')>()),
  getPhotoFile: vi.fn(),
}))

const day = '2026-10-06'
const photos = Array.from({ length: 10 }, (_, i) => ({
  id: `p${i}`,
  fileName: `${i}.jpg`,
  takenAt: `${day}T1${i}:00:00`,
  place: null,
}))

function open(count = 10) {
  return mount(PhotoDays, {
    props: {
      auth: { url: 'https://immich.example', apiKey: 'key' },
      days: [{ day, photos: photos.slice(0, count), count }],
    },
    global: { stubs: { ImmichThumbnail: true } },
  })
}

describe('PhotoDays', () => {
  beforeEach(() => {
    store.editRequestId = null
    store.addEntry.mockReset().mockResolvedValue({ _id: 'entries/new' })
    store.storePhoto.mockReset().mockResolvedValue(undefined)
    alert.mockReset()
    newFromImmichOpen.value = false
    vi.mocked(getPhotoFile)
      .mockReset()
      .mockImplementation(async (_, { id }) => new File([], `${id}.jpg`))
  })

  it('starts an entry on the day of the tapped photo and opens it for writing', async () => {
    const wrapper = open()
    const shown = wrapper.findAll('[data-test="photo-day-photo"]')
    expect(shown).toHaveLength(3)
    await shown[2]!.trigger('click')
    await flushPromises()
    expect(store.addEntry).toHaveBeenCalledTimes(1)
    expect(store.addEntry.mock.calls[0]![0].timestamp).toBe(new Date(photos[9]!.takenAt).getTime())
    expect(store.storePhoto).toHaveBeenCalledWith('entries/new', expect.any(File), 'p9')
    expect(store.editRequestId).toBe('entries/new')
  })

  it('leaves no entry behind when the photo cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(getPhotoFile).mockRejectedValue(new ImmichError('unreachable'))
    const wrapper = open()
    await wrapper.get('[data-test="photo-day-photo"]').trigger('click')
    await flushPromises()
    expect(store.addEntry).not.toHaveBeenCalled()
    expect(alert).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-test="photo-day-photo"]').attributes('disabled')).toBeUndefined()
  })

  it('offers all photos of a day only if there are more', async () => {
    expect(open(4).find('[data-test="photo-day-all"]').exists()).toBe(false)
    await open().get('[data-test="photo-day-all"]').trigger('click')
    await flushPromises()
    expect(newFromImmichOpen.value).toBe(true)
    expect(newFromImmichDay.value).toBe(day)
  })
})
