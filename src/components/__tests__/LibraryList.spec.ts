import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import LibraryList from '../LibraryList.vue'
import { readPackageLicense } from '../../../scripts/licenses'

afterEach(() => vi.unstubAllGlobals())

describe('LibraryList', () => {
  it('lists the libraries with their licences', async () => {
    const library = { name: 'vue', version: '3.5.0', identifier: 'MIT', text: 'The MIT License' }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([library])))
    const view = mount(LibraryList)
    await flushPromises()
    const text = view.get('[data-test="library"]').text()
    expect(text).toContain('vue')
    expect(text).toContain('The MIT License')
  })

  it('says so when the list is missing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    // Servers of single-page apps answer unknown addresses with the start page
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<!doctype html>')))
    const view = mount(LibraryList)
    await flushPromises()
    expect(view.find('[data-test="libraries-failed"]').exists()).toBe(true)
  })
})

describe('readPackageLicense', () => {
  it.each(['@ibm/plex-sans', 'leaflet.markercluster'])('finds the licence text of %s', (name) => {
    expect(readPackageLicense(name).text).toMatch(/copyright/i)
  })
})
