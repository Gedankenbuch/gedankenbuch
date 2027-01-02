/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { shallowMount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { answerPinRequest } from '@/composables/useConfirmPin'
import { useConfigStore } from '@/stores/config'
import { nextTick, defineComponent, h } from 'vue'
import { useDraftsStore } from '../../stores/drafts'

// The drafts store only touches the db when stashing or restoring
vi.mock('@/services/db', () => ({ default: {} }))
vi.mock('../../stores/pages', () => ({
  usePagesStore: () => ({
    byTag: new Map(),
    isTagHidden: (tag: string) => tag === 'secret person',
    preload: vi.fn(),
    entriesByTag: async ([tag]: string[]) => new Map([[tag, [{}, {}]]]),
  }),
}))

const uploadEntryImage = vi.fn()
const uploadEntryAudio = vi.fn()
const deleteEntryAttachment = vi.fn()
const updateEntry = vi.fn()
const deleteEntry = vi.fn()
const getEntryImage = vi.fn()
const toggleFavorite = vi.fn()

const { exifLoad } = vi.hoisted(() => ({
  exifLoad: vi.fn().mockResolvedValue({}),
}))

vi.mock('exifreader', () => ({
  default: { load: exifLoad },
}))

vi.mock('../../stores/entries', () => ({
  useEntriesStore: () => ({
    uploadEntryImage,
    uploadEntryAudio,
    updateEntry,
    deleteEntry,
    getEntryImage,
    toggleFavorite,
    deleteEntryAttachment,
    isEntrySynced: vi.fn().mockReturnValue(true),
  }),
}))

const setEntriesUnlocked = vi.fn()
let entriesUnlocked = false
let hasPin = false
vi.mock('../../stores/lock', () => ({
  useLockStore: () => ({ hasPin, entriesUnlocked, setEntriesUnlocked }),
}))

const dialogAlert = vi.fn()
const dialogConfirm = vi.fn().mockResolvedValue(true)
const dialogOpen = vi.fn().mockResolvedValue(true)
vi.mock('../../stores/dialog', () => ({
  useDialogStore: () => ({ alert: dialogAlert, confirmDialog: dialogConfirm, open: dialogOpen }),
}))

import { focusMode } from '@/composables/useFocusMode'
import Entry from '../Entry.vue'
import type { Entry as EntryType } from '../../types'

import { deviceOffset } from '@/utils/entryTime'
import { startedEntries } from '@/utils/startedEntries'
const stubs = {
  EntryEditor: true,
  EntryImage: true,
  CalendarDaysIcon: true,
  TrashIcon: true,
  PhotoIcon: true,
  MicrophoneIcon: true,
  PauseIcon: true,
  StopIcon: true,
  StarIcon: true,
  StarIconSolid: true,
  TagIcon: true,
  LockOpenIcon: true,
  LockClosedIcon: true,
  SmartCollage: false,
  EntryLocationMap: true,
}

describe('Entry.vue', () => {
  const baseEntry: EntryType = {
    _id: '1',
    date: new Date().toISOString(),
    timestamp: Date.now(),
    title: 'title',
    content: 'content',
    wordCount: 1,
    favorite: false,
  }

  beforeEach(() => {
    uploadEntryImage.mockClear()
    uploadEntryAudio.mockClear()
    updateEntry.mockClear()
    deleteEntry.mockClear()
    dialogAlert.mockClear()
    toggleFavorite.mockClear()
    exifLoad.mockClear()
    getEntryImage.mockClear()
    deleteEntryAttachment.mockClear()
    setEntriesUnlocked.mockClear()
    entriesUnlocked = false
    setActivePinia(createPinia())
    ;(global as any).URL.createObjectURL = vi.fn(() => 'blob:123')
  })

  it('opens the tag editor from the icons, unless the entry is hidden', async () => {
    const mount = (entry: EntryType) => shallowMount(Entry, { props: { entry }, global: { stubs } })
    const wrapper = mount(baseEntry)
    await wrapper.find('[data-test=tags-open]').trigger('click')
    expect(wrapper.findComponent({ name: 'TagModal' }).exists()).toBe(true)
    const hidden = mount({ ...baseEntry, restricted: true })
    expect(hidden.find('[data-test=tags-open]').exists()).toBe(false)
  })

  it('removes, renames or collects a tag from its menu', async () => {
    const wrapper = shallowMount(Entry, {
      props: { entry: { ...baseEntry, tags: ['Rom', 'Ben'] } },
      global: { stubs },
    })
    const menu = wrapper.findAllComponents({ name: 'TagMenu' })[0]
    menu.vm.$emit('remove')
    expect(updateEntry).toHaveBeenLastCalledWith('1', { tags: ['Ben'] })

    menu.vm.$emit('rename')
    await flushPromises()
    const rename = wrapper.findComponent({ name: 'RenameTagModal' })
    expect(rename.props()).toMatchObject({ tag: 'Rom', count: 2 })
    // It stays open while the tag changes on this entry
    await wrapper.setProps({ entry: { ...baseEntry, tags: ['Rome', 'Ben'] } })
    expect(rename.exists()).toBe(true)
    rename.vm.$emit('close')
    await nextTick()

    wrapper.findAllComponents({ name: 'TagMenu' })[1].vm.$emit('collect')
    await flushPromises()
    expect(wrapper.findComponent({ name: 'NewPageModal' }).props('initialTag')).toBe('Ben')
  })

  describe('tags added while writing', () => {
    const tagged = { ...baseEntry, tags: ['Rom'] }
    const mountEditing = async () => {
      const wrapper = shallowMount(Entry, { props: { entry: tagged }, global: { stubs } })
      await (wrapper.vm as any).beginContentEdit()
      await nextTick()
      return { wrapper, vm: wrapper.vm as any }
    }

    it('saves them together with the text', async () => {
      const { wrapper, vm } = await mountEditing()
      expect(vm.addPendingTag('Anna')).toBe(true)
      expect(vm.addPendingTag('rom')).toBe(false)
      await nextTick()
      expect(wrapper.findAll('[data-test="pending-tag"]')).toHaveLength(1)
      expect(updateEntry).not.toHaveBeenCalled()
      await vm.handleDone()
      expect(updateEntry).toHaveBeenCalledWith(
        '1',
        expect.objectContaining({ tags: ['Rom', 'Anna'] }),
      )
    })

    it('drops them when the edit is cancelled, after asking', async () => {
      const { vm } = await mountEditing()
      vm.addPendingTag('Anna')
      dialogOpen.mockClear()
      await vm.cancelContentEdit()
      expect(dialogOpen).toHaveBeenCalled()
      expect(vm.pendingTags).toEqual([])
      expect(updateEntry).not.toHaveBeenCalled()
    })

    it('keeps them across a lock', async () => {
      const { wrapper, vm } = await mountEditing()
      vm.addPendingTag('Anna')
      const [draft] = useDraftsStore().collect()
      expect(draft.tags).toEqual(['Anna'])
      wrapper.unmount()
      useDraftsStore().restored = { '1': draft }
      const again = shallowMount(Entry, { props: { entry: tagged }, global: { stubs } })
      await flushPromises()
      expect((again.vm as any).pendingTags).toEqual(['Anna'])
      expect((again.vm as any).isEditingContent).toBe(true)
    })

    it('offers mentions only once there was an edit, and not a tag taken back', async () => {
      const wrapper = shallowMount(Entry, { props: { entry: tagged }, global: { stubs } })
      const vm = wrapper.vm as any
      const offers = () => wrapper.findComponent({ name: 'MentionedTags' })
      expect(offers().exists()).toBe(false)
      await vm.beginContentEdit()
      await nextTick()
      expect(offers().props('before')).toBe('title\ncontent')
      vm.addPendingTag('Anna')
      vm.removePendingTag('Anna')
      await nextTick()
      expect(offers().props('except')).toEqual(['Rom', 'Anna'])
      await vm.handleDone()
      await nextTick()
      expect(offers().exists()).toBe(true)
      offers().vm.$emit('add', 'Ben')
      await flushPromises()
      expect(updateEntry).toHaveBeenLastCalledWith('1', { tags: ['Rom', 'Ben'] })
    })
  })

  describe('drafts kept across auto-lock', () => {
    it('offers changed content and title to the drafts store', async () => {
      const wrapper = shallowMount(Entry, {
        props: { entry: baseEntry },
        global: { stubs },
      })
      const vm = wrapper.vm as any
      const drafts = useDraftsStore()
      await vm.startEditingTitle()
      await nextTick()
      expect(drafts.collect()).toEqual([])

      vm.editedEntry.title = 'half-typed title'
      expect(drafts.collect()).toMatchObject([{ entryId: '1', title: 'half-typed title' }])
      expect(drafts.collect()[0].content).toBeUndefined()

      vm.toggleTitleEditing(false)
      await nextTick()
      expect(drafts.collect()).toEqual([])
    })

    it('stops offering a draft once unmounted', async () => {
      const wrapper = shallowMount(Entry, {
        props: { entry: baseEntry },
        global: { stubs },
      })
      const vm = wrapper.vm as any
      await vm.startEditingTitle()
      await nextTick()
      vm.editedEntry.title = 'changed'
      wrapper.unmount()
      expect(useDraftsStore().collect()).toEqual([])
    })

    it('reopens the editor with a restored draft', async () => {
      const drafts = useDraftsStore()
      const json = { type: 'doc', content: [] }
      drafts.restored = {
        '1': { entryId: '1', content: '<p>unsaved</p>', contentJSON: json, savedAt: Date.now() },
      }
      const wrapper = shallowMount(Entry, {
        props: { entry: baseEntry },
        global: { stubs },
      })
      await nextTick()
      const editor = wrapper.findComponent({ name: 'EntryEditor' })
      expect(editor.exists()).toBe(true)
      expect(editor.props('modelValue')).toBe('<p>unsaved</p>')
      expect(editor.props('jsonValue')).toEqual(json)
      expect(drafts.restored).toEqual({})
      expect((wrapper.vm as any).isEditingTitle).toBe(false)

      // Saving writes the restored text
      await (wrapper.vm as any).handleDone()
      expect(updateEntry).toHaveBeenCalledWith(
        '1',
        expect.objectContaining({ content: '<p>unsaved</p>', contentJSON: json }),
      )
    })

    it('restores a title draft into the title field', async () => {
      useDraftsStore().restored = {
        '1': { entryId: '1', title: 'unsaved title', savedAt: Date.now() },
      }
      const wrapper = shallowMount(Entry, {
        props: { entry: baseEntry },
        global: { stubs },
      })
      await nextTick()
      const input = wrapper.find('.entry-title textarea')
      expect((input.element as HTMLTextAreaElement).value).toBe('unsaved title')
      expect(wrapper.findComponent({ name: 'EntryEditor' }).exists()).toBe(false)
    })

    it('says so when the entry was changed after the draft began', async () => {
      const mountWith = async (base: string) => {
        useDraftsStore().restored = {
          '1': { entryId: '1', content: '<p>unsaved</p>', base, savedAt: Date.now() },
        }
        const wrapper = shallowMount(Entry, { props: { entry: baseEntry }, global: { stubs } })
        await nextTick()
        return wrapper.find('[data-test="draft-restored"]').text()
      }
      expect(await mountWith(baseEntry.content)).not.toContain('changed since')
      expect(await mountWith('<p>older text</p>')).toContain('changed since')
    })

    it('ignores a draft that was saved after all', async () => {
      useDraftsStore().restored = {
        '1': { entryId: '1', content: baseEntry.content, savedAt: Date.now() },
      }
      const wrapper = shallowMount(Entry, { props: { entry: baseEntry }, global: { stubs } })
      await nextTick()
      expect(wrapper.findComponent({ name: 'EntryEditor' }).exists()).toBe(false)
    })

    it('leaves the draft alone for a hidden restricted entry', async () => {
      const drafts = useDraftsStore()
      const draft = { entryId: '1', content: '<p>x</p>', savedAt: Date.now() }
      drafts.restored = { '1': draft }
      shallowMount(Entry, {
        props: { entry: { ...baseEntry, restricted: true } },
        global: { stubs },
      })
      await nextTick()
      expect(drafts.restored).toEqual({ '1': draft })
    })

    it("reopens the editor with the draft in the grid's side panel", async () => {
      const drafts = useDraftsStore()
      drafts.restored = { '1': { entryId: '1', content: '<p>x</p>', savedAt: Date.now() } }
      const wrapper = shallowMount(Entry, {
        props: { entry: baseEntry, isDrawer: true },
        global: { stubs },
      })
      await nextTick()
      expect(wrapper.findComponent({ name: 'EntryEditor' }).props('modelValue')).toBe('<p>x</p>')
      expect(drafts.restored).toEqual({})
    })
  })

  describe('unsaved changes', () => {
    // An editor stub that reports changed text, like TipTap after typing
    const returnToCaret = vi.fn()
    const DirtyEditor = defineComponent({
      name: 'EntryEditor',
      emits: ['cancel', 'done'],
      setup(_, { expose }) {
        expose({ getDraft: () => ({ html: '<p>typed</p>', json: {}, dirty: true }), returnToCaret })
        return () => h('div')
      },
    })

    beforeEach(() => {
      dialogOpen.mockReset()
      dialogOpen.mockResolvedValue(true)
      // jsdom doesn't have it
      Element.prototype.scrollIntoView = vi.fn()
    })

    it('asks before Cancel throws away typed text', async () => {
      const wrapper = shallowMount(Entry, {
        props: { entry: baseEntry },
        global: { stubs: { ...stubs, EntryEditor: DirtyEditor } },
      })
      const vm = wrapper.vm as any
      await vm.beginContentEdit()
      await nextTick()

      dialogOpen.mockResolvedValueOnce(false)
      wrapper.findComponent({ name: 'EntryEditor' }).vm.$emit('cancel')
      await flushPromises()
      expect(dialogOpen).toHaveBeenCalledWith(expect.objectContaining({ destructive: true }))
      expect(vm.isEditingContent).toBe(true)
      expect(returnToCaret).toHaveBeenCalledOnce()

      dialogOpen.mockResolvedValueOnce(true)
      wrapper.findComponent({ name: 'EntryEditor' }).vm.$emit('cancel')
      await flushPromises()
      expect(vm.isEditingContent).toBe(false)
      wrapper.unmount()
    })

    it('keeps only one entry in edit mode', async () => {
      const first = shallowMount(Entry, { props: { entry: baseEntry }, global: { stubs } })
      const second = shallowMount(Entry, {
        props: { entry: { ...baseEntry, _id: '2' } },
        global: { stubs },
      })
      const a = first.vm as any
      const b = second.vm as any

      // Unchanged: switching closes the first editor without asking
      await a.startEditingTitle()
      await b.startEditingTitle()
      expect(dialogOpen).not.toHaveBeenCalled()
      expect(a.isEditingTitle).toBe(false)
      expect(b.isEditingTitle).toBe(true)

      // Changed: asks, and "Keep editing" leaves things as they were
      b.editedEntry.title = 'half-typed'
      dialogOpen.mockResolvedValueOnce(false)
      await a.startEditingTitle()
      expect(dialogOpen).toHaveBeenCalledOnce()
      expect(a.isEditingTitle).toBe(false)
      expect(b.isEditingTitle).toBe(true)
      first.unmount()
      second.unmount()
    })
  })

  it('sanitizes synced entry html before rendering it', () => {
    const wrapper = shallowMount(Entry, {
      props: {
        entry: {
          ...baseEntry,
          content: '<p>synced</p><img src="x" onerror="alert(1)"><script>alert(2)</script>',
        },
        isActive: true,
      },
      global: { stubs },
    })
    const html = wrapper.find('.entry-content').html()
    expect(html).toContain('<p>synced</p>')
    expect(html).not.toContain('onerror')
    expect(html).not.toContain('<script')
  })

  it('saves only what was edited, not a stale copy of the rest', async () => {
    const wrapper = shallowMount(Entry, { props: { entry: baseEntry }, global: { stubs } })
    const vm = wrapper.vm as any
    await vm.beginContentEdit()
    vm.editedEntry.content = 'new content'
    // Meanwhile a photo moves the entry to another day
    await wrapper.setProps({ entry: { ...baseEntry, timestamp: 1000 } })
    await vm.handleDone()
    expect(updateEntry).toHaveBeenCalledWith(baseEntry._id, { content: 'new content' })
  })

  it('saves a changed date', async () => {
    const wrapper = shallowMount(Entry, { props: { entry: baseEntry }, global: { stubs } })
    const vm = wrapper.vm as any
    const timestamp = new Date('2026-05-04T10:30').getTime()
    await vm.saveDate(timestamp)
    expect(updateEntry).toHaveBeenCalledWith(baseEntry._id, {
      timestamp,
      utcOffset: deviceOffset(timestamp),
    })
  })

  it('changes the date by the clock where the entry was written', async () => {
    const entry = { ...baseEntry, timestamp: Date.parse('2026-05-10T14:30:00Z'), utcOffset: 540 }
    const wrapper = shallowMount(Entry, { props: { entry }, global: { stubs } })
    const vm = wrapper.vm as any
    await vm.startEditingDate()
    await nextTick()
    const shown = wrapper.findComponent({ name: 'EntryDateModal' }).props('timestamp')
    expect(new Date(shown).toString()).toBe(new Date(2026, 4, 10, 23, 30).toString())
    await vm.saveDate(new Date(2026, 4, 9, 8, 0).getTime())
    expect(updateEntry).toHaveBeenCalledWith(entry._id, {
      timestamp: Date.parse('2026-05-08T23:00:00Z'),
      utcOffset: 540,
    })
  })

  it('hands over unsaved text when a new date moves the entry to another day', async () => {
    const Editor = defineComponent({
      setup(_, { expose }) {
        expose({ getDraft: () => ({ html: '<p>unsaved</p>', json: {}, dirty: true }) })
        return () => h('div')
      },
    })
    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry },
      global: { stubs: { ...stubs, EntryEditor: Editor } },
    })
    const vm = wrapper.vm as any
    await vm.beginContentEdit()
    await nextTick()
    // The timeline replaces the component as the store changes the entry
    updateEntry.mockImplementationOnce(async () => wrapper.unmount())
    await vm.saveDate(new Date('2001-05-04T10:30').getTime())
    expect(useDraftsStore().restored[baseEntry._id]?.content).toBe('<p>unsaved</p>')
  })

  describe('moving between header and text', () => {
    const editorFocus = vi.fn()
    const Editor = defineComponent({
      name: 'EntryEditor',
      emits: ['cancel', 'done'],
      setup(_, { expose }) {
        expose({ getDraft: () => ({ html: '', json: {}, dirty: false }), focus: editorFocus })
        return () => h('div')
      },
    })
    const mountEntry = (entry: Partial<EntryType> = {}) =>
      shallowMount(Entry, {
        props: { entry: { ...baseEntry, ...entry } },
        global: { stubs: { ...stubs, EntryEditor: Editor } },
        attachTo: document.body,
      })
    /** Makes the next save wait, and update the entry like the store does. */
    const slowSave = (wrapper: ReturnType<typeof mountEntry>) => {
      let finish = () => {}
      updateEntry.mockImplementationOnce(async (_id, changes) => {
        await new Promise<void>((resolve) => (finish = resolve))
        await wrapper.setProps({ entry: { ...wrapper.props('entry'), ...changes } })
      })
      return () => finish()
    }
    const titleField = (wrapper: ReturnType<typeof mountEntry>) =>
      wrapper.find<HTMLTextAreaElement>('[data-test="title-input"]')

    beforeEach(() => editorFocus.mockClear())

    it('keeps a header that is still being saved when the text is opened', async () => {
      const wrapper = mountEntry({ title: '' })
      const vm = wrapper.vm as any
      const finish = slowSave(wrapper)
      await vm.startEditingTitle()
      await titleField(wrapper).setValue('My header')
      await titleField(wrapper).trigger('blur')
      await wrapper.find('.entry-content-wrapper').trigger('click')
      await flushPromises()
      expect(vm.isEditingContent).toBe(true)
      expect(titleField(wrapper).element.value).toBe('My header')

      finish()
      await flushPromises()
      expect(titleField(wrapper).element.value).toBe('My header')
      await vm.handleDone()
      // The text is saved without writing an old header over the new one
      expect(updateEntry.mock.calls.map(([, changes]) => changes)).toEqual([
        { title: 'My header' },
        { content: 'content' },
      ])
      wrapper.unmount()
    })

    it('keeps the header field open when it is used again during its save', async () => {
      const wrapper = mountEntry()
      const vm = wrapper.vm as any
      const finish = slowSave(wrapper)
      await vm.startEditingTitle()
      await titleField(wrapper).setValue('one')
      titleField(wrapper).element.blur()
      titleField(wrapper).element.focus()
      await titleField(wrapper).setValue('one two')
      finish()
      await flushPromises()
      expect(titleField(wrapper).element.value).toBe('one two')
      expect(document.activeElement).toBe(titleField(wrapper).element)
      wrapper.unmount()
    })

    it('goes back to a plain header after leaving it', async () => {
      const wrapper = mountEntry()
      const finish = slowSave(wrapper)
      await (wrapper.vm as any).startEditingTitle()
      await titleField(wrapper).setValue('changed')
      titleField(wrapper).element.blur()
      finish()
      await flushPromises()
      expect(titleField(wrapper).exists()).toBe(false)
      expect(wrapper.find('.entry-title h2').text()).toBe('changed')
      wrapper.unmount()
    })

    it('moves to the text on Enter, also when the editor is already open', async () => {
      const wrapper = mountEntry()
      const vm = wrapper.vm as any
      await vm.startEditingTitle()
      await titleField(wrapper).trigger('keydown', { key: 'Enter' })
      await flushPromises()
      expect(vm.isEditingContent).toBe(true)

      await titleField(wrapper).trigger('keydown', { key: 'Enter' })
      expect(editorFocus).toHaveBeenCalledOnce()
      wrapper.unmount()
    })
  })

  describe('the title that stays', () => {
    /** Tells all observers at once */
    let report: (bottom: number, isIntersecting: boolean) => void
    let first = true
    beforeEach(() => {
      first = true
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(callback: (entries: unknown[]) => void) {
            const earlier = first ? () => {} : report
            first = false
            report = (bottom, isIntersecting) => {
              earlier(bottom, isIntersecting)
              callback([{ isIntersecting, boundingClientRect: { bottom }, rootBounds: { top: 48 } }])
            }
          }
          observe() {}
          disconnect() {}
          unobserve() {}
        },
      )
    })
    afterEach(() => vi.unstubAllGlobals())

    it('shows the title in the line above the text only once it has scrolled away', async () => {
      const wrapper = shallowMount(Entry, {
        props: { entry: baseEntry, isActive: true },
        global: { stubs },
      })
      await flushPromises()
      // Near the window, which starts the watching
      report(300, true)
      await flushPromises()
      expect(wrapper.find('[data-test="title-line"]').exists()).toBe(false)
      report(20, false)
      await nextTick()
      expect(wrapper.find('[data-test="title-line"]').text()).toContain('title')
      expect(wrapper.find('[data-test="entry-day"]').text()).toContain(
        new Date(baseEntry.timestamp).toLocaleDateString('en', { weekday: 'short' }),
      )
      // Further down the page, not yet reached
      report(2000, false)
      await nextTick()
      expect(wrapper.find('[data-test="title-line"]').exists()).toBe(false)
    })
  })

  it('keeps only photos and the menu as icons while writing on a phone', async () => {
    const matchMedia = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: query.includes('< 48rem'),
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as any
    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })
    await flushPromises()
    expect(wrapper.find('[data-test="audio-open"]').exists()).toBe(true)
    ;(wrapper.vm as any).toggleContentEditing(true)
    await nextTick()
    for (const id of ['audio-open', 'favorite-toggle', 'location-open', 'tags-open'])
      expect(wrapper.find(`[data-test="${id}"]`).exists()).toBe(false)
    await wrapper.find('[data-test="entry-more-open"]').trigger('click')
    for (const id of ['menu-audio', 'menu-favorite', 'location-picker-open', 'menu-tags'])
      expect(wrapper.find(`[data-test="${id}"]`).exists()).toBe(true)
    window.matchMedia = matchMedia
  })

  describe('an entry that was only just started', () => {
    const cancelled = async (entry: Partial<EntryType>) => {
      startedEntries.add('1')
      const wrapper = shallowMount(Entry, {
        props: { entry: { ...baseEntry, title: '', content: '', ...entry }, isActive: true },
        global: { stubs },
      })
      const vm = wrapper.vm as any
      vm.toggleContentEditing(true)
      await vm.cancelContentEdit()
      await flushPromises()
    }
    afterEach(() => startedEntries.clear())

    it('goes again when it is left empty', async () => {
      await cancelled({})
      expect(deleteEntry).toHaveBeenCalledWith('1')
    })

    it.each([
      { title: 'A title' },
      { content: '<p>Text</p>' },
      { tags: ['Norway'] },
      { _attachments: { 'a.webp': {} } as any },
    ])('stays when it has something in it: %o', async (entry) => {
      await cancelled(entry)
      expect(deleteEntry).not.toHaveBeenCalled()
    })

    it('leaves older entries alone, even empty ones', async () => {
      const wrapper = shallowMount(Entry, {
        props: { entry: { ...baseEntry, title: '', content: '' }, isActive: true },
        global: { stubs },
      })
      const vm = wrapper.vm as any
      vm.toggleContentEditing(true)
      await vm.cancelContentEdit()
      expect(deleteEntry).not.toHaveBeenCalled()
    })
  })

  it('keeps the draft open when save fails', async () => {
    updateEntry.mockRejectedValueOnce(new Error('save failed'))

    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })

    const vm = wrapper.vm as any
    vm.editedEntry = {
      content: 'draft content',
      title: 'draft title',
      date: baseEntry.date,
    }
    vm.toggleContentEditing(true)

    await vm.handleDone()

    expect(vm.isEditingContent).toBe(true)
    expect(vm.editedEntry.content).toBe('draft content')
    expect(dialogAlert).toHaveBeenCalledWith(expect.stringContaining('save failed'))
  })

  it('uploads image from file input', async () => {
    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })
    const file = new File(['data'], 'test.png', { type: 'image/png' })
    const event = {
      target: { dataset: { entryId: baseEntry._id }, files: [file] },
    } as unknown as Event
    await (wrapper.vm as any).handleFileInput(event)
    expect(uploadEntryImage).toHaveBeenCalledWith(baseEntry._id, file)
  })

  it('removes the picture area together with the last picture', async () => {
    getEntryImage.mockResolvedValue(new Blob(['x']))
    const picture = { content_type: 'image/png' }
    const withPictures = (...names: string[]) =>
      ({
        ...baseEntry,
        _attachments: Object.fromEntries(names.map((name) => [name, picture])),
      }) as any
    const wrapper = shallowMount(Entry, {
      props: { entry: withPictures('a.png', 'b.png') },
      global: { stubs },
    })
    const shown = () =>
      wrapper.findAllComponents({ name: 'EntryImage' }).map((image) => image.props('image'))
    ;(wrapper.vm as any).entryImageObjects = ['a.png', 'b.png'].map((alt) => ({
      src: 'blob:123',
      w: 300,
      h: 200,
      alt,
    }))
    await nextTick()
    expect(shown().sort()).toEqual(['a.png', 'b.png'])

    await wrapper.setProps({ entry: withPictures('b.png') })
    expect(shown()).toEqual(['b.png'])

    await wrapper.setProps({ entry: withPictures() })
    expect(shown()).toEqual([])
    expect(wrapper.findComponent({ name: 'SmartCollage' }).exists()).toBe(false)
    getEntryImage.mockReset()
  })

  it('says why a picture could not be added', async () => {
    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })
    dialogAlert.mockClear()
    uploadEntryImage.mockRejectedValueOnce(new Error('Pica: cannot create canvas'))
    const file = new File(['data'], 'test.png', { type: 'image/png' })
    const event = {
      target: { dataset: { entryId: baseEntry._id }, files: [file] },
    } as unknown as Event
    await (wrapper.vm as any).handleFileInput(event)
    expect(dialogAlert).toHaveBeenCalledWith(expect.stringMatching(/fingerprinting/i))
    expect((wrapper.vm as any).isUploadingImage).toBe(false)
  })

  it('uploads audio from file input', async () => {
    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })
    const file = new File(['sound'], 'voice.mp3', { type: 'audio/mpeg' })
    const event = {
      target: { dataset: { entryId: baseEntry._id }, files: [file] },
    } as unknown as Event
    await (wrapper.vm as any).handleFileInput(event)
    expect(uploadEntryAudio).toHaveBeenCalledWith(baseEntry._id, file)
    expect(uploadEntryImage).not.toHaveBeenCalled()
  })

  it('records audio and uploads file', async () => {
    const stream = {
      getTracks: () => [{ stop: vi.fn() }],
    } as unknown as MediaStream
    ;(navigator as any).mediaDevices = {
      getUserMedia: vi.fn().mockResolvedValue(stream),
    }

    class FakeRecorder {
      state: MediaRecorder['state'] = 'inactive'
      ondataavailable?: (e: any) => void
      onstop?: () => void
      constructor(
        public stream: MediaStream,
        _opts?: any,
      ) {}
      start() {
        this.state = 'recording'
      }
      pause() {
        this.state = 'paused'
      }
      resume() {
        this.state = 'recording'
      }
      stop() {
        this.state = 'inactive'
        this.ondataavailable?.({ data: new Blob(['sound'], { type: 'audio/webm' }) })
        this.onstop?.()
      }
    }

    ;(global as any).MediaRecorder = FakeRecorder as any
    ;(MediaRecorder as any).isTypeSupported = vi.fn().mockReturnValue(false)

    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })

    const openBtn = wrapper.find('[data-test="audio-open"]')
    await openBtn.trigger('click')
    await flushPromises()
    const recordBtn = wrapper.find('[data-test="record-toggle"]')
    await recordBtn.trigger('click')
    const stopBtn = wrapper.find('[data-test="record-stop"]')
    await stopBtn.trigger('click')
    await flushPromises()
    expect(uploadEntryAudio).toHaveBeenCalledWith(baseEntry._id, expect.any(File))
  })

  it('keeps the player of a recording when the entry is saved again', async () => {
    getEntryImage.mockResolvedValue(new Blob(['sound'], { type: 'audio/webm' }))
    const withAudio = (): EntryType => ({
      ...baseEntry,
      _attachments: { 'recording-1.webm': { content_type: 'audio/webm' } as any },
    })
    const wrapper = shallowMount(Entry, { props: { entry: withAudio() }, global: { stubs } })
    await flushPromises()
    const player = wrapper.find('audio').element
    ;(global as any).URL.createObjectURL = vi.fn(() => 'blob:456')

    await wrapper.setProps({ entry: withAudio() })
    await flushPromises()
    expect(wrapper.find('audio').element).toBe(player)
    expect(player.getAttribute('src')).toBe('blob:123')
  })

  it('uploads audio from recorder upload control', async () => {
    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })
    await wrapper.find('[data-test="audio-open"]').trigger('click')

    const file = new File(['sound'], 'clip.mp3', { type: 'audio/mpeg' })
    const event = {
      target: { files: [file], value: '' },
    } as unknown as Event
    await (wrapper.vm as any).handleAudioFileInput(event)

    expect(uploadEntryAudio).toHaveBeenCalledWith(baseEntry._id, file)
  })

  it('deletes an audio recording after asking in place', async () => {
    const blob = new Blob(['sound'], { type: 'audio/mpeg' })
    getEntryImage.mockResolvedValue(blob)
    const entry: EntryType = {
      ...baseEntry,
      _attachments: { 'recording-1.mp3': { content_type: 'audio/mpeg', data: blob as any } },
    }
    const wrapper = shallowMount(Entry, {
      props: { entry, isActive: true },
      global: { stubs: { ...stubs, InlineDelete: false } },
    })
    await flushPromises()
    await wrapper.find('[data-test="audio-delete"]').trigger('click')
    expect(deleteEntryAttachment).not.toHaveBeenCalled()
    await wrapper.find('[data-test="audio-delete-confirm"]').trigger('click')
    await flushPromises()
    expect(deleteEntryAttachment).toHaveBeenCalledWith(entry._id, 'recording-1.mp3')
  })

  it('uploads image from paste event', async () => {
    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })
    const file = new File(['data'], 'paste.png', { type: 'image/png' })
    const item = { kind: 'file', getAsFile: () => file }
    const event = {
      clipboardData: { items: [item] },
      type: 'paste',
    } as unknown as ClipboardEvent
    await (wrapper.vm as any).handleImagePaste(event)
    expect(uploadEntryImage).toHaveBeenCalledWith(baseEntry._id, file)
  })

  it('toggles favorite when star button is clicked', async () => {
    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })
    await wrapper.find('[data-test="favorite-toggle"]').trigger('click')
    expect(toggleFavorite).toHaveBeenCalledWith(baseEntry._id)
  })

  it('opens the location picker from the toolbar pin', async () => {
    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })
    const pin = wrapper.find('[data-test="location-open"]')
    expect(pin.classes()).not.toContain('text-amber-600')
    expect(wrapper.findComponent({ name: 'LocationPickerModal' }).exists()).toBe(false)
    await pin.trigger('click')
    expect(wrapper.findComponent({ name: 'LocationPickerModal' }).exists()).toBe(true)
  })

  it('highlights the toolbar pin when the entry has a location', () => {
    const entry: EntryType = {
      ...baseEntry,
      location: { address: 'Berlin', latitude: 52, longitude: 13 },
    }
    const wrapper = shallowMount(Entry, {
      props: { entry, isActive: true },
      global: { stubs },
    })
    expect(wrapper.find('[data-test="location-open"]').classes()).toContain('text-amber-600')
  })

  it('keeps the controls opaque while the more-options menu is open', async () => {
    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })
    const controls = wrapper.find('.entry-controls')
    expect(controls.classes()).not.toContain('menu-open')
    await wrapper.find('[data-test="entry-more-open"]').trigger('click')
    expect(controls.classes()).toContain('menu-open')
  })

  it('does not repeat the toolbar icons in the more-options menu', async () => {
    const wrapper = shallowMount(Entry, { props: { entry: baseEntry }, global: { stubs } })
    await wrapper.find('[data-test="entry-more-open"]').trigger('click')
    expect(wrapper.find('[data-test="menu-tags"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="menu-photo"]').exists()).toBe(false)
    // Only on the narrowest phones, which have no room for the pin
    expect(wrapper.find('[data-test="location-picker-open"]').classes()).toContain(
      'min-[24rem]:hidden',
    )
    expect(wrapper.find('[data-test="milestone-toggle"]').exists()).toBe(true)
  })

  it('gives Immich the photo icon and moves uploading to the menu, or the reverse', async () => {
    const config = useConfigStore()
    config.immichAuth = { url: 'https://immich.example', apiKey: 'key' }
    const wrapper = shallowMount(Entry, { props: { entry: baseEntry }, global: { stubs } })
    await wrapper.find('[data-test="entry-more-open"]').trigger('click')
    const shown = () =>
      ['immich-open', 'menu-immich', 'menu-photo'].filter((name) =>
        wrapper.find(`[data-test="${name}"]`).exists(),
      )
    expect(shown()).toEqual(['immich-open', 'menu-photo'])
    config.immichFirst = false
    await nextTick()
    expect(shown()).toEqual(['menu-immich'])
  })

  it('offers the raw data in the menu, but not of a covered entry', async () => {
    const open = async (entry: EntryType) => {
      const wrapper = shallowMount(Entry, { props: { entry }, global: { stubs } })
      await wrapper.find('[data-test="entry-more-open"]').trigger('click')
      return wrapper.find('[data-test="menu-raw-data"]').exists()
    }
    expect(await open(baseEntry)).toBe(true)
    expect(await open({ ...baseEntry, restricted: true })).toBe(false)
    // It would list the tag of a locked collection
    expect(await open({ ...baseEntry, tags: ['secret person'] })).toBe(false)
    entriesUnlocked = true
    expect(await open({ ...baseEntry, restricted: true })).toBe(true)
  })

  it('moves the toolbar icons into the more-options menu in focus mode', async () => {
    focusMode.value = true
    try {
      const wrapper = shallowMount(Entry, { props: { entry: baseEntry }, global: { stubs } })
      for (const icon of ['audio-open', 'favorite-toggle', 'location-open', 'tags-open']) {
        expect(wrapper.find(`[data-test="${icon}"]`).exists()).toBe(false)
      }
      // Always there, or the "..." button would move with every save
      expect(wrapper.find('.sync-status-indicator').exists()).toBe(true)
      const openMenu = () => wrapper.find('[data-test="entry-more-open"]').trigger('click')

      await openMenu()
      const pick = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
      await wrapper.find('[data-test="menu-photo"]').trigger('click')
      expect(pick).toHaveBeenCalledOnce()
      pick.mockRestore()
      expect(wrapper.find('[data-test="menu-photo"]').exists()).toBe(false)

      await openMenu()
      await wrapper.find('[data-test="menu-favorite"]').trigger('click')
      expect(toggleFavorite).toHaveBeenCalledWith(baseEntry._id)

      await openMenu()
      await wrapper.find('[data-test="menu-tags"]').trigger('click')
      expect(wrapper.findComponent({ name: 'TagModal' }).exists()).toBe(true)
    } finally {
      focusMode.value = false
    }
  })

  it('shows title and unlock prompt for restricted entry', () => {
    const entry: EntryType = { ...baseEntry, restricted: true, title: 'secret title' }
    const wrapper = shallowMount(Entry, {
      props: { entry, isActive: true },
      global: { stubs },
    })
    expect(wrapper.find('[data-test="entry-locked"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('secret title')
    expect(wrapper.classes()).toContain('locked-entry')
    expect(wrapper.classes()).toContain('restricted-entry')
  })

  it('displays content when globally unlocked', () => {
    entriesUnlocked = true
    const entry: EntryType = { ...baseEntry, restricted: true, content: 'secret' }
    const wrapper = shallowMount(Entry, {
      props: { entry, isActive: true },
      global: { stubs },
    })
    expect(wrapper.find('[data-test="entry-locked"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('secret')
    expect(wrapper.classes()).toContain('restricted-entry')
    expect(wrapper.classes()).not.toContain('locked-entry')
  })

  it('toggles location map when location info is clicked', async () => {
    const entry: EntryType = {
      ...baseEntry,
      location: { address: 'Berlin', latitude: 52, longitude: 13 },
    }
    const wrapper = shallowMount(Entry, {
      props: { entry, isActive: true },
      global: { stubs },
    })

    const toggle = wrapper.find('[data-test="location-toggle"]')
    expect(wrapper.findComponent({ name: 'EntryLocationMap' }).exists()).toBe(false)
    await toggle.trigger('click')
    expect(wrapper.findComponent({ name: 'EntryLocationMap' }).exists()).toBe(true)
    await toggle.trigger('click')
    expect(wrapper.findComponent({ name: 'EntryLocationMap' }).exists()).toBe(false)
  })

  it('updates entry date from exif', async () => {
    const exifDate = '2024:01:02 10:00:00'
    exifLoad.mockResolvedValueOnce({
      DateTimeOriginal: { description: exifDate },
    })
    dialogOpen.mockClear()

    const wrapper = shallowMount(Entry, {
      props: { entry: baseEntry, isActive: true },
      global: { stubs },
    })

    const file = new File(['data'], 'exif.png', { type: 'image/png' })
    const event = {
      target: { dataset: { entryId: baseEntry._id }, files: [file] },
    } as unknown as Event

    await (wrapper.vm as any).handleFileInput(event)

    const expectedDate = new Date('2024-01-02T10:00:00')
    expect(updateEntry).toHaveBeenCalledWith(baseEntry._id, {
      timestamp: expectedDate.getTime(),
      utcOffset: deviceOffset(expectedDate.getTime()),
    })
    // Asked in the app's own dialog, not the browser's confirm()
    expect(dialogOpen).toHaveBeenCalledWith(expect.objectContaining({ type: 'confirm' }))
  })

  it('shows full content when 20 lines or fewer', () => {
    const content20 = Array.from({ length: 20 }, () => 'a'.repeat(70)).join('\n')
    const wrapper = shallowMount(Entry, {
      props: { entry: { ...baseEntry, content: content20 }, isActive: true },
      global: { stubs },
    })

    const content = wrapper.find('.entry-content')
    const styleAttr = content.attributes('style') || ''
    expect(styleAttr).not.toContain('line-clamp')
    expect(wrapper.find('[data-test="content-toggle"]').exists()).toBe(false)
  })

  it('collapses long content to 10 lines and expands to full', async () => {
    const longContent = Array.from({ length: 25 }, () => 'a'.repeat(70)).join('\n')
    const wrapper = shallowMount(Entry, {
      props: { entry: { ...baseEntry, content: longContent }, isActive: true },
      global: { stubs },
    })

    const content = wrapper.find('.entry-content')
    let styleAttr = content.attributes('style') || ''
    expect(styleAttr).toContain('line-clamp: 10')

    const toggle = wrapper.find('[data-test="content-toggle"]')
    await toggle.trigger('click')
    styleAttr = content.attributes('style') || ''
    expect(styleAttr).not.toContain('line-clamp')

    await toggle.trigger('click')
    styleAttr = content.attributes('style') || ''
    expect(styleAttr).toContain('line-clamp: 10')
  })

  it('gives the "Show more" button its own room, so it covers no tags', () => {
    const longContent = 'a'.repeat(70 * 25)
    const wrapper = shallowMount(Entry, {
      props: { entry: { ...baseEntry, content: longContent, tags: ['Lake'] }, isActive: true },
      global: { stubs },
    })

    expect(wrapper.find('[data-test="content-toggle"]').classes()).not.toContain('absolute')
  })

  it('keeps entry expanded after editing', async () => {
    const longContent = Array.from({ length: 25 }, () => 'a'.repeat(70)).join('\n')
    const wrapper = shallowMount(Entry, {
      props: { entry: { ...baseEntry, content: longContent }, isActive: true },
      global: { stubs },
    })

    // entry is initially collapsed
    let styleAttr = wrapper.find('.entry-content').attributes('style') || ''
    expect(styleAttr).toContain('line-clamp: 10')

    // mock updateEntry to update the prop so watcher runs
    updateEntry.mockImplementationOnce(async (_id, changes) => {
      await wrapper.setProps({ entry: { ...baseEntry, content: changes.content as string } })
    })
    ;(wrapper.vm as any).editedEntry = {
      content: longContent + ' more',
      title: baseEntry.title,
      date: baseEntry.date,
    }

    await (wrapper.vm as any).handleDone()

    styleAttr = wrapper.find('.entry-content').attributes('style') || ''
    expect(styleAttr).not.toContain('line-clamp')
  })

  it('renders audio player for audio attachments', async () => {
    const blob = new Blob(['audio'], { type: 'audio/mpeg' })
    getEntryImage.mockResolvedValue(blob)
    ;(globalThis.URL as any).createObjectURL = vi.fn(() => 'blob:audio')
    const entry: EntryType = {
      ...baseEntry,
      _attachments: {
        'sound.mp3': { content_type: 'audio/mpeg', data: blob },
      },
    }
    const wrapper = shallowMount(Entry, {
      props: { entry, isActive: true },
      global: { stubs },
    })
    await flushPromises()
    await wrapper.vm.$nextTick()
    expect(getEntryImage).toHaveBeenCalledWith(entry._id, 'sound.mp3')
    expect((wrapper.vm as any).audioClips.length).toBe(1)
  })

  it.each(['', 'application/octet-stream', 'video/mpeg'])(
    'shows a player for an MP3 stored with type "%s"',
    async (type) => {
      getEntryImage.mockResolvedValue(new Blob(['audio'], { type }))
      const entry: EntryType = {
        ...baseEntry,
        _attachments: { 'Song.MP3': { content_type: type } as any },
      }
      const wrapper = shallowMount(Entry, { props: { entry }, global: { stubs } })
      await flushPromises()
      expect(wrapper.find('audio').exists()).toBe(true)
    },
  )

  it('offers another try when a recording could not be read', async () => {
    getEntryImage.mockRejectedValueOnce(new Error('missing'))
    getEntryImage.mockResolvedValue(new Blob(['audio'], { type: 'audio/mpeg' }))
    const entry: EntryType = {
      ...baseEntry,
      _attachments: { 'song.mp3': { content_type: 'audio/mpeg' } as any },
    }
    const wrapper = shallowMount(Entry, { props: { entry }, global: { stubs } })
    await flushPromises()
    expect(wrapper.find('audio').exists()).toBe(false)
    await wrapper.find('[data-test="audio-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('audio').exists()).toBe(true)
  })

  it('shows the title of a recording, or its file name', async () => {
    const blob = new Blob(['audio'], { type: 'audio/mpeg' })
    getEntryImage.mockResolvedValue(blob)
    const entry: EntryType = {
      ...baseEntry,
      _attachments: {
        'meeting-notes.mp3': { content_type: 'audio/mpeg', data: blob },
      },
    }

    const wrapper = shallowMount(Entry, {
      props: { entry, isActive: true },
      global: { stubs: { ...stubs, AttachmentTitle: false } },
    })

    await flushPromises()
    expect(wrapper.text()).toContain('meeting-notes.mp3')
    expect(wrapper.find('[data-test="audio-file-label"]').exists()).toBe(false)

    await wrapper.setProps({
      entry: { ...entry, attachmentTitles: { 'meeting-notes.mp3': 'Interview' } },
    })
    expect(wrapper.find('[data-test="attachment-title"]').text()).toBe('Interview')
    expect(wrapper.find('[data-test="audio-file-label"]').text()).toBe('meeting-notes.mp3')
  })

  it('leaves out the tag of a locked collection', async () => {
    const entry = { ...baseEntry, tags: ['secret person', 'Rome'] }
    const wrapper = shallowMount(Entry, { props: { entry }, global: { stubs } })
    await flushPromises()
    expect(wrapper.html()).toContain('Rome')
    expect(wrapper.html()).not.toContain('secret person')
  })

  it('asks for the PIN before a covered entry is no longer locked', async () => {
    hasPin = true
    try {
      const entry = { ...baseEntry, restricted: true }
      const wrapper = shallowMount(Entry, { props: { entry }, global: { stubs } })
      const toggle = async () => {
        await wrapper.get('[data-test="entry-more-open"]').trigger('click')
        await wrapper.get('[data-test="restrict-toggle"]').trigger('click')
      }
      await toggle()
      answerPinRequest(false)
      await flushPromises()
      expect(updateEntry).not.toHaveBeenCalled()
      await toggle()
      answerPinRequest(true)
      await flushPromises()
      expect(updateEntry).toHaveBeenCalledWith(entry._id, { restricted: false })
    } finally {
      hasPin = false
    }
  })
})
