import { describe, it, expect, vi, beforeEach } from 'vitest'

const open = vi.fn()
vi.mock('@/stores/dialog', () => ({ useDialogStore: () => ({ open }) }))

import i18n from '@/i18n'
import { editSession } from '../editSession'

describe('editSession', () => {
  beforeEach(() => {
    open.mockReset()
    editSession.end('1')
    editSession.end('2')
  })

  it('closes a clean editor without asking', async () => {
    const close = vi.fn()
    editSession.start({ entryId: '1', isDirty: () => false, close })
    expect(await editSession.leave('2')).toBe(true)
    expect(close).toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
  })

  it('asks before dropping unsaved changes, and keeps editing on No', async () => {
    const close = vi.fn()
    open.mockResolvedValue(false)
    editSession.start({ entryId: '1', isDirty: () => true, close })
    expect(await editSession.leave('2')).toBe(false)
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ type: 'confirm', destructive: true }))
    expect(close).not.toHaveBeenCalled()
    expect(editSession.hasUnsaved()).toBe(true)
  })

  it('goes back to the entry when the user keeps editing it, and asks by its name', async () => {
    const focus = vi.fn()
    open.mockResolvedValue(false)
    editSession.start({ entryId: '1', isDirty: () => true, close: vi.fn(), focus, name: () => 'Oslo' })
    await editSession.leave('2')
    expect(open.mock.calls[0][0].message).toBe(
      i18n.global.t('entry.discardMessageNamed', { name: 'Oslo' }),
    )
    expect(focus).toHaveBeenCalledOnce()
  })

  it('closes after the user agrees to discard', async () => {
    const close = vi.fn()
    open.mockResolvedValue(true)
    editSession.start({ entryId: '1', isDirty: () => true, close })
    expect(await editSession.leave()).toBe(true)
    expect(close).toHaveBeenCalled()
    expect(editSession.hasUnsaved()).toBe(false)
  })

  it("leaves the entry's own edit alone", async () => {
    const close = vi.fn()
    editSession.start({ entryId: '1', isDirty: () => true, close })
    expect(await editSession.leave('1')).toBe(true)
    expect(close).not.toHaveBeenCalled()
  })
})
