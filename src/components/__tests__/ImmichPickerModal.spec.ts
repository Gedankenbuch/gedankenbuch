import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { getPhotoFile, getPhotosOfDay, ImmichError } from '@/services/immich'
import type { Entry } from '@/types'
import ImmichPickerModal from '../ImmichPickerModal.vue'

const uploadEntryImage = vi.hoisted(() => vi.fn())
const addEntry = vi.hoisted(() => vi.fn())
vi.mock('@/stores/config', () => ({ useConfigStore: () => ({ timeFormat: 'auto' }) }))
vi.mock('@/stores/entries', () => ({
  useEntriesStore: () => ({
    addEntry,
    ensureEntryIndexFullyLoaded: async () => {},
    uploadEntryImages: (upload: (store: typeof uploadEntryImage) => Promise<void>) =>
      upload(uploadEntryImage),
  }),
}))
vi.mock('@/services/immich', async (original) => ({
  ...(await original<typeof import('@/services/immich')>()),
  getPhotosOfDay: vi.fn(),
  getPhotoFile: vi.fn(),
}))

const photo = (id: string, hour: string) => ({
  id,
  fileName: `${id}.HEIC`,
  takenAt: `2026-05-01T${hour}:00:00`,
  place: null,
})
const entry = {
  _id: 'entries/1',
  timestamp: new Date(2026, 4, 1, 12).getTime(),
  _attachments: { 'a.jpg': {} },
} as unknown as Entry

function open() {
  return mount(ImmichPickerModal, {
    props: { auth: { url: 'https://immich.example', apiKey: 'key' }, entry },
    global: {
      stubs: {
        BaseModal: { template: '<div><slot /><slot name="footer" /></div>' },
        ImmichThumbnail: true,
      },
    },
  })
}

describe('ImmichPickerModal', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    uploadEntryImage.mockReset().mockResolvedValue(undefined)
    vi.mocked(getPhotosOfDay)
      .mockReset()
      .mockImplementation(async (_, day) =>
        day === '2026-05-01' ? [photo('a', '08'), photo('b', '09'), photo('c', '10')] : [],
      )
    vi.mocked(getPhotoFile)
      .mockReset()
      .mockImplementation(async (_, { id }) => new File([], `${id}.jpg`))
  })
  afterEach(() => vi.restoreAllMocks())

  it("shows the photos of the entry's day and marks those it has", async () => {
    const wrapper = open()
    await flushPromises()
    expect(wrapper.findAll('[data-test="immich-photo"]')).toHaveLength(3)
    expect(wrapper.findAll('[data-test="immich-in-entry"]')).toHaveLength(1)
    expect(wrapper.get('[data-test="immich-add"]').attributes('disabled')).toBeDefined()
  })

  it('adds ticked photos in the order they were taken, also after changing the day', async () => {
    const wrapper = open()
    await flushPromises()
    const boxes = wrapper.findAll('[data-test="immich-photo"]')
    await boxes[2]!.setValue(true)
    await boxes[1]!.setValue(true)
    await wrapper.get('[data-test="immich-next-day"]').trigger('click')
    await flushPromises()
    expect(getPhotosOfDay).toHaveBeenLastCalledWith(expect.anything(), '2026-05-02', expect.anything())
    expect(wrapper.get('[data-test="immich-status"]').text()).toBe('No photos on this day.')

    await wrapper.get('[data-test="immich-add"]').trigger('click')
    await flushPromises()
    expect(uploadEntryImage.mock.calls.map(([id, file, immichId]) => [id, file.name, immichId])).toEqual([
      ['entries/1', 'b.jpg', 'b'],
      ['entries/1', 'c.jpg', 'c'],
    ])
    expect(wrapper.emitted('close')).toEqual([
      [[photo('b', '09'), photo('c', '10')], 'entries/1'],
    ])
  })

  it('stays open with what failed still ticked', async () => {
    vi.mocked(getPhotoFile).mockRejectedValueOnce(new ImmichError('unreachable'))
    const wrapper = open()
    await flushPromises()
    for (const box of wrapper.findAll('[data-test="immich-photo"]')) await box.setValue(true)
    await wrapper.get('[data-test="immich-add"]').trigger('click')
    await flushPromises()
    expect(uploadEntryImage).toHaveBeenCalledTimes(2)
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(wrapper.get('[data-test="immich-picker-error"]').text()).toContain("couldn't add")
    const ticked = wrapper
      .findAll<HTMLInputElement>('[data-test="immich-photo"]')
      .map((box) => box.element.checked)
    expect(ticked).toEqual([true, false, false])
  })

  describe('without an entry', () => {
    async function openToday(props = {}) {
      vi.mocked(getPhotosOfDay).mockResolvedValue([photo('a', '08'), photo('b', '09')])
      addEntry.mockReset().mockResolvedValue({ _id: 'entries/new' })
      const wrapper = mount(ImmichPickerModal, {
        props: { auth: { url: 'https://immich.example', apiKey: 'key' }, ...props },
        global: {
          stubs: {
            BaseModal: { template: '<div><slot /><slot name="footer" /></div>' },
            ImmichThumbnail: true,
          },
        },
      })
      await flushPromises()
      for (const box of wrapper.findAll('[data-test="immich-photo"]')) await box.setValue(true)
      return wrapper
    }

    it('starts one at the time of the first photo', async () => {
      const wrapper = await openToday()
      await wrapper.get('[data-test="immich-add"]').trigger('click')
      await flushPromises()
      expect(addEntry).toHaveBeenCalledOnce()
      expect(addEntry.mock.calls[0]![0].timestamp).toBe(new Date('2026-05-01T08:00:00').getTime())
      expect(uploadEntryImage.mock.calls.map(([id]) => id)).toEqual(['entries/new', 'entries/new'])
      expect(wrapper.emitted('close')![0]![1]).toBe('entries/new')
    })

    it('begins at the given day and gives the entry the tags', async () => {
      const wrapper = await openToday({ startDay: '2026-05-01', tags: ['alps'] })
      expect(vi.mocked(getPhotosOfDay).mock.calls[0]![1]).toBe('2026-05-01')
      await wrapper.get('[data-test="immich-add"]').trigger('click')
      await flushPromises()
      expect(addEntry.mock.calls[0]![0].tags).toEqual(['alps'])
      expect(addEntry.mock.calls[0]![1]).toEqual({ show: false })
    })

    it('hands on a single picture when it is clicked', async () => {
      const wrapper = await openToday({ single: true })
      expect(wrapper.find('[data-test="immich-add"]').exists()).toBe(false)
      expect(wrapper.emitted('choose')![0]).toEqual([expect.any(File), photo('a', '08')])
      expect(addEntry).not.toHaveBeenCalled()
      expect(uploadEntryImage).not.toHaveBeenCalled()
    })

    it('leaves no entry behind if no photo can be loaded', async () => {
      const wrapper = await openToday()
      vi.mocked(getPhotoFile).mockRejectedValue(new ImmichError('unreachable'))
      await wrapper.get('[data-test="immich-add"]').trigger('click')
      await flushPromises()
      expect(addEntry).not.toHaveBeenCalled()
      expect(wrapper.emitted('close')).toBeUndefined()
    })
  })

  it('stops adding when it is closed', async () => {
    const wrapper = open()
    await flushPromises()
    for (const box of wrapper.findAll('[data-test="immich-photo"]')) await box.setValue(true)
    let stored = () => {}
    uploadEntryImage.mockReturnValueOnce(new Promise<void>((resolve) => (stored = resolve)))
    await wrapper.get('[data-test="immich-add"]').trigger('click')
    await flushPromises()
    wrapper.unmount()
    stored()
    await flushPromises()
    expect(uploadEntryImage).toHaveBeenCalledTimes(1)
  })
})
