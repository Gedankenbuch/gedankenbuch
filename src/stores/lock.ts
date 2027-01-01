import { localDateKey } from '@/utils/localDate'
import { activeRecording } from '@/utils/activeRecording'
import { defineStore } from 'pinia'
import { usePagesStore } from './pages'
import { useEntriesStore } from './entries'
import { useConfigStore } from './config'
import { setDraftProtection, useDraftsStore } from './drafts'
import db, { type WrappedSecrets } from '@/services/db'
import { createPinRecord, verifyPin, type PinRecord } from '@/services/crypto'
import {
  ENCRYPTION_SETTINGS_ID,
  createPassphraseSlot,
  createRecoverySlot,
  generateKeyring,
  generateRecoveryKey,
  unlockKeyring,
  unwrapForDevice,
  wrapForDevice,
  type EncryptionSettings,
  type Keyring,
} from '@/services/e2e'
import router from '@/router'
import {
  registerPasskey,
  unlockPinWithPasskey,
  isPasskeySupported,
  type BiometricEnrollment,
} from '@/services/passkeys'

interface LockState {
  locked: boolean
  hasPin: boolean
  pinRecord: PinRecord | null
  lockTimeout: number
  encryptionKey: CryptoKey | null // PIN-derived key for remote auth & the device copy of the diary secret
  /** Diary keys while unlocked; null when locked or not yet unlocked on this device */
  keyring: Keyring | null
  /** Synced key slots; null when end-to-end encryption is off */
  encryptionSettings: EncryptionSettings | null
  encryptionEnabled: boolean
  /**
   * The synced settings say that encryption is off, but nobody turned it off
   * here. Whoever controls the server can do that, so until the user has
   * answered, encryption stays on and nothing is written.
   */
  encryptionOffElsewhere: boolean
  entriesUnlocked: boolean
  showOnThisDay: boolean
  initialized?: boolean
  biometricCredentialId: string | null
  biometricEnrollment: BiometricEnrollment | null
  /** Why the last passkey setup failed (step and browser error), for display. */
  biometricSetupError: string | null
  isBiometricSupported: boolean
}

export const useLockStore = defineStore('lock', {
  state: (): LockState => ({
    locked: false,
    hasPin: false,
    pinRecord: null,
    lockTimeout: 10,
    encryptionKey: null,
    keyring: null,
    encryptionSettings: null,
    encryptionEnabled: false,
    encryptionOffElsewhere: false,
    entriesUnlocked: false,
    showOnThisDay: false,
    initialized: false,
    biometricCredentialId: null,
    biometricEnrollment: null,
    biometricSetupError: null,
    isBiometricSupported: false,
  }),
  actions: {
    async load(): Promise<void> {
      const [{ pinRecord, lockTimeout, biometrics }, encryptionSettings, isSupported] =
        await Promise.all([
          (async () => {
            // Sequential: getPinRecord may write the config doc while migrating
            const record = await db.getPinRecord()
            const [timeout, biometrics] = await Promise.all([
              db.getLockTimeout(),
              db.getBiometricData(),
            ])
            return { pinRecord: record, lockTimeout: timeout, biometrics }
          })(),
          db.getGlobalEncryptionSettings(),
          isPasskeySupported(),
        ])

      this.pinRecord = pinRecord
      this.hasPin = !!pinRecord
      this.locked = !!pinRecord
      this.lockTimeout = lockTimeout
      if (biometrics.hasLegacyPlaintextPin) {
        // The old biometric unlock stored the PIN in plain text. Purge it; the
        // user can unlock with the PIN and re-enable passkey unlock in Settings.
        await db.clearBiometricData()
        this.biometricEnrollment = null
      } else {
        this.biometricEnrollment = biometrics.enrollment
      }
      this.biometricCredentialId = this.biometricEnrollment?.credentialId ?? null
      this.isBiometricSupported = isSupported
      await this.applySyncedEncryption(encryptionSettings)
      // With a PIN this waits for the unlock. Before the timeline shows, so it
      // opens at the entry with unsaved text.
      if (!this.hasPin) await this.reopenDrafts()
      this.initialized = true
    },
    /** Brings back text that was unsaved when a diary without a PIN was closed. */
    async reopenDrafts(): Promise<void> {
      const drafts = useDraftsStore()
      await drafts.restore(null)
      if (!drafts.landingEntryId) return
      await router.isReady()
      const { path, hash } = router.currentRoute.value
      if (path === '/' && !hash) await router.replace(drafts.takeLandingRoute())
    },
    /** Locks the diary afterwards, unless it is part of setting up something else. */
    async setPin(pin: string, { lock = true } = {}): Promise<void> {
      const { record, key } = await createPinRecord(pin)
      const wrapped: WrappedSecrets = { remoteAuth: null, immichAuth: null }
      // Re-wrap what the old PIN key protected, so changing the PIN keeps sync
      // and Immich credentials and the local master key copy.
      if (this.encryptionKey) {
        const auth = await db.getRemoteAuth(this.encryptionKey)
        if (auth) wrapped.remoteAuth = await db.sealRemoteAuth(auth.username, auth.password, key)
        const immich = await db.getImmichAuth(this.encryptionKey)
        if (immich) wrapped.immichAuth = await db.sealImmichAuth(immich, key)
      }
      if (this.keyring) {
        wrapped.localWrappedMasterKey = await wrapForDevice(this.keyring, key)
      } else {
        // Wrapped with a key that is about to be gone; unusable after this
        wrapped.localWrappedMasterKey = null
      }
      await db.savePinRecord(record, wrapped)
      this.pinRecord = record
      this.hasPin = true
      // The passkey wraps the old PIN, so it can no longer unlock.
      await this.removeBiometrics()
      this.encryptionKey = key // so locking can keep unsaved edits
      if (lock) this.lock()
      else await useDraftsStore().autosave() // they may have been stored as plain text
    },
    /**
     * Moves a v1 (unsalted SHA-256) PIN to v2. The caller has already checked
     * the PIN and passes the legacy key, which is used here only to re-wrap
     * the secrets it protected. Returns the new PIN key.
     */
    async upgradeLegacyPin(pin: string, legacyKey: CryptoKey): Promise<CryptoKey> {
      const { record, key } = await createPinRecord(pin)
      const wrapped: WrappedSecrets = {}
      const auth = await db.getRemoteAuth(legacyKey)
      wrapped.remoteAuth = auth
        ? await db.sealRemoteAuth(auth.username, auth.password, key)
        : null
      const immich = await db.getImmichAuth(legacyKey)
      wrapped.immichAuth = immich ? await db.sealImmichAuth(immich, key) : null
      // A v1 PIN predates encryption format v2, so any device copy of a
      // diary key is from the old format and can't be used.
      wrapped.localWrappedMasterKey = null
      await db.savePinRecord(record, wrapped)
      this.pinRecord = record
      return key
    },
    /** Checks a PIN without unlocking. */
    async checkPin(pin: string): Promise<boolean> {
      if (!this.pinRecord) return false
      return (await verifyPin(pin, this.pinRecord)) !== null
    },
    /** Checks the passkey without unlocking. */
    async checkBiometrics(): Promise<boolean> {
      if (!this.biometricEnrollment) return false
      const pin = await unlockPinWithPasskey(this.biometricEnrollment)
      return !!pin && (await this.checkPin(pin))
    },
    async clearPin(): Promise<void> {
      await db.clearPinRecord()
      await db.clearLocalEncryptedMasterKey()
      this.pinRecord = null
      this.hasPin = false
      this.encryptionKey = null
      this.locked = false
      const config = useConfigStore()
      await db.clearRemoteAuth()
      await db.clearImmichAuth()
      config.clearAuth()
      await this.removeBiometrics()
      await useDraftsStore().autosave() // the key that sealed them is gone
    },
    async setLockTimeout(minutes: number): Promise<void> {
      this.lockTimeout = minutes
      await db.saveLockTimeout(minutes)
    },
    setEntriesUnlocked(value: boolean): void {
      this.entriesUnlocked = value
    },
    lock(): void {
      if (this.hasPin && activeRecording.exists()) {
        // Saving needs the diary keys, so lock right after it
        void activeRecording.finish().then(() => this.lockNow())
      } else {
        this.lockNow()
      }
    },
    lockNow(): void {
      if (this.hasPin) {
        // Keep unsaved edits; this reads the open editors before they unmount.
        void useDraftsStore().stash(this.encryptionKey)
        try {
          const entriesStore = useEntriesStore()
          entriesStore.$reset()
        } catch {
          // entries store not initialized
        }
        const config = useConfigStore()
        config.clearAuth()
        this.encryptionKey = null
        this.keyring = null // Drop the diary keys from memory on lock
        this.locked = true
        this.entriesUnlocked = false
        router.push('/')
      }
    },
    async unlock(pin: string): Promise<boolean> {
      if (!this.pinRecord) {
        this.locked = false
        return true
      }
      const key = await verifyPin(pin, this.pinRecord)
      if (key) {
        this.encryptionKey =
          this.pinRecord.v === 1 ? await this.upgradeLegacyPin(pin, key) : key

        // Before entries render, so they can reopen their editors with drafts
        await useDraftsStore().restore(this.encryptionKey)

        // Open this device's copy of the diary keys, if it has one
        if (this.encryptionSettings) {
          const local = await db.getLocalEncryptedMasterKey()
          if (local) {
            this.keyring = await unwrapForDevice(
              local,
              this.encryptionKey,
              this.encryptionSettings.keyId,
            )
            if (!this.keyring) await db.clearLocalEncryptedMasterKey()
          }
        }

        this.locked = false
        const config = useConfigStore()
        await config.loadAuth()

        // Reload entries to decrypt them with the now-available master key
        // This fixes the issue where entries loaded during locked state appear empty
        const entriesStore = useEntriesStore()
        entriesStore.resetIndexState()
        await entriesStore.loadEntries()

        return true
      }
      return false
    },
    /**
     * Creates the diary keys and the synced key slots. Returns the recovery
     * key, which is shown to the user once and never stored. Existing
     * entries stay readable; encryptAllEntries in the entries store
     * encrypts them.
     */
    async enableEncryption(passphrase: string): Promise<string> {
      const keyring = await generateKeyring()
      const recoveryKey = generateRecoveryKey()
      const settings: EncryptionSettings = {
        v: 2,
        keyId: keyring.keyId,
        slots: [
          await createPassphraseSlot(keyring, passphrase),
          await createRecoverySlot(keyring, recoveryKey),
        ],
      }
      await this.adoptEncryption(settings, keyring)
      return recoveryKey
    },
    /**
     * Turns encryption on with keys that exist already, such as those of a
     * backup, so that a diary moved to a new device keeps them.
     */
    async adoptEncryption(settings: EncryptionSettings, keyring: Keyring): Promise<void> {
      if (this.encryptionEnabled) throw new Error('Encryption is already enabled')
      // A second key would lock the other devices out, or the entries here
      if ((await db.getGlobalEncryptionSettings()) || (await db.hasEncryptedEntries())) {
        throw new Error('This diary is already encrypted with other keys')
      }
      await db.saveGlobalEncryptionSettings(settings)
      this.keyring = keyring // first, or the diary looks locked for a moment
      await this.applySyncedEncryption(settings)
      await this.saveDeviceCopy()
      await useDraftsStore().autosave() // they may have been stored as plain text
    },
    /** Replaces the passphrase. The diary keys stay the same. */
    async changePassphrase(passphrase: string): Promise<void> {
      if (!this.keyring || !this.encryptionSettings) throw new Error('Encryption is locked')
      const slot = await createPassphraseSlot(this.keyring, passphrase)
      await this.saveSlots([
        ...this.encryptionSettings.slots.filter((s) => s.kind !== 'passphrase'),
        slot,
      ])
    },
    /** Replaces the recovery key and returns the new one. The old one stops working. */
    async regenerateRecoveryKey(): Promise<string> {
      if (!this.keyring || !this.encryptionSettings) throw new Error('Encryption is locked')
      const recoveryKey = generateRecoveryKey()
      const slot = await createRecoverySlot(this.keyring, recoveryKey)
      await this.saveSlots([
        ...this.encryptionSettings.slots.filter((s) => s.kind !== 'recovery'),
        slot,
      ])
      return recoveryKey
    },
    async saveSlots(slots: EncryptionSettings['slots']): Promise<void> {
      const settings: EncryptionSettings = { ...this.encryptionSettings!, slots }
      await db.saveGlobalEncryptionSettings(settings)
      await this.applySyncedEncryption(settings)
    },
    /** Turns encryption off. Call only after every entry has been decrypted. */
    async disableEncryption(): Promise<void> {
      await db.clearKnownEncryption() // first, or it looks turned off elsewhere
      await db.clearGlobalEncryptionSettings()
      await db.clearLocalEncryptedMasterKey()
      this.keyring = null
      this.encryptionSettings = null
      this.encryptionEnabled = false
      this.encryptionOffElsewhere = false
    },
    /**
     * Takes over the synced settings, except that they can't turn encryption
     * off: that takes `disableEncryption` on this device.
     */
    async applySyncedEncryption(synced: EncryptionSettings | null): Promise<void> {
      if (synced) await db.saveKnownEncryption(synced)
      const settings = synced ?? (await db.getKnownEncryption())
      this.encryptionSettings = settings
      this.encryptionEnabled = !!settings
      this.encryptionOffElsewhere = !synced && !!settings
    },
    /** Undoes that encryption was turned off elsewhere, for all devices. */
    async keepEncryption(): Promise<void> {
      if (!this.encryptionSettings) return
      await this.saveSlots(this.encryptionSettings.slots)
    },
    /**
     * Unlocks the diary on this device with the passphrase or the recovery
     * key. Returns false if neither matches.
     */
    async unlockEncryption(secret: string): Promise<boolean> {
      const settings = this.encryptionSettings ?? (await db.getGlobalEncryptionSettings())
      if (!settings) throw new Error('Encryption not enabled')
      const keyring = await unlockKeyring(settings, secret.trim())
      if (!keyring) return false
      this.encryptionSettings = settings
      this.encryptionEnabled = true
      this.keyring = keyring
      await this.saveDeviceCopy()
      const entriesStore = useEntriesStore()
      entriesStore.resetIndexState()
      await entriesStore.loadEntries()
      return true
    },
    /** Keeps a PIN-wrapped copy of the diary keys, so a PIN unlock is enough here. */
    async saveDeviceCopy(): Promise<void> {
      if (this.keyring && this.encryptionKey) {
        await db.saveLocalEncryptedMasterKey(await wrapForDevice(this.keyring, this.encryptionKey))
      }
    },
    /**
     * Re-reads the synced settings after another device changed them. If
     * encryption was turned off and on again with new keys, this device's keys
     * and copy are dropped. If it was only turned off, the user is asked.
     */
    async refreshEncryptionSettings(): Promise<void> {
      const settings = await db.getGlobalEncryptionSettings()
      if (settings && settings.keyId !== this.encryptionSettings?.keyId) {
        if (this.keyring || (await db.getLocalEncryptedMasterKey())) {
          await db.clearLocalEncryptedMasterKey()
        }
        this.keyring = null
      }
      await this.applySyncedEncryption(settings)
    },
    async tryTriggerOnThisDay() {
      const today = localDateKey(new Date())
      const lastUnlock = await db.getLastUnlockDate()
      
      if (lastUnlock === today) {
        this.setShowOnThisDay(false)
        return
      }

      await db.saveLastUnlockDate(today)

      const entriesStore = useEntriesStore()
      // ensureEntryIndexLoaded will be fast now as it only waits for the first batch
      await entriesStore.ensureEntryIndexLoaded()
      // getOnThisDayEntries will wait for the full index in background
      const onThisDayEntries = await entriesStore.getOnThisDayEntries()

      const pagesStore = usePagesStore()
      await pagesStore
        .ensureLoaded()
        .catch((e) => console.error('Failed to load pages for birthdays', e))
      const birthdays = pagesStore.birthdaysOn(new Date())

      this.setShowOnThisDay(onThisDayEntries.length > 0 || birthdays.length > 0)
    },
    setShowOnThisDay(value: boolean) {
      this.showOnThisDay = value
    },
    /**
     * Enables passkey unlock. The caller must have verified `pin`. Returns
     * 'unsupported' when the authenticator lacks the WebAuthn PRF extension:
     * without it there is no way to protect the PIN, so nothing is stored.
     */
    async registerBiometrics(pin: string): Promise<'ok' | 'unsupported' | 'failed'> {
      this.biometricSetupError = null
      if (!this.isBiometricSupported) return 'unsupported'
      const result = await registerPasskey(pin)
      if (result.status === 'failed') {
        this.biometricSetupError = `${result.step}: ${result.error}`
        return 'failed'
      }
      if (result.status !== 'ok') return result.status
      await db.saveBiometricData(result.enrollment)
      this.biometricEnrollment = result.enrollment
      this.biometricCredentialId = result.enrollment.credentialId
      return 'ok'
    },
    async removeBiometrics(): Promise<void> {
      await db.clearBiometricData()
      this.biometricEnrollment = null
      this.biometricCredentialId = null
    },
    async unlockWithBiometrics(signal?: AbortSignal): Promise<boolean> {
      if (!this.biometricEnrollment) return false
      const pin = await unlockPinWithPasskey(this.biometricEnrollment, signal)
      if (!pin) return false
      return await this.unlock(pin)
    },
  },
})

setDraftProtection(() => {
  const lock = useLockStore()
  if (!lock.initialized || lock.locked) return 'locked'
  if (lock.encryptionKey) return lock.encryptionKey
  return lock.hasPin || lock.encryptionEnabled ? 'none' : 'plain'
})

// Another device may turn encryption on or off, or change its key slots.
db.onSyncChange((change) => {
  const docs = change.change?.docs || []
  if (docs.some((d) => d._id === ENCRYPTION_SETTINGS_ID)) {
    useLockStore()
      .refreshEncryptionSettings()
      .catch((e) => console.error('Failed to refresh encryption settings', e))
  }
  if (docs.some((d) => d._id === db.homeTimeZoneId)) {
    useConfigStore()
      .loadHomeTimeZone()
      .catch((e) => console.error('Failed to load the home time zone', e))
  }
})
