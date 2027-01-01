import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useLockStore } from '../lock'
import { useDraftsStore } from '../drafts'
import { webcrypto } from 'node:crypto'
import db from '@/services/db'
import { registerPasskey, unlockPinWithPasskey } from '@/services/passkeys'
import { deriveLegacyPinKey, encrypt, legacyPinHash } from '@/services/crypto'

vi.stubGlobal('crypto', webcrypto as unknown as Crypto)

const mockLoadEntries = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const mockSaveLockTimeout = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const mockClearAuth = vi.hoisted(() => vi.fn())
const mockLoadAuth = vi.hoisted(() => vi.fn())

vi.mock('../entries', () => ({
  useEntriesStore: () => ({
    entries: [],
    loadEntries: mockLoadEntries,
    resetIndexState: vi.fn(),
    $reset: vi.fn(),
    ensureEntryIndexLoaded: vi.fn(),
    getOnThisDayEntries: vi.fn().mockResolvedValue([]),
  }),
}))

vi.mock('../config', () => ({
  useConfigStore: () => ({
    clearAuth: mockClearAuth,
    loadAuth: mockLoadAuth,
  }),
}))

// Stateful fake of the local config doc so PIN changes and migrations can be checked
const fake = vi.hoisted(() => ({
  cfg: {} as {
    pinRecord?: import('@/services/crypto').PinRecord
    remoteAuth?: string
    immichAuth?: string
    localWrappedMasterKey?: string
  },
  drafts: null as string | null,
}))

vi.mock('@/services/db', async () => {
  const { encrypt, decrypt } =
    await vi.importActual<typeof import('@/services/crypto')>('@/services/crypto')
  return {
    default: {
      getPinRecord: vi.fn(async () => fake.cfg.pinRecord ?? null),
      savePinRecord: vi.fn(
        async (
          record: import('@/services/crypto').PinRecord,
          wrapped: import('@/services/db').WrappedSecrets = {},
        ) => {
          fake.cfg.pinRecord = record
          for (const f of ['remoteAuth', 'immichAuth', 'localWrappedMasterKey'] as const) {
            if (wrapped[f] === null) delete fake.cfg[f]
            else if (wrapped[f] !== undefined) fake.cfg[f] = wrapped[f]
          }
        },
      ),
      clearPinRecord: vi.fn(async () => {
        delete fake.cfg.pinRecord
      }),
      sealRemoteAuth: vi.fn((u: string, p: string, key: CryptoKey) =>
        encrypt(key, JSON.stringify({ username: u, password: p })),
      ),
      getRemoteAuth: vi.fn(async (key: CryptoKey) => {
        if (!fake.cfg.remoteAuth) return null
        try {
          return JSON.parse(await decrypt(key, fake.cfg.remoteAuth))
        } catch {
          return null
        }
      }),
      sealImmichAuth: vi.fn((auth: object, key: CryptoKey) => encrypt(key, JSON.stringify(auth))),
      getImmichAuth: vi.fn(async (key: CryptoKey) => {
        if (!fake.cfg.immichAuth) return null
        try {
          return JSON.parse(await decrypt(key, fake.cfg.immichAuth))
        } catch {
          return null
        }
      }),
      clearImmichAuth: vi.fn(async () => {
        delete fake.cfg.immichAuth
      }),
      getLockTimeout: vi.fn().mockResolvedValue(10),
      saveLockTimeout: mockSaveLockTimeout,
      getLastUnlockDate: vi.fn().mockResolvedValue('2023-01-01'),
      saveLastUnlockDate: vi.fn(),
      onSyncChange: vi.fn(),
      clearRemoteAuth: vi.fn(async () => {
        delete fake.cfg.remoteAuth
      }),
      getBiometricData: vi
        .fn()
        .mockResolvedValue({ enrollment: null, hasLegacyPlaintextPin: false }),
      saveBiometricData: vi.fn().mockResolvedValue(undefined),
      clearBiometricData: vi.fn().mockResolvedValue(undefined),
      getGlobalEncryptionSettings: vi.fn().mockResolvedValue(null),
      saveGlobalEncryptionSettings: vi.fn().mockResolvedValue(undefined),
      clearGlobalEncryptionSettings: vi.fn().mockResolvedValue(undefined),
      getKnownEncryption: vi.fn().mockResolvedValue(null),
      saveKnownEncryption: vi.fn().mockResolvedValue(undefined),
      clearKnownEncryption: vi.fn().mockResolvedValue(undefined),
      clearLocalEncryptedMasterKey: vi.fn(async () => {
        delete fake.cfg.localWrappedMasterKey
      }),
      getLocalEncryptedMasterKey: vi.fn(async () => fake.cfg.localWrappedMasterKey),
      saveLocalEncryptedMasterKey: vi.fn(async (k: string) => {
        fake.cfg.localWrappedMasterKey = k
      }),
      getDrafts: vi.fn(async () => fake.drafts),
      saveDrafts: vi.fn(async (payload: string) => {
        fake.drafts = payload
      }),
      clearDrafts: vi.fn(async () => {
        fake.drafts = null
      }),
      getLanguage: vi.fn(async () => 'en'),
      saveLanguage: vi.fn(async () => {}),
    },
  }
})

vi.mock('@/services/passkeys', () => ({
  isPasskeySupported: vi.fn().mockResolvedValue(true),
  registerPasskey: vi.fn(),
  unlockPinWithPasskey: vi.fn(),
}))

const pushMock = vi.hoisted(() => vi.fn())

vi.mock('@/router', () => ({
  default: {
    push: pushMock,
  },
}))

describe('lock store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    pushMock.mockClear()
    fake.cfg = {}
    fake.drafts = null
  })

  it('sets and verifies pin', async () => {
    const store = useLockStore()
    await store.load()
    expect(store.initialized).toBe(true)
    expect(store.locked).toBe(false)
    await store.setPin('1234')
    expect(store.locked).toBe(true)
    const ok = await store.unlock('1234')
    expect(ok).toBe(true)
    expect(store.locked).toBe(false)
    // expect(mockLoadEntries).toHaveBeenCalled()
    expect(mockLoadAuth).toHaveBeenCalled()
    const bad = await store.unlock('0000')
    expect(bad).toBe(false)
  })

  it('keeps unsaved edits encrypted across a lock and restores them on unlock', async () => {
    const store = useLockStore()
    const drafts = useDraftsStore()
    await store.load()
    await store.setPin('1234')
    await store.unlock('1234')

    const unregister = drafts.register('entries/1', () => ({
      entryId: 'entries/1',
      content: '<p>half a thought</p>',
    }))
    store.lock()
    unregister()
    await vi.waitFor(() => expect(fake.drafts).not.toBeNull())
    expect(fake.drafts).not.toContain('half a thought')
    expect(atob(fake.drafts!)).not.toContain('half a thought')

    expect(await store.unlock('1234')).toBe(true)
    expect(drafts.restored['entries/1'].content).toBe('<p>half a thought</p>')
    expect(fake.drafts).not.toBeNull() // kept until saved or discarded
    expect(drafts.takeLandingRoute()).toEqual({ path: '/', hash: '#E-1' })
  })

  it('updates lock timeout', async () => {
    const store = useLockStore()
    await store.load()
    expect(store.lockTimeout).toBe(10)
    await store.setLockTimeout(5)
    expect(store.lockTimeout).toBe(5)
    expect(mockSaveLockTimeout).toHaveBeenCalledWith(5)
  })

  it('resets entriesUnlocked on lock', () => {
    const store = useLockStore()
    store.hasPin = true
    store.entriesUnlocked = true
    store.lock()
    expect(store.entriesUnlocked).toBe(false)
    expect(pushMock).toHaveBeenCalledWith('/')
  })

  describe('passkey unlock', () => {
    const enrollment = { credentialId: 'cred', prfSalt: 'salt', iv: 'iv', wrappedPin: 'wrapped' }

    beforeEach(() => {
      vi.mocked(db.clearBiometricData).mockClear()
      vi.mocked(db.saveBiometricData).mockClear()
    })

    it('purges a legacy plaintext PIN on load', async () => {
      vi.mocked(db.getBiometricData).mockResolvedValueOnce({
        enrollment: null,
        hasLegacyPlaintextPin: true,
      })
      const store = useLockStore()
      await store.load()
      expect(db.clearBiometricData).toHaveBeenCalled()
      expect(store.biometricCredentialId).toBeNull()
    })

    it('stores only the PRF-wrapped enrollment, never the PIN', async () => {
      vi.mocked(registerPasskey).mockResolvedValueOnce({ status: 'ok', enrollment })
      const store = useLockStore()
      await store.load()
      expect(await store.registerBiometrics('1234')).toBe('ok')
      expect(db.saveBiometricData).toHaveBeenCalledWith(enrollment)
      expect(JSON.stringify(vi.mocked(db.saveBiometricData).mock.calls)).not.toContain('1234')
      expect(store.biometricCredentialId).toBe('cred')
    })

    it('does not enable unlock when the authenticator lacks PRF', async () => {
      vi.mocked(registerPasskey).mockResolvedValueOnce({ status: 'unsupported' })
      const store = useLockStore()
      await store.load()
      expect(await store.registerBiometrics('1234')).toBe('unsupported')
      expect(db.saveBiometricData).not.toHaveBeenCalled()
      expect(store.biometricCredentialId).toBeNull()
    })

    it('unlocks with the PIN recovered from the passkey', async () => {
      const store = useLockStore()
      await store.load()
      await store.setPin('1234')
      store.biometricEnrollment = enrollment
      vi.mocked(unlockPinWithPasskey).mockResolvedValueOnce('1234')
      expect(await store.unlockWithBiometrics()).toBe(true)
      expect(store.locked).toBe(false)
    })

    it('stays locked when the passkey ceremony fails', async () => {
      const store = useLockStore()
      await store.load()
      await store.setPin('1234')
      store.biometricEnrollment = enrollment
      vi.mocked(unlockPinWithPasskey).mockResolvedValueOnce(null)
      expect(await store.unlockWithBiometrics()).toBe(false)
      expect(store.locked).toBe(true)
    })

    it('drops the passkey when the PIN changes', async () => {
      const store = useLockStore()
      await store.load()
      store.biometricEnrollment = enrollment
      store.biometricCredentialId = 'cred'
      await store.setPin('5678')
      expect(db.clearBiometricData).toHaveBeenCalled()
      expect(store.biometricEnrollment).toBeNull()
    })
  })
  it('stores a salted verifier that is not the encryption key or a plain hash', async () => {
    const store = useLockStore()
    await store.load()
    await store.setPin('1234')
    const record = fake.cfg.pinRecord!
    expect(record.v).toBe(2)
    if (record.v !== 2) return
    expect(record.iterations).toBeGreaterThanOrEqual(600_000)
    expect(record.verifier).not.toBe(await legacyPinHash('1234'))

    // Same PIN, new salt: a different verifier
    await store.unlock('1234')
    await store.setPin('1234')
    const second = fake.cfg.pinRecord!
    expect(second.v === 2 && second.salt).not.toBe(record.salt)
    expect(second.v === 2 && second.verifier).not.toBe(record.verifier)

    // The key used for wrapping is not extractable
    await store.unlock('1234')
    expect(store.encryptionKey!.extractable).toBe(false)
  })

  it('keeps sync credentials when the PIN changes', async () => {
    const store = useLockStore()
    await store.load()
    await store.setPin('1234')
    await store.unlock('1234')
    fake.cfg.remoteAuth = await db.sealRemoteAuth('anna', 'secret', store.encryptionKey!)

    await store.setPin('5678')
    expect(await store.unlock('1234')).toBe(false)
    expect(await store.unlock('5678')).toBe(true)
    expect(await db.getRemoteAuth(store.encryptionKey!)).toEqual({
      username: 'anna',
      password: 'secret',
    })
  })

  it('keeps the Immich key when the PIN changes, and drops it with the PIN', async () => {
    const store = useLockStore()
    await store.setPin('1234')
    await store.unlock('1234')
    const auth = { url: 'https://immich.example', apiKey: 'secret' }
    fake.cfg.immichAuth = await db.sealImmichAuth(auth, store.encryptionKey!)

    await store.setPin('5678')
    await store.unlock('5678')
    expect(await db.getImmichAuth(store.encryptionKey!)).toEqual(auth)

    await store.clearPin()
    expect(fake.cfg.immichAuth).toBeUndefined()
  })

  it('upgrades a legacy SHA-256 PIN on unlock without losing secrets', async () => {
    const legacyKey = await deriveLegacyPinKey('2468')
    fake.cfg = {
      pinRecord: { v: 1, legacyHash: await legacyPinHash('2468') },
      remoteAuth: await encrypt(legacyKey, JSON.stringify({ username: 'u', password: 'p' })),
      // A device copy of a key from the old encryption format
      localWrappedMasterKey: 'old-format',
    }

    const store = useLockStore()
    await store.load()
    expect(store.locked).toBe(true)
    expect(await store.unlock('0000')).toBe(false)
    expect(fake.cfg.pinRecord!.v).toBe(1)

    expect(await store.unlock('2468')).toBe(true)
    expect(fake.cfg.pinRecord!.v).toBe(2)
    expect(await db.getRemoteAuth(store.encryptionKey!)).toEqual({ username: 'u', password: 'p' })
    // The old key no longer opens anything
    expect(await db.getRemoteAuth(legacyKey)).toBeNull()
    // Old-format key copies can't be used with encryption v2 and are dropped
    expect(fake.cfg.localWrappedMasterKey).toBeUndefined()

    // Locks and unlocks with the same PIN afterwards
    store.lock()
    expect(await store.unlock('2468')).toBe(true)
  })
})
