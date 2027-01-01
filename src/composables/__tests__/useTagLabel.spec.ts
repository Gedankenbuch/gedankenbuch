import { describe, expect, it, vi } from 'vitest'
import { createTestingPinia } from '@pinia/testing'
import { useTagLabel } from '../useTagLabel'

const page = (kind: string, title: string, tag: string) => ({
  _id: `pages/${tag}`,
  kind,
  title,
  content: '',
  tag,
})

describe('useTagLabel', () => {
  it('shows what a person is called, unless several are called that', () => {
    const pages = [
      page('person', 'Dad', 'Hans Meier'),
      page('person', 'Anna', 'Anna Berg'),
      page('person', 'Anna', 'Anna Klein'),
      page('journey', 'Albanien', 'Albanien 2022-09'),
    ]
    createTestingPinia({ createSpy: vi.fn, initialState: { pages: { pages } } })
    const { labelOf, fullTag } = useTagLabel()
    expect(labelOf('Hans Meier')).toBe('Dad')
    expect(fullTag('Hans Meier')).toBe('Hans Meier')
    for (const tag of ['Anna Berg', 'Albanien 2022-09', 'Rom']) {
      expect(labelOf(tag)).toBe(tag)
      expect(fullTag(tag)).toBeUndefined()
    }
  })
})
