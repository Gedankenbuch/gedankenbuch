import { describe, it, expect } from 'vitest'
import { entryDomId, entryIdFromDomId, ENTRY_DOM_ID_PREFIX } from '../entryDomId'

describe('entryDomId', () => {
  it('removes the entries/ prefix for DOM usage and adds it back', () => {
    const original = 'entries/test-1'
    const domId = entryDomId(original)
    expect(domId).toBe(`${ENTRY_DOM_ID_PREFIX}test-1`)
    expect(entryIdFromDomId(domId)).toBe(original)

    const el = document.createElement('div')
    el.id = domId
    document.body.appendChild(el)
    expect(document.querySelector(`#${domId}`)).toBe(el)
    document.body.removeChild(el)
  })
})
