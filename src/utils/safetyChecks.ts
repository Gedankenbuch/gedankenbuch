/**
 * How well the diary is protected against being read by others and against
 * being lost. Only judges facts; the safety store collects them.
 */

/** 'hint' is worth knowing but doesn't change the shield's color. */
export type SafetyLevel = 'ok' | 'hint' | 'pending' | 'warn' | 'bad'
export type SafetyState = 'ok' | 'pending' | 'warn' | 'bad'

export type SafetyAction =
  | { kind: 'page'; page: 'sync' | 'lock' | 'backup' }
  | { kind: 'compare' }
  | { kind: 'persist' }
  | { kind: 'update' }

export interface SafetyCheck {
  id: 'pin' | 'autoLock' | 'encryption' | 'https' | 'sync' | 'complete' | 'backup' | 'storage' | 'version'
  /** Which text to show: safety.checks.<id>.<result> */
  result: string
  level: SafetyLevel
  params?: Record<string, string | number>
  /** Unix ms, shown in the text as {date} */
  date?: number
  action?: SafetyAction
}

export interface SafetyFacts {
  now: number
  hasPin: boolean
  /** Minutes; 0 means never */
  lockTimeout: number
  encryptionEnabled: boolean
  /** This device holds the diary keys */
  encryptionUnlocked: boolean
  /** Entries and pages with readable parts although encryption is on; null while unknown */
  unencryptedCount: number | null
  remoteUrl: string
  hasSyncLogin: boolean
  syncEnabled: boolean
  syncStatus: string
  /** Last comparison with the server; null before the first one */
  comparison: SyncCheckResult | null
  /** Unix ms; null if there never was one, undefined while unknown */
  lastBackupAt: number | null | undefined
  autoBackup: AutoBackupState
  /** Whether the browser promised to keep the data; null if it can't tell, undefined while unknown */
  persisted: boolean | null | undefined
  /** The number of this version of the app */
  appVersion: string
  /** 'unknown' if a self-hosted server doesn't look for newer versions */
  appUpdate: 'none' | 'available' | 'unknown'
}

export type SyncCheckResult =
  | { at: number; ok: true; total: number }
  | { at: number; ok: false; reason: 'pending'; missing: number }
  | { at: number; ok: false; reason: 'failed' }

/**
 * Automatic backups: 'waiting' for the browser's permission to use the
 * folder, 'failed' if the last one didn't work.
 */
export type AutoBackupState = 'off' | 'ok' | 'waiting' | 'failed'

const DAY = 24 * 60 * 60 * 1000
export const BACKUP_MAX_AGE_DAYS = 90

/** Whether traffic to this sync address can't be read on the way. */
export function isSecureSyncUrl(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url)
    if (protocol === 'https:') return true
    // Never leaves the device
    return ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
  } catch {
    return false
  }
}

export function evaluateSafety(facts: SafetyFacts): SafetyCheck[] {
  const checks: SafetyCheck[] = []
  const lockPage: SafetyAction = { kind: 'page', page: 'lock' }
  const syncPage: SafetyAction = { kind: 'page', page: 'sync' }

  if (facts.hasPin) {
    checks.push({ id: 'pin', result: 'ok', level: 'ok' })
    checks.push(
      facts.lockTimeout > 0
        ? { id: 'autoLock', result: 'ok', level: 'ok', params: { n: facts.lockTimeout } }
        : { id: 'autoLock', result: 'never', level: 'warn', action: lockPage },
    )
  } else {
    checks.push({ id: 'pin', result: 'missing', level: 'bad', action: lockPage })
  }

  checks.push(encryptionCheck(facts, lockPage))

  if (facts.remoteUrl) {
    checks.push(
      isSecureSyncUrl(facts.remoteUrl)
        ? { id: 'https', result: 'ok', level: 'ok' }
        : {
            id: 'https',
            result: 'insecure',
            level: facts.syncEnabled ? 'bad' : 'warn',
            action: syncPage,
          },
    )
  }

  const backupAge = facts.lastBackupAt ? facts.now - facts.lastBackupAt : Infinity
  const recentBackup = backupAge <= BACKUP_MAX_AGE_DAYS * DAY

  if (['error', 'auth failed'].includes(facts.syncStatus)) {
    checks.push({ id: 'sync', result: 'failed', level: 'bad', action: syncPage })
  } else if (!facts.syncEnabled && facts.autoBackup === 'ok' && recentBackup) {
    // Nobody with one device needs sync if backups happen by themselves
    checks.push({ id: 'sync', result: 'offWithBackups', level: 'hint', action: syncPage })
  } else if (!facts.syncEnabled) {
    // Without a second copy anywhere, losing this device loses the diary
    const level =
      facts.lastBackupAt === undefined ? 'pending' : recentBackup ? 'warn' : 'bad'
    checks.push({ id: 'sync', result: 'off', level, action: syncPage })
  } else if (!facts.hasSyncLogin) {
    checks.push({ id: 'sync', result: 'noLogin', level: 'bad', action: syncPage })
  } else if (facts.syncStatus === 'offline') {
    checks.push({ id: 'sync', result: 'offline', level: 'warn', action: syncPage })
  } else {
    checks.push({ id: 'sync', result: 'ok', level: 'ok' })
    checks.push(completeCheck(facts.comparison))
  }

  const backupPage: SafetyAction = { kind: 'page', page: 'backup' }
  if (facts.autoBackup === 'waiting' || facts.autoBackup === 'failed') {
    checks.push({ id: 'backup', result: facts.autoBackup, level: 'warn', action: backupPage })
  } else if (facts.lastBackupAt === undefined) {
    checks.push({ id: 'backup', result: 'checking', level: 'pending' })
  } else {
    if (facts.lastBackupAt === null) {
      checks.push({ id: 'backup', result: 'never', level: 'warn', action: backupPage })
    } else if (recentBackup) {
      checks.push({ id: 'backup', result: 'ok', level: 'ok', date: facts.lastBackupAt })
    } else {
      checks.push({
        id: 'backup',
        result: 'old',
        level: 'warn',
        date: facts.lastBackupAt,
        action: backupPage,
      })
    }
  }

  if (facts.persisted === true) {
    checks.push({ id: 'storage', result: 'ok', level: 'ok' })
  } else if (facts.persisted === false) {
    checks.push({
      id: 'storage',
      result: 'notPersisted',
      // With sync the entries come back; without it they'd be gone
      level: facts.syncEnabled ? 'hint' : 'warn',
      action: { kind: 'persist' },
    })
  }

  const version = { id: 'version', params: { version: facts.appVersion } } as const
  if (facts.appUpdate === 'available') {
    checks.push({ ...version, result: 'old', level: 'warn', action: { kind: 'update' } })
  } else if (facts.appUpdate === 'unknown') {
    checks.push({ ...version, result: 'unknown', level: 'hint' })
  } else {
    checks.push({ ...version, result: 'ok', level: 'ok' })
  }

  return checks
}

function encryptionCheck(facts: SafetyFacts, action: SafetyAction): SafetyCheck {
  const id = 'encryption'
  if (!facts.encryptionEnabled) {
    return { id, result: facts.syncEnabled ? 'offSyncing' : 'off', level: 'warn', action }
  }
  if (!facts.encryptionUnlocked) return { id, result: 'locked', level: 'warn', action }
  if (facts.unencryptedCount === null) return { id, result: 'checking', level: 'pending' }
  if (facts.unencryptedCount > 0) {
    return {
      id,
      result: 'partial',
      level: 'warn',
      params: { n: facts.unencryptedCount },
      action,
    }
  }
  return { id, result: 'ok', level: 'ok' }
}

function completeCheck(comparison: SyncCheckResult | null): SafetyCheck {
  const id = 'complete'
  const action: SafetyAction = { kind: 'compare' }
  if (!comparison) return { id, result: 'checking', level: 'pending' }
  const date = comparison.at
  if (comparison.ok) {
    return { id, result: 'ok', level: 'ok', params: { n: comparison.total }, date, action }
  }
  if (comparison.reason === 'failed') return { id, result: 'failed', level: 'warn', date, action }
  return { id, result: 'pending', level: 'warn', params: { n: comparison.missing }, date, action }
}

/** The color of the shield: the worst of all checks. */
export function overallSafety(checks: SafetyCheck[]): SafetyState {
  for (const level of ['bad', 'warn', 'pending'] as const) {
    if (checks.some((c) => c.level === level)) return level
  }
  return 'ok'
}
