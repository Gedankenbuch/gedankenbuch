/** What the diary may use on this device, and how to ask the browser for it. */

import { useSafetyStore } from '@/stores/safety'

export const PERMISSIONS = [
  'storage',
  'notifications',
  'microphone',
  'camera',
  'location',
  'localNetwork',
] as const
export type Permission = (typeof PERMISSIONS)[number]

/**
 * 'unknown': the browser has the feature but doesn't tell whether it is allowed.
 * 'notYet': for storage, which most browsers decide themselves and may allow later
 */
export type PermissionAnswer =
  | 'granted'
  | 'denied'
  | 'prompt'
  | 'notYet'
  | 'unknown'
  | 'unsupported'

/** The browser's names. Not all of them are in TypeScript's DOM types. */
const NAMES: Record<Exclude<Permission, 'notifications' | 'storage'>, string> = {
  microphone: 'microphone',
  camera: 'camera',
  location: 'geolocation',
  // Never the older 'local-network-access': asking for it crashes some versions of Chrome
  localNetwork: 'local-network',
}

export async function getPermission(permission: Permission): Promise<PermissionAnswer> {
  if (permission === 'storage') {
    if (!navigator.storage?.persisted) return 'unsupported'
    return (await navigator.storage.persisted()) ? 'granted' : 'notYet'
  }
  if (permission === 'notifications') {
    if (!('Notification' in globalThis)) return 'unsupported'
    return Notification.permission === 'default' ? 'prompt' : Notification.permission
  }
  if (permission === 'location' && !navigator.geolocation) return 'unsupported'
  if (
    (permission === 'microphone' || permission === 'camera') &&
    !navigator.mediaDevices?.getUserMedia
  ) {
    return 'unsupported'
  }
  try {
    const status = await navigator.permissions.query({ name: NAMES[permission] as PermissionName })
    return status.state
  } catch {
    // Browsers without this permission don't restrict the local network
    return permission === 'localNetwork' ? 'unsupported' : 'unknown'
  }
}

/** The browser asks for the local network by itself, when sync or Immich connects. */
export const canAskFor = (permission: Permission) => permission !== 'localNetwork'

/**
 * Lets the browser ask. Call it from a click. Throws if there was no answer to
 * the question, for example because no microphone is connected.
 */
export async function askForPermission(permission: Permission): Promise<PermissionAnswer> {
  let allowed = true
  if (permission === 'storage') {
    await useSafetyStore().requestPersistence()
  } else if (permission === 'notifications') {
    await Notification.requestPermission()
  } else if (permission === 'location') {
    allowed = await askForLocation()
  } else if (permission === 'microphone' || permission === 'camera') {
    allowed = await askForMedia(permission === 'camera' ? { video: true } : { audio: true })
  }
  const answer = await getPermission(permission)
  return answer === 'unknown' ? (allowed ? 'granted' : 'denied') : answer
}

function askForLocation(): Promise<boolean> {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      () => resolve(true),
      // Allowed, but the position can't be determined right now
      (error) => resolve(error.code !== 1),
      { timeout: 10000, maximumAge: Infinity },
    )
  })
}

async function askForMedia(constraints: MediaStreamConstraints): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints)
    stream.getTracks().forEach((track) => track.stop())
    return true
  } catch (error) {
    if ((error as Error)?.name === 'NotAllowedError') return false
    throw error
  }
}

/** Android only shows notifications that come from the service worker. */
export async function showTestNotification(title: string, body: string): Promise<void> {
  const options = { body, tag: 'test', icon: '/web-app-manifest-192x192.png' }
  const registration = await navigator.serviceWorker?.getRegistration()
  if (registration) await registration.showNotification(title, options)
  else new Notification(title, options)
}
