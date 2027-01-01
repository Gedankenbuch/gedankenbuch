import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { useDialogStore } from '@/stores/dialog'
import { useDraftsStore } from '@/stores/drafts'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import type { Entry } from '@/types'
import { pendingShares } from '@/utils/sharedContent'
import { noticeConfirmed, setupDone } from '../useFirstUseNotice'
import { useSharedContent } from '../useSharedContent'

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRouter: () => ({
    currentRoute: { value: { name: 'timeline' } },
    push: vi.fn(),
    isReady: async () => {},
  }),
}))
vi.mock('@/utils/sharedContent', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/sharedContent')>()),
  pendingShares: vi.fn(),
}))

describe('useSharedContent', () => {
  const remove = vi.fn(async () => {})
  const share = { title: 'The Hobbit', text: 'https://example.com', url: '', files: [], remove }

  beforeEach(() => {
    remove.mockClear()
    noticeConfirmed.value = true
    setupDone.value = true
    setActivePinia(createTestingPinia({ createSpy: vi.fn }))
    vi.mocked(pendingShares).mockReset().mockResolvedValue([share])
    vi.mocked(useEntriesStore().addEntry).mockResolvedValue({ _id: 'entries/new' } as Entry)
    useLockStore().$patch({ initialized: true, locked: false })
    vi.mocked(useDialogStore().open).mockResolvedValue(true)
  })

  afterEach(() => vi.restoreAllMocks())

  it('makes an entry of a share and opens it for writing', async () => {
    const store = useEntriesStore()
    await useSharedContent()()
    expect(store.addEntry).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'The Hobbit' }),
      { show: true },
    )
    expect(remove).toHaveBeenCalled()
    expect(store.editRequestId).toBe('entries/new')
  })

  it('shows what was shared, and forgets it if the user did not want it', async () => {
    const dialog = useDialogStore()
    vi.mocked(dialog.open).mockResolvedValue(false)
    await useSharedContent()()
    expect(dialog.open).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('The Hobbit') }),
    )
    expect(useEntriesStore().addEntry).not.toHaveBeenCalled()
    expect(remove).toHaveBeenCalled()
  })

  it('leaves the share alone while the diary is locked or has no keys', async () => {
    useLockStore().locked = true
    await useSharedContent()()
    useLockStore().$patch({ locked: false, encryptionEnabled: true, keyring: null })
    await useSharedContent()()
    expect(pendingShares).not.toHaveBeenCalled()
  })

  it('leaves the share alone until the notice on first use is confirmed', async () => {
    noticeConfirmed.value = false
    await useSharedContent()()
    expect(pendingShares).not.toHaveBeenCalled()
  })

  it('saves the share but keeps unsaved text of another entry open', async () => {
    const store = useEntriesStore()
    useDraftsStore().restored = { 'entries/old': { entryId: 'entries/old', title: 'x', savedAt: 1 } }
    await useSharedContent()()
    expect(store.addEntry).toHaveBeenCalledWith(expect.anything(), { show: false })
    expect(store.editRequestId).toBeNull()
    expect(useDialogStore().alert).toHaveBeenCalled()
  })

  it('keeps the share and says so when the entry cannot be saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(useEntriesStore().addEntry).mockRejectedValue(new Error('full'))
    await useSharedContent()()
    expect(remove).not.toHaveBeenCalled()
    expect(useDialogStore().alert).toHaveBeenCalled()
  })
})
