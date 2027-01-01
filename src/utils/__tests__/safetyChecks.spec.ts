import { describe, it, expect } from 'vitest'
import en from '@/i18n/locales/en.json'
import de from '@/i18n/locales/de.json'
import {
  BACKUP_MAX_AGE_DAYS,
  evaluateSafety,
  isSecureSyncUrl,
  overallSafety,
  type SafetyCheck,
  type SafetyFacts,
} from '../safetyChecks'

const NOW = Date.UTC(2026, 11, 26)
const DAY = 24 * 60 * 60 * 1000

const safe: SafetyFacts = {
  now: NOW,
  hasPin: true,
  lockTimeout: 10,
  encryptionEnabled: true,
  encryptionUnlocked: true,
  unencryptedCount: 0,
  remoteUrl: 'https://couch.example.com/diary',
  hasSyncLogin: true,
  syncEnabled: true,
  syncStatus: 'paused',
  comparison: { at: NOW, ok: true, total: 12 },
  autoBackup: 'off',
  lastBackupAt: NOW - DAY,
  persisted: true,
  appVersion: '2026.12.26.1436',
  appUpdate: 'none',
}

const variants: Partial<SafetyFacts>[] = [
  {},
  { hasPin: false },
  { lockTimeout: 0 },
  { encryptionEnabled: false },
  { encryptionEnabled: false, syncEnabled: false },
  { encryptionUnlocked: false },
  { unencryptedCount: null },
  { unencryptedCount: 3 },
  { remoteUrl: 'http://couch.example.com/diary' },
  { syncEnabled: false, syncStatus: 'auth failed' },
  { hasSyncLogin: false },
  { syncStatus: 'offline' },
  { comparison: null },
  { comparison: { at: NOW, ok: false, reason: 'pending', missing: 2 } },
  { comparison: { at: NOW, ok: false, reason: 'failed' } },
  { lastBackupAt: undefined },
  { lastBackupAt: null },
  { lastBackupAt: NOW - (BACKUP_MAX_AGE_DAYS + 1) * DAY },
  { persisted: false },
  { appUpdate: 'available' },
  { appUpdate: 'unknown' },
]

const check = (changes: Partial<SafetyFacts>, id: SafetyCheck['id']) =>
  evaluateSafety({ ...safe, ...changes }).find((c) => c.id === id)
const overall = (changes: Partial<SafetyFacts>) =>
  overallSafety(evaluateSafety({ ...safe, ...changes }))

describe('safety checks', () => {
  it('is green only when everything is in order', () => {
    expect(overall({})).toBe('ok')
    expect(evaluateSafety(safe).every((c) => c.level === 'ok')).toBe(true)
  })

  it('is red without a PIN, and does not talk about auto-lock then', () => {
    expect(overall({ hasPin: false })).toBe('bad')
    expect(check({ hasPin: false }, 'autoLock')).toBeUndefined()
  })

  it('is red when sync stopped, also though it is off by then', () => {
    expect(check({ syncEnabled: false, syncStatus: 'error' }, 'sync')).toMatchObject({
      result: 'failed',
      level: 'bad',
    })
  })

  it('is only amber while offline, since sync goes on by itself', () => {
    expect(overall({ syncStatus: 'offline', comparison: null })).toBe('warn')
  })

  it('takes sync being off more seriously without a recent backup', () => {
    expect(check({ syncEnabled: false }, 'sync')?.level).toBe('warn')
    expect(check({ syncEnabled: false, lastBackupAt: null }, 'sync')?.level).toBe('bad')
    expect(check({ syncEnabled: false, lastBackupAt: NOW - 400 * DAY }, 'sync')?.level).toBe('bad')
  })

  it('only claims complete sync after a comparison that matched', () => {
    expect(check({ comparison: null }, 'complete')?.level).toBe('pending')
    expect(
      check({ comparison: { at: NOW, ok: false, reason: 'pending', missing: 2 } }, 'complete'),
    ).toMatchObject({ level: 'warn', params: { n: 2 } })
    expect(check({ syncEnabled: false }, 'complete')).toBeUndefined()
  })

  it('checks https only when there is a server', () => {
    expect(check({ remoteUrl: '', syncEnabled: false }, 'https')).toBeUndefined()
    expect(check({ remoteUrl: 'http://a.b/c' }, 'https')?.level).toBe('bad')
    expect(check({ remoteUrl: 'http://a.b/c', syncEnabled: false }, 'https')?.level).toBe('warn')
  })

  it('does not change the color because of storage that sync can restore', () => {
    expect(overall({ persisted: false })).toBe('ok')
    expect(check({ persisted: false, syncEnabled: false }, 'storage')?.level).toBe('warn')
  })

  it('stays gray while something is still unknown', () => {
    expect(overall({ comparison: null })).toBe('pending')
    expect(overall({ lastBackupAt: undefined })).toBe('pending')
    expect(overall({ comparison: null, lockTimeout: 0 })).toBe('warn')
  })

  it('recognizes addresses that nobody can listen in on', () => {
    expect(isSecureSyncUrl('https://a.b/c')).toBe(true)
    expect(isSecureSyncUrl('http://localhost:5984/c')).toBe(true)
    expect(isSecureSyncUrl('http://192.168.1.5:5984/c')).toBe(false)
    expect(isSecureSyncUrl('a.b/c')).toBe(false)
  })

  it.each([
    ['en', en],
    ['de', de],
  ])('has a text for every outcome (%s)', (_, messages) => {
    const texts = messages.safety.checks as unknown as Record<string, Record<string, unknown>>
    for (const changes of variants) {
      for (const c of evaluateSafety({ ...safe, ...changes })) {
        expect(texts[c.id]?.[c.result], `${c.id}.${c.result}`).toMatchObject({
          title: expect.any(String),
          detail: expect.any(String),
        })
        if (c.action) expect(texts[c.id]?.action, c.id).toEqual(expect.any(String))
      }
    }
  })
})

describe('automatic backups', () => {
  const find = (facts: Partial<SafetyFacts>, id: string) =>
    evaluateSafety({ ...safe, ...facts }).find((c) => c.id === id)

  it('make sync optional while they work', () => {
    const off = { syncEnabled: false, remoteUrl: '', lastBackupAt: NOW }
    expect(find(off, 'sync')?.level).toBe('warn')
    expect(find({ ...off, autoBackup: 'ok' }, 'sync')?.level).toBe('hint')
    expect(find({ ...off, autoBackup: 'failed' }, 'sync')?.level).toBe('warn')
  })

  it('are a thing to do when they stop', () => {
    expect(find({ autoBackup: 'waiting' }, 'backup')).toMatchObject({ result: 'waiting', level: 'warn' })
    expect(find({ autoBackup: 'failed' }, 'backup')).toMatchObject({ result: 'failed', level: 'warn' })
  })

  it('turns amber when there is a newer version, and stays green when nobody knows', () => {
    expect(overall({ appUpdate: 'available' })).toBe('warn')
    expect(check({ appUpdate: 'available' }, 'version')?.action).toEqual({ kind: 'update' })
    expect(overall({ appUpdate: 'unknown' })).toBe('ok')
  })
})
