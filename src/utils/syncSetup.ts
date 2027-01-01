/**
 * The text inside the QR code that hands the sync settings to another device.
 *
 * It carries the CouchDB login in the clear: whoever photographs the code can
 * sign in to the sync server. It never holds the diary's passphrase or keys.
 * On purpose it is not a link, so a phone's camera app can't open it and leave
 * the password in the browser history.
 */
export interface SyncSetup {
  url: string
  username: string
  password: string
  /** Whether the diary in that database is end-to-end encrypted */
  encrypted: boolean
}

const PREFIX = 'gedankenbuch-sync-1:'

export function encodeSyncSetup(setup: SyncSetup): string {
  const { url, username, password, encrypted } = setup
  return PREFIX + JSON.stringify([url, username, password, encrypted ? 1 : 0])
}

/** Returns null for anything that is not one of our codes. */
export function decodeSyncSetup(text: string): SyncSetup | null {
  if (!text.startsWith(PREFIX)) return null
  try {
    const data: unknown = JSON.parse(text.slice(PREFIX.length))
    if (!Array.isArray(data)) return null
    const [url, username, password, encrypted] = data as unknown[]
    if (typeof url !== 'string' || !/^https?:$/.test(new URL(url).protocol)) return null
    if (typeof username !== 'string' || !username) return null
    if (typeof password !== 'string' || !password) return null
    return { url, username, password, encrypted: encrypted === 1 }
  } catch {
    return null
  }
}
