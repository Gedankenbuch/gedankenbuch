import { computed, ref } from 'vue'
import { parseRelease, type Release } from '@/utils/release'
import { isNewerVersion } from '@/utils/versions'

/**
 * scripts/self-host.mjs marks the copy that people host themselves. The build
 * writes the public pages without a document, for the official app.
 */
export const selfHosted =
  typeof document !== 'undefined' && !!document.querySelector('meta[name="self-hosted"]')

/** The newest version there is. Null if this server doesn't look for it, or hasn't found out yet. */
export const newestRelease = ref<Release | null>(null)
export const newestVersion = computed(() => newestRelease.value?.version ?? null)

/** A version newer than the one this server has. The person who runs it has to install it. */
export const newerRelease = computed(() =>
  newestVersion.value && isNewerVersion(newestVersion.value, __APP_VERSION__)
    ? newestVersion.value
    : null,
)

/**
 * Reads what the server found out. The browser only asks the diary's own
 * address; self-host/compose.yaml looks up the newest version once a day.
 */
export async function readNewestVersion(): Promise<void> {
  if (!selfHosted) return
  try {
    const response = await fetch('/self-host/newest.json', { cache: 'no-store' })
    if (response.status === 404) newestRelease.value = null
    if (!response.ok) return
    const release = parseRelease(await response.json())
    if (release) newestRelease.value = release
  } catch {
    // Offline, or not an answer we understand: keep what we know
  }
}
