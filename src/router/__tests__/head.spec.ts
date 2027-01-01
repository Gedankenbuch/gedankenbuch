import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { docTexts } from '@/data/docTexts'
import i18n from '@/i18n'
import { updateHead } from '../head'

const copy = vi.hoisted(() => ({ selfHosted: false }))
vi.mock('@/selfHost', () => copy)

const at = (name: string, path: string, params = {}) =>
  updateHead({ name, path, params } as unknown as RouteLocationNormalizedLoaded)
const meta = (name: string) => document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content
const canonical = () =>
  [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]')].map((l) => l.href)

describe('updateHead', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
    copy.selfHosted = false
    i18n.global.locale.value = 'en'
  })

  it('names the page of the documentation', async () => {
    await at('docs', '/docs/sync', { page: 'sync' })
    expect(document.title).toBe(`${docTexts.en.sync.title} · Gedankenbuch`)
    expect(canonical()).toEqual(['https://gedankenbuch.app/docs/sync'])
    expect(meta('robots')).toBeUndefined()
  })

  it('gives each language of the documentation its own address', async () => {
    await at('docs', '/docs/de/sync', { language: 'de', page: 'sync' })
    expect(document.title).toBe(`${docTexts.de.sync.title} · Gedankenbuch`)
    expect(canonical()).toEqual(['https://gedankenbuch.app/docs/de/sync'])
    const others = [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="alternate"]')]
    expect(others.map((l) => [l.hreflang, l.href])).toEqual([
      ['en', 'https://gedankenbuch.app/docs/sync'],
      ['de', 'https://gedankenbuch.app/docs/de/sync'],
      ['x-default', 'https://gedankenbuch.app/docs/sync'],
    ])
  })

  it('keeps self-hosted copies out of search engines', async () => {
    copy.selfHosted = true
    await at('docs', '/docs/sync', { page: 'sync' })
    expect(meta('robots')).toBe('noindex')
    expect(canonical()).toEqual([])
  })

  it('keeps the diary itself out of search engines, and only that', async () => {
    await at('page', '/collections/1')
    expect(meta('robots')).toBe('noindex')
    expect(canonical()).toEqual([])
    expect(document.title).toBe('Gedankenbuch')
    await at('privacy', '/privacy')
    expect(meta('robots')).toBeUndefined()
  })
})
