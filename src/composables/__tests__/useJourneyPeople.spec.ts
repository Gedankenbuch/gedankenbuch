import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { useLockStore } from '@/stores/lock'
import { usePagesStore, type EntryRef } from '@/stores/pages'
import type { Page } from '@/types/page'
import { useEntryPeople, useJourneyPeople } from '../useJourneyPeople'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))

const page = (kind: string, tag: string, more: Partial<Page> = {}): Page => ({
  _id: `pages/${tag}`,
  kind,
  title: tag,
  tag,
  content: '',
  ...more,
})
const refs = (...ids: string[]): EntryRef[] => ids.map((id) => ({ id, timestamp: 1 }))

function names(tagged: Record<string, EntryRef[]>, use = useJourneyPeople) {
  const people = use(ref(new Map(Object.entries(tagged))))
  return Object.fromEntries([...people.value].map(([id, list]) => [id, list.map((p) => p.title)]))
}

describe('useJourneyPeople', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    usePagesStore().pages = [
      page('journey', 'Norway'),
      page('journey', 'Alps'),
      page('other', 'Garden'),
      page('person', 'Ben'),
      page('person', 'Anna'),
      page('person', 'Me', { self: true }),
    ]
  })

  it('finds the people on the entries of each journey, most frequent first', () => {
    const tagged = {
      Norway: refs('1', '2'),
      Alps: refs('3'),
      Garden: refs('4'),
      Ben: refs('1', '4'),
      Anna: refs('1', '2', '9'),
      Me: refs('1', '2', '3'),
    }
    expect(names(tagged)).toEqual({ 'pages/Norway': ['Anna', 'Ben'] })
    expect(names(tagged, useEntryPeople)).toEqual({
      1: ['Ben', 'Anna'],
      2: ['Anna'],
      4: ['Ben'],
      9: ['Anna'],
    })
  })

  it('tells nothing about hidden entries, people and journeys until unlocked', () => {
    usePagesStore().pages = [
      page('journey', 'Norway'),
      page('journey', 'Secret', { restricted: true }),
      page('person', 'Anna'),
      page('person', 'Ben', { restricted: true }),
    ]
    const hidden = { id: '1', timestamp: 1, restricted: true }
    const tagged = {
      Norway: [hidden, ...refs('2')],
      Secret: refs('3'),
      Anna: [hidden, ...refs('3')],
      Ben: refs('2'),
    }
    expect(names(tagged)).toEqual({})
    expect(names(tagged, useEntryPeople)).toEqual({ 3: ['Anna'] })
    useLockStore().entriesUnlocked = true
    expect(names(tagged)).toEqual({ 'pages/Norway': ['Anna', 'Ben'], 'pages/Secret': ['Anna'] })
  })
})
