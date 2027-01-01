import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import i18n from '@/i18n'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import type { Entry } from '@/types'
import type { Page } from '@/types/page'
import PageLinks from '../PageLinks.vue'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))

const page = (kind: string, tag: string, more: Partial<Page> = {}): Page => ({
  _id: `pages/${tag}`,
  kind,
  title: tag,
  tag,
  content: '',
  ...more,
})
const entry = (timestamp: number, ...tags: string[]) => ({ timestamp, tags }) as Entry

function names(entries: Entry[]): string[] {
  const wrapper = mount(PageLinks, {
    props: { entries },
    global: { plugins: [i18n], stubs: { RouterLink: RouterLinkStub, PageCover: true } },
  })
  return wrapper.findAll('[data-test=page-link]').map((link) => link.text())
}

describe('PageLinks', () => {
  const norway = page('journey', 'Norway')
  const anna = page('person', 'Anna')
  const ben = page('person', 'Ben')

  beforeEach(() => {
    setActivePinia(createPinia())
    usePagesStore().pages = [norway, anna, ben, page('other', 'Food')]
  })

  it('lists the people in the entries of a journey, most frequent first', () => {
    const entries = [entry(1, 'Norway', 'Ben', 'Anna'), entry(2, 'Norway', 'Anna', 'Food', 'x')]
    expect(names(entries)).toEqual(['Anna', 'Ben'])
  })

  it('leaves out hidden pages until unlocked', () => {
    usePagesStore().pages = [norway, page('person', 'Anna', { restricted: true })]
    const entries = [entry(1, 'Norway', 'Anna')]
    expect(names(entries)).toEqual([])
    useLockStore().entriesUnlocked = true
    expect(names(entries)).toEqual(['Anna'])
  })
})
