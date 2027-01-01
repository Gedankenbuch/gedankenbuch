export const DEVICE_NAMESPACE = 'devices/'

/** What tells one device from another in the list. */
export type DeviceInfo = {
  /** Given by the user; without one the model or browser is shown */
  name?: string
  browser: string
  os: string
  /** Only some browsers tell, mostly on Android */
  model?: string
}

/**
 * One synced document per device that syncs the diary. Each device writes its
 * own, so the list shows up everywhere without asking the server for it.
 */
export type StoredDevice = {
  _id: string
  _rev?: string
  addedAt: number
  /** Updated about once an hour while the device syncs */
  lastSyncAt: number
  /**
   * Encrypted when the diary is. Missing while the device syncs an encrypted
   * diary but hasn't been given the passphrase.
   */
  info?: DeviceInfo | string
}
