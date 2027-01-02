import type { LineWidth, TextSize } from '@/types/textLayout'
import { defineStore } from 'pinia'
import db from '@/services/db'
import { MISSING_ENCRYPTION, OTHER_ENCRYPTION } from '@/services/e2e'
import i18n from '@/i18n'
import { useDialogStore } from './dialog'
import { useEntriesStore } from './entries'
import { useLockStore } from './lock'
import { useSafetyStore } from './safety'
import type { ImmichAuth } from '@/services/immich'
import { forgetThumbnails } from '@/services/immichThumbnails'
import type { EntryLocation, SavedPlace } from '@/types'
import type { SyncSetup } from '@/utils/syncSetup'
import { deviceTimeZone, homeTimeZone, isTimeZone } from '@/utils/entryTime'
import type { TimeFormat } from '@/utils/timeFormat'
import type { LockSeasonChoice, LockStyleChoice } from '@/lockscreen/types'

function newPlaceId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `place-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function syncErrorText(e: unknown): string {
  const { reason, message } = (e ?? {}) as { reason?: string; message?: string }
  if (reason === OTHER_ENCRYPTION) return i18n.global.t('settings.sync.otherEncryption')
  if (reason === MISSING_ENCRYPTION) return i18n.global.t('settings.sync.missingEncryption')
  return reason || message || ''
}

interface ConfigState {
  remoteUrl: string
  remoteUsername: string
  remotePassword: string
  syncStatus: string
  syncError: string
  syncEnabled: boolean
  /** What has to happen before sync can be turned on; see enableSync */
  syncNeeds: 'encryption' | 'passphrase' | 'encrypting' | null
  syncEncrypting: { done: number; total: number } | null
  /** The server whose diary was found to belong with this one, while sync is being turned on */
  checkedServer: string
  typewriterMode: boolean
  /** The day (YYYY-MM-DD) the writing prompt was dismissed on; it returns the next day */
  dailyPromptDismissedOn: string
  timelineViewMode: 'list' | 'cards'
  font: string
  textSize: TextSize
  lineWidth: LineWidth
  language: string
  timeFormat: TimeFormat
  /** The animated background of the lock screen */
  lockStyle: LockStyleChoice
  lockSeason: LockSeasonChoice
  savedPlaces: SavedPlace[]
  /** Set while unlocked, if this device is connected to an Immich server */
  immichAuth: ImmichAuth | null
  /** While connected: whether an entry's photo icon opens Immich instead of the file picker */
  immichFirst: boolean
  /** Whether maps load from OpenStreetMap */
  maps: boolean
  /** Whether it is asked for place names */
  placeNames: boolean
  /** While connected: whether the timeline shows photos of recent days without an entry */
  immichSuggest: boolean
}

export const useConfigStore = defineStore('config', {
  state: (): ConfigState => ({
    remoteUrl: '',
    remoteUsername: '',
    remotePassword: '',
    syncStatus: 'disabled',
    syncError: '',
    syncEnabled: false,
    syncNeeds: null,
    syncEncrypting: null,
    checkedServer: '',
    typewriterMode: false,
    dailyPromptDismissedOn: '',
    timelineViewMode: 'list',
    font: 'serif',
    textSize: 'medium',
    lineWidth: 'medium',
    language: 'en',
    timeFormat: 'auto',
    lockStyle: 'discs',
    lockSeason: 'auto',
    savedPlaces: [],
    immichAuth: null,
    immichFirst: true,
    maps: true,
    placeNames: true,
    immichSuggest: true,
  }),
  actions: {
    async load(): Promise<void> {
      const lock = useLockStore()
      this.syncEnabled = await db.getSyncEnabled()
      let url = await db.getRemoteUrl()
      if (!url && import.meta.env.VITE_REMOTE_DB_URL) {
        url = import.meta.env.VITE_REMOTE_DB_URL
      }
      if (url) {
        this.remoteUrl = url
      }
      this.typewriterMode = await db.getTypewriterMode()
      this.dailyPromptDismissedOn = await db.getDailyPromptDismissedOn()
      this.timelineViewMode = await db.getTimelineViewMode()
      this.font = await db.getFont()
      Object.assign(this, await db.getTextLayout())
      this.language = await db.getLanguage()
      this.timeFormat = await db.getTimeFormat()
      const lockAppearance = await db.getLockAppearance()
      this.lockStyle = lockAppearance.style
      this.lockSeason = lockAppearance.season
      await this.loadHomeTimeZone()
      this.savedPlaces = await db.getSavedPlaces()
      this.immichFirst = await db.getImmichFirst()
      Object.assign(this, await db.getMapSettings())
      this.immichSuggest = await db.getImmichSuggest()
      if (!lock.locked && lock.encryptionKey) {
        await this.loadAuth()
      } else {
        this.syncStatus = 'disabled'
      }
    },
    async saveRemoteUrl(url: string): Promise<void> {
      this.remoteUrl = url
      // Only saves; contacting the server is left to Test, Enable and a
      // sync that is already on (the fields are read-only while it is).
      await db.saveRemoteUrl(url)
    },
    async saveRemoteCredentials(
      username: string,
      password: string,
    ): Promise<void> {
      const lock = useLockStore()
      if (!lock.encryptionKey) return
      this.remoteUsername = username
      this.remotePassword = password
      await db.saveRemoteAuth(username, password, lock.encryptionKey)
    },
    /** Fills in the settings scanned from another device. Doesn't contact the server. */
    async applySyncSetup(setup: SyncSetup): Promise<void> {
      if (this.syncEnabled || !useLockStore().encryptionKey) return
      await this.saveRemoteUrl(setup.url)
      await this.saveRemoteCredentials(setup.username, setup.password)
      // Whatever the last test said was about the old settings
      this.syncStatus = 'disabled'
      this.syncError = ''
    },
    async saveTypewriterMode(enabled: boolean): Promise<void> {
      this.typewriterMode = enabled
      await db.saveTypewriterMode(enabled)
    },
    async dismissDailyPrompt(day: string): Promise<void> {
      this.dailyPromptDismissedOn = day
      await db.saveDailyPromptDismissedOn(day)
    },
    async saveTimelineViewMode(mode: 'list' | 'cards'): Promise<void> {
      this.timelineViewMode = mode
      await db.saveTimelineViewMode(mode)
    },
    async saveTextLayout(layout: { textSize?: TextSize; lineWidth?: LineWidth }): Promise<void> {
      Object.assign(this, layout)
      await db.saveTextLayout(layout)
    },
    async saveFont(font: string): Promise<void> {
      this.font = font
      await db.saveFont(font)
    },
    async saveLanguage(language: string): Promise<void> {
      await db.saveLanguage(language)
      this.language = language
    },
    async saveTimeFormat(format: TimeFormat): Promise<void> {
      this.timeFormat = format
      await db.saveTimeFormat(format)
    },
    async loadHomeTimeZone(): Promise<void> {
      let timeZone = await db.getHomeTimeZone()
      // A diary that already has entries is at home where it is used. An empty
      // one may be about to sync, which brings its home along.
      if (!timeZone && (await db.hasEntries())) {
        timeZone = deviceTimeZone()
        // Another tab, or the other caller at the start, may have just saved it
        await db.saveHomeTimeZone(timeZone).catch(async (e) => {
          timeZone = await db.getHomeTimeZone()
          if (!timeZone) throw e
        })
      }
      if (timeZone && isTimeZone(timeZone)) homeTimeZone.value = timeZone
    },
    async saveHomeTimeZone(timeZone: string): Promise<void> {
      await db.saveHomeTimeZone(timeZone)
      homeTimeZone.value = timeZone
    },
    async saveLockStyle(style: LockStyleChoice): Promise<void> {
      this.lockStyle = style
      await db.saveLockAppearance(style, this.lockSeason)
    },
    async saveLockSeason(season: LockSeasonChoice): Promise<void> {
      this.lockSeason = season
      await db.saveLockAppearance(this.lockStyle, season)
    },
    async addSavedPlace(label: string, location: EntryLocation): Promise<SavedPlace> {
      const place: SavedPlace = {
        id: newPlaceId(),
        label: label.trim(),
        location: { ...location },
      }
      this.savedPlaces = [...this.savedPlaces, place]
      await db.saveSavedPlaces(this.savedPlaces)
      return place
    },
    async updateSavedPlace(
      id: string,
      changes: Partial<Pick<SavedPlace, 'label' | 'location'>>,
    ): Promise<void> {
      this.savedPlaces = this.savedPlaces.map((p) =>
        p.id === id
          ? {
              ...p,
              ...(changes.label !== undefined ? { label: changes.label.trim() } : {}),
              ...(changes.location ? { location: { ...changes.location } } : {}),
            }
          : p,
      )
      await db.saveSavedPlaces(this.savedPlaces)
    },
    async removeSavedPlace(id: string): Promise<void> {
      this.savedPlaces = this.savedPlaces.filter((p) => p.id !== id)
      await db.saveSavedPlaces(this.savedPlaces)
    },
    async toggleTimelineViewMode(): Promise<void> {
      const newMode = this.timelineViewMode === 'list' ? 'cards' : 'list'
      await this.saveTimelineViewMode(newMode)
    },
    startSync(): void {
      const lock = useLockStore()
      if (
        !this.remoteUrl ||
        !this.remoteUsername ||
        !this.remotePassword ||
        lock.locked
      ) {
        this.syncStatus = 'disabled'
        return
      }
      this.syncStatus = 'connecting'
      this.syncError = ''
      db.startSync(
        this.remoteUrl,
        this.remoteUsername,
        this.remotePassword,
        (status, error) => {
          this.syncStatus = status
          this.syncError = syncErrorText({ reason: error })
          // 'offline' keeps sync on: it goes on by itself
          if (status === 'error' || status === 'auth failed') {
            this.syncEnabled = false
            db.saveSyncEnabled(false)
            db.stopSync()
          }
        },
      )
    },
    stopSync(): void {
      db.stopSync()
      this.syncStatus = 'disabled'
    },
    /**
     * Nothing leaves the device readable: turns sync on once the diary is
     * encrypted. Until then `syncNeeds` says what is missing, which the sync
     * settings ask for; call this again afterwards.
     */
    async enableSync(): Promise<void> {
      if (this.syncNeeds === 'encrypting' || !(await this.checkDiary())) return
      if (!(await this.protectBeforeSync())) return
      this.checkedServer = ''
      this.syncEnabled = true
      await db.saveSyncEnabled(true)
      this.startSync()
    },
    /**
     * Changes the server or login while sync is on. The sync that is on goes on
     * if the new server refuses, or has another diary that shouldn't be merged.
     * Returns false then, or throws an error with the text to show.
     */
    async changeSync({ url, username, password }: Omit<SyncSetup, 'encrypted'>): Promise<boolean> {
      try {
        if (!(await this.confirmDiary(url, username, password))) return false
      } catch (e: unknown) {
        throw new Error(syncErrorText(e) || String(e))
      }
      await this.disableSync()
      await this.saveRemoteUrl(url)
      await this.saveRemoteCredentials(username, password)
      await this.enableSync()
      return true
    },
    /** Sync merges what is on both sides, so two different diaries become one. */
    async confirmDiary(url: string, username: string, password: string): Promise<boolean> {
      const { t } = i18n.global
      const merge =
        !(await db.holdsOtherDiary(url, username, password)) ||
        (await useDialogStore().open({
          type: 'confirm',
          destructive: true,
          title: t('settings.sync.otherDiary.title'),
          message: t('settings.sync.otherDiary.message'),
          confirmText: t('settings.sync.otherDiary.merge'),
          cancelText: t('common.cancel'),
        }))
      if (merge) this.checkedServer = url
      return merge
    },
    async checkDiary(): Promise<boolean> {
      const { remoteUrl, remoteUsername, remotePassword } = this
      if (!remoteUrl || !remoteUsername || !remotePassword || useLockStore().locked) return true
      if (this.checkedServer === remoteUrl) return true
      // Synced with it before
      if ((await db.countUnsynced(remoteUrl)) !== null) return true
      this.syncStatus = 'connecting'
      this.syncError = ''
      try {
        const confirmed = await this.confirmDiary(remoteUrl, remoteUsername, remotePassword)
        this.syncStatus = 'disabled'
        return confirmed
      } catch (e: unknown) {
        console.error('Failed to check the diary on the server', e)
        this.syncStatus = (e as { status?: number })?.status === 401 ? 'auth failed' : 'error'
        this.syncError = syncErrorText(e)
        return false
      }
    },
    async protectBeforeSync(): Promise<boolean> {
      const lock = useLockStore()
      const { remoteUrl, remoteUsername, remotePassword } = this
      this.syncNeeds = null
      // Then sync can't start either
      if (!remoteUrl || !remoteUsername || !remotePassword || lock.locked) return true
      try {
        if (!lock.encryptionEnabled) {
          this.syncStatus = 'connecting'
          this.syncError = ''
          await db.fetchRemoteEncryption(remoteUrl, remoteUsername, remotePassword)
          await lock.refreshEncryptionSettings()
          this.syncStatus = 'disabled'
          if (!lock.encryptionEnabled) {
            this.syncNeeds = 'encryption'
            return false
          }
        }
        const entries = useEntriesStore()
        // The safety check has usually counted them already
        if (useSafetyStore().unencryptedCount === 0) return true
        if (!(await entries.countUnencryptedEntries())) return true
        if (!lock.keyring) {
          this.syncNeeds = 'passphrase'
          return false
        }
        this.syncNeeds = 'encrypting'
        const { failed } = await entries.encryptAllEntries((done, total) => {
          this.syncEncrypting = { done, total }
        })
        if (failed.length) {
          this.syncStatus = 'error'
          this.syncError = i18n.global.t('e2e.someFailed', { n: failed.length })
        }
        return !failed.length
      } catch (e: unknown) {
        console.error('Failed to prepare sync', e)
        this.syncStatus = 'error'
        this.syncError = syncErrorText(e)
        return false
      } finally {
        if (this.syncNeeds === 'encrypting') this.syncNeeds = null
        this.syncEncrypting = null
      }
    },
    async disableSync(): Promise<void> {
      this.syncEnabled = false
      await db.saveSyncEnabled(false)
      this.stopSync()
    },
    async testSync(): Promise<void> {
      const lock = useLockStore()
      if (
        !this.remoteUrl ||
        !this.remoteUsername ||
        !this.remotePassword ||
        lock.locked
      ) {
        this.syncStatus = 'disabled'
        return
      }
      this.syncStatus = 'testing'
      this.syncError = ''
      try {
        await db.testRemote(
          this.remoteUrl,
          this.remoteUsername,
          this.remotePassword,
        )
        this.syncStatus = 'test ok'
      } catch (e: unknown) {
        this.syncStatus = 'test failed'
        this.syncError = syncErrorText(e) || String(e)
      }
    },
    async saveImmichAuth(auth: ImmichAuth): Promise<void> {
      const lock = useLockStore()
      if (!lock.encryptionKey) return
      await db.saveImmichAuth(auth, lock.encryptionKey)
      this.immichAuth = auth
      forgetThumbnails()
    },
    async saveMaps(maps: boolean): Promise<void> {
      this.maps = maps
      await db.saveMapSettings({ maps })
    },
    async savePlaceNames(placeNames: boolean): Promise<void> {
      this.placeNames = placeNames
      await db.saveMapSettings({ placeNames })
    },
    async saveImmichFirst(first: boolean): Promise<void> {
      this.immichFirst = first
      await db.saveImmichFirst(first)
    },
    async saveImmichSuggest(suggest: boolean): Promise<void> {
      this.immichSuggest = suggest
      await db.saveImmichSuggest(suggest)
    },
    async removeImmichAuth(): Promise<void> {
      await db.clearImmichAuth()
      this.immichAuth = null
      forgetThumbnails()
    },
    clearAuth(): void {
      this.immichAuth = null
      forgetThumbnails()
      this.syncNeeds = null
      this.remoteUsername = ''
      this.remotePassword = ''
      this.stopSync()
      this.syncError = ''
    },
    async loadAuth(): Promise<void> {
      const lock = useLockStore()
      if (!lock.encryptionKey) return
      this.immichAuth = await db.getImmichAuth(lock.encryptionKey)
      let auth = await db.getRemoteAuth(lock.encryptionKey)
      if (!auth && import.meta.env.VITE_REMOTE_DB_USERNAME && import.meta.env.VITE_REMOTE_DB_PASSWORD) {
        auth = {
          username: import.meta.env.VITE_REMOTE_DB_USERNAME,
          password: import.meta.env.VITE_REMOTE_DB_PASSWORD,
        }
      }
      if (auth) {
        this.remoteUsername = auth.username
        this.remotePassword = auth.password
        if (this.syncEnabled) {
          this.startSync()
        }
      }
    },
  },
})
