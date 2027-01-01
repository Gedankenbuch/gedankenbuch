import { ref, shallowRef } from 'vue'

/** Only Chromium has it, and it isn't in TypeScript's DOM types */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const isStandalone = () =>
  !!globalThis.matchMedia?.('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true

/** Whether the diary runs as an installed app, or was just installed */
export const installed = ref(isStandalone())

/** The browser's offer to install the app. It comes soon after the page has loaded. */
const offer = shallowRef<InstallPromptEvent | null>(null)

globalThis.addEventListener?.('beforeinstallprompt', (event) => {
  offer.value = event as InstallPromptEvent
})
globalThis.addEventListener?.('appinstalled', () => {
  offer.value = null
  installed.value = true
})

/** 'button': the browser lets the app ask. 'share': by hand in the share menu of iPhone and iPad. */
export function installWay(): 'button' | 'share' | null {
  if (installed.value) return null
  if (offer.value) return 'button'
  // Macs have `standalone` too, but no touch screen
  return 'standalone' in navigator && navigator.maxTouchPoints > 1 ? 'share' : null
}

/** Call it from a click. Returns whether the user agreed. */
export async function install(): Promise<boolean> {
  const event = offer.value
  if (!event) return false
  offer.value = null // each offer works once
  await event.prompt()
  return (await event.userChoice).outcome === 'accepted'
}
