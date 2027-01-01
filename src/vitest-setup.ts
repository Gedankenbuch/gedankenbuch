import { vi } from 'vitest'
import { config } from '@vue/test-utils'
import en from './i18n/locales/en.json'

// Helper to resolve nested translation keys
const translate = (key: string) => {
  if (!key) return ''
  const parts = key.split('.')
  let result: unknown = en
  for (const part of parts) {
    if (result && typeof result === 'object' && part in result) {
      result = (result as Record<string, unknown>)[part]
    } else {
      return key
    }
  }
  return typeof result === 'string' ? result : key
}

// Mock vue-i18n composable
vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: translate,
    tm: (key: string) => {
      const parts = key.split('.')
      let result: unknown = en
      for (const part of parts) {
        if (result && typeof result === 'object' && part in result) {
            result = (result as Record<string, unknown>)[part]
        } else {
            return []
        }
      }
      return Array.isArray(result) ? result : []
    },
    rt: (val: unknown) => val,
    locale: { value: 'en' }
  }),
  useI18nStore: () => ({
     locale: 'en'
  })
}))

// Provide global mocks for templates
config.global.mocks = {
  $t: translate,
  $tm: (key: string) => {
    const parts = key.split('.')
    let result: unknown = en
    for (const part of parts) {
      if (result && typeof result === 'object' && part in result) {
        result = (result as Record<string, unknown>)[part]
      } else {
        return []
      }
    }
    return Array.isArray(result) ? result : []
  }
}

// Mock common utilities if needed
vi.mock('@/i18n', () => ({
  default: {
    global: {
      locale: { value: 'en' },
      t: translate,
    }
  }
}))
