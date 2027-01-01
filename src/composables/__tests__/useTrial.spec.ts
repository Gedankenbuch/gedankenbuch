import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import db from '@/services/db'
import { useConfigStore } from '@/stores/config'
import { editSession } from '@/utils/editSession'
import {
  confirmNotice,
  diaryOpen,
  finishSetup,
  rememberSample,
  setupDone,
  startTrial,
  trialEnded,
} from '../useFirstUseNotice'
import { useTrial } from '../useTrial'

let nextId = 0
async function add(count: number): Promise<string[]> {
  const ids = Array.from({ length: count }, () => `entries/${nextId++}`)
  for (const _id of ids) {
    await db.addEntry({ _id, title: 'x', content: '', timestamp: Date.now() })
  }
  return ids
}

describe('useTrial', () => {
  let scope: EffectScope
  let config: ReturnType<typeof useConfigStore>
  let checkTrial: () => Promise<void>

  beforeEach(async () => {
    localStorage.clear()
    await db.reset()
    setActivePinia(createPinia())
    config = useConfigStore()
    setupDone.value = false
    trialEnded.value = false
    confirmNotice()
    startTrial()
    scope = effectScope()
    checkTrial = scope.run(useTrial)!.checkTrial
  })
  afterEach(() => {
    scope.stop()
    editSession.end('open')
  })

  it('ends with the fifth entry', async () => {
    await add(4)
    await checkTrial()
    expect(diaryOpen.value).toBe(true)
    await add(1)
    await checkTrial()
    expect(diaryOpen.value).toBe(false)
  })

  it('does not count the sample entries', async () => {
    const samples = await add(10)
    samples.forEach((id) => rememberSample(id))
    await add(4)
    await checkTrial()
    expect(trialEnded.value).toBe(false)
    await add(1)
    await checkTrial()
    expect(trialEnded.value).toBe(true)
  })

  it('waits until the entry being written is closed', async () => {
    editSession.start({ entryId: 'open', isDirty: () => false, close: () => {} })
    await add(5)
    await checkTrial()
    expect(trialEnded.value).toBe(false)
    editSession.end('open')
    await vi.waitFor(() => expect(trialEnded.value).toBe(true))
  })

  it('leaves a diary alone that is set up', async () => {
    finishSetup()
    await add(5)
    await checkTrial()
    expect(trialEnded.value).toBe(false)
  })

  it('needs no setup once sync is on, whatever the entries', async () => {
    await add(5)
    config.syncEnabled = true
    await nextTick()
    await checkTrial()
    expect(setupDone.value).toBe(true)
    expect(diaryOpen.value).toBe(true)
  })
})
