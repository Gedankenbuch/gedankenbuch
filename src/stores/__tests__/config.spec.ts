import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useConfigStore } from '../config'

vi.mock('../../services/db', () => ({
  default: {
    getRemoteUrl: vi.fn(async () => 'http://remote'),
    getRemoteAuth: vi.fn(async () => ({ username: 'user', password: 'pass' })),
    getImmichFirst: vi.fn(async () => false),
    getMapSettings: vi.fn(async () => ({ maps: true, placeNames: true })),
    getImmichSuggest: vi.fn(async () => false),
    saveImmichSuggest: vi.fn(async () => {}),
    getImmichAuth: vi.fn(async () => ({ url: 'https://immich.example', apiKey: 'key' })),
    saveRemoteUrl: vi.fn(async () => {}),
    saveRemoteAuth: vi.fn(async () => {}),
    getTypewriterMode: vi.fn(async () => false),
    getDailyPromptDismissedOn: vi.fn(async () => ''),
    saveTypewriterMode: vi.fn(async () => {}),
    getTimelineViewMode: vi.fn(async () => 'list'),
    saveTimelineViewMode: vi.fn(async () => {}),
    countUnsynced: vi.fn(async () => null),
    holdsOtherDiary: vi.fn(async () => false),
    startSync: vi.fn(),
    stopSync: vi.fn(),
    getSyncEnabled: vi.fn(async () => false),
    saveSyncEnabled: vi.fn(async () => {}),
    onSyncChange: vi.fn(),
    testRemote: vi.fn(async () => {}),
    getFont: vi.fn(async () => 'serif'),
    saveFont: vi.fn(async () => {}),
    getTextLayout: vi.fn(async () => ({ textSize: 'large', lineWidth: 'medium' })),
    saveTextLayout: vi.fn(async () => {}),
    getLanguage: vi.fn(async () => 'en'),
    saveLanguage: vi.fn(async () => {}),
    getHomeTimeZone: vi.fn(async (): Promise<string | null> => 'Asia/Tokyo'),
    saveHomeTimeZone: vi.fn(async () => {}),
    hasEntries: vi.fn(async () => true),
    getTimeFormat: vi.fn(async () => '24h'),
    saveTimeFormat: vi.fn(async () => {}),
    getLockAppearance: vi.fn(async () => ({ style: 'hills', season: 'winter' })),
    saveLockAppearance: vi.fn(async () => {}),
    getSavedPlaces: vi.fn(async () => [
      { id: 'h', label: 'Home', location: { latitude: 1, longitude: 2, address: 'Home St 1' } },
    ]),
    saveSavedPlaces: vi.fn(async () => {}),
  },
}))

import db from '../../services/db'
import { useLockStore } from '../lock'
import { useSafetyStore } from '../safety'

describe('config store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const lock = useLockStore()
    // @ts-expect-error dummy key
    lock.encryptionKey = {}
    lock.locked = false
    // Encrypted already, so nothing has to happen before sync
    lock.encryptionEnabled = true
    useSafetyStore().unencryptedCount = 0
    vi.clearAllMocks()
  })

  it('loads remote url from db', async () => {
    const store = useConfigStore()
    await store.load()
    expect(store.remoteUrl).toBe('http://remote')
    expect(store.remoteUsername).toBe('user')
    expect(store.remotePassword).toBe('pass')
    expect(store.immichAuth?.url).toBe('https://immich.example')
    expect(store.immichFirst).toBe(false)
    expect(store.immichSuggest).toBe(false)
    store.clearAuth()
    expect(store.immichAuth).toBeNull()
    expect(store.typewriterMode).toBe(false)
  })

  it('saves remote url to db', async () => {
    const store = useConfigStore()
    await store.saveRemoteUrl('http://new')
    expect(store.remoteUrl).toBe('http://new')
  })

  it('saves typewriter mode to db', async () => {
    const store = useConfigStore()
    await store.saveTypewriterMode(true)
    expect(store.typewriterMode).toBe(true)
  })

  it('loads and saves the time format', async () => {
    const store = useConfigStore()
    await store.load()
    expect(store.timeFormat).toBe('24h')
    await store.saveTimeFormat('12h')
    expect(store.timeFormat).toBe('12h')
    expect(db.saveTimeFormat).toHaveBeenCalledWith('12h')
  })

  it('loads and saves the look of the lock screen', async () => {
    const store = useConfigStore()
    await store.load()
    expect([store.lockStyle, store.lockSeason]).toEqual(['hills', 'winter'])
    await store.saveLockStyle('discs')
    expect(db.saveLockAppearance).toHaveBeenLastCalledWith('discs', 'winter')
    await store.saveLockSeason('auto')
    expect(db.saveLockAppearance).toHaveBeenLastCalledWith('discs', 'auto')
  })

  it('saves remote credentials to db', async () => {
    const store = useConfigStore()
    await store.saveRemoteCredentials('newUser', 'newPass')
    expect(store.remoteUsername).toBe('newUser')
    expect(store.remotePassword).toBe('newPass')
  })

  it('never contacts the server when sync settings are edited', async () => {
    const store = useConfigStore()
    store.syncEnabled = true
    await store.saveRemoteUrl('http://remote')
    await store.saveRemoteCredentials('user', 'p')
    await store.saveRemoteCredentials('user', 'pa')
    expect(db.startSync).not.toHaveBeenCalled()
    expect(db.testRemote).not.toHaveBeenCalled()
  })

  it('fills in a scanned setup without contacting the server', async () => {
    const store = useConfigStore()
    store.syncStatus = 'test failed'
    store.syncError = 'bad'
    const setup = { url: 'https://new/db', username: 'u', password: 'p', encrypted: true }
    await store.applySyncSetup(setup)
    expect(db.saveRemoteUrl).toHaveBeenCalledWith('https://new/db')
    expect(db.saveRemoteAuth).toHaveBeenCalledWith('u', 'p', expect.anything())
    expect(store.syncStatus).toBe('disabled')
    expect(store.syncError).toBe('')
    expect(store.syncEnabled).toBe(false)
    expect(db.startSync).not.toHaveBeenCalled()
    expect(db.testRemote).not.toHaveBeenCalled()
  })

  it('ignores a scanned setup while sync is on', async () => {
    const store = useConfigStore()
    store.syncEnabled = true
    await store.applySyncSetup({ url: 'https://x/y', username: 'u', password: 'p', encrypted: false })
    expect(db.saveRemoteUrl).not.toHaveBeenCalled()
  })

  it('enables and disables sync', async () => {
    const store = useConfigStore()
    store.remoteUrl = 'http://remote'
    store.remoteUsername = 'user'
    store.remotePassword = 'pass'
    await store.enableSync()
    expect(db.startSync).toHaveBeenCalled()
    await store.disableSync()
    expect(db.stopSync).toHaveBeenCalled()
  })

  it('disables sync on error', async () => {
    const store = useConfigStore()
    store.remoteUrl = 'http://remote'
    store.remoteUsername = 'user'
    store.remotePassword = 'pass'
    const startMock = db.startSync as unknown as ReturnType<typeof vi.fn>
    startMock.mockImplementationOnce((url, user, pw, cb) => {
      cb('error', 'oops')
    })
    await store.enableSync()
    expect(store.syncEnabled).toBe(false)
    expect(store.syncStatus).toBe('error')
    expect(store.syncError).toBe('oops')
    expect(db.stopSync).toHaveBeenCalled()
    const saveMock = db.saveSyncEnabled as unknown as ReturnType<typeof vi.fn>
    expect(saveMock).toHaveBeenLastCalledWith(false)
  })

  it('stays on while the server is out of reach, and clears the error after', async () => {
    const store = useConfigStore()
    store.remoteUrl = 'http://remote'
    store.remoteUsername = 'user'
    store.remotePassword = 'pass'
    const startMock = db.startSync as unknown as ReturnType<typeof vi.fn>
    startMock.mockImplementationOnce((url, user, pw, cb) => {
      cb('offline', 'Failed to fetch')
      expect(store.syncEnabled).toBe(true)
      expect(store.syncError).toBe('Failed to fetch')
      cb('connected')
    })
    await store.enableSync()
    expect(store.syncEnabled).toBe(true)
    expect(store.syncError).toBe('')
    expect(db.saveSyncEnabled).not.toHaveBeenCalledWith(false)
  })

  it('disables sync on auth failure', async () => {
    const store = useConfigStore()
    store.remoteUrl = 'http://remote'
    store.remoteUsername = 'user'
    store.remotePassword = 'pass'
    const startMock = db.startSync as unknown as ReturnType<typeof vi.fn>
    startMock.mockImplementationOnce((url, user, pw, cb) => {
      cb('auth failed', 'forbidden')
    })
    await store.enableSync()
    expect(store.syncEnabled).toBe(false)
    expect(store.syncStatus).toBe('auth failed')
    expect(store.syncError).toBe('forbidden')
    expect(db.stopSync).toHaveBeenCalled()
    const saveMock = db.saveSyncEnabled as unknown as ReturnType<typeof vi.fn>
    expect(saveMock).toHaveBeenLastCalledWith(false)
  })

  it('records error message on failed test', async () => {
    const store = useConfigStore()
    store.remoteUrl = 'http://remote'
    store.remoteUsername = 'user'
    store.remotePassword = 'pass'
    const mock = db.testRemote as unknown as ReturnType<typeof vi.fn>
    mock.mockRejectedValueOnce({ reason: 'bad' })
    await store.testSync()
    expect(store.syncStatus).toBe('test failed')
    expect(store.syncError).toBe('bad')
  })

  it('loads saved places from db', async () => {
    const store = useConfigStore()
    await store.load()
    expect(store.savedPlaces).toHaveLength(1)
    expect(store.savedPlaces[0]!.label).toBe('Home')
  })

  it('adds, renames and removes saved places', async () => {
    const store = useConfigStore()
    const save = db.saveSavedPlaces as unknown as ReturnType<typeof vi.fn>
    const place = await store.addSavedPlace('  Office ', {
      latitude: 3,
      longitude: 4,
      address: 'Work Rd 2',
    })
    expect(place.label).toBe('Office')
    expect(store.savedPlaces.map((p) => p.label)).toEqual(['Office'])
    expect(save).toHaveBeenLastCalledWith(store.savedPlaces)

    await store.updateSavedPlace(place.id, { label: 'Work' })
    expect(store.savedPlaces[0]!.label).toBe('Work')
    expect(store.savedPlaces[0]!.location.address).toBe('Work Rd 2')

    await store.removeSavedPlace(place.id)
    expect(store.savedPlaces).toEqual([])
    expect(save).toHaveBeenLastCalledWith([])
  })
})
