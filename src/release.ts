import { computed, ref } from 'vue'
import { newerRelease, newestRelease } from '@/selfHost'
import { readRelease, type Release } from '@/utils/release'
import { isNewerVersion, versionNumber } from '@/utils/versions'

/** The version of this app as people see it, without the commit */
export const appVersion = versionNumber(__APP_VERSION__)

/** The browser has downloaded a newer version. It starts with the next "Update now". */
export const updateAvailable = ref(false)

/** What the server says about the version it has. Null while unknown. */
const servedRelease = ref<Release | null>(null)

export async function readServedRelease(): Promise<void> {
  const release = await readRelease('/version.json')
  if (release) servedRelease.value = release
}

export interface NewVersion {
  /** False if the server has to get it first, on a self-hosted copy */
  ready: boolean
  /** Null if the server didn't say, for example while offline */
  number: string | null
  release: Release | null
}

export const newVersion = computed<NewVersion | null>(() => {
  if (updateAvailable.value) {
    const served = servedRelease.value
    const release = served && isNewerVersion(served.version, __APP_VERSION__) ? served : null
    return { ready: true, number: release && versionNumber(release.version), release }
  }
  if (newerRelease.value) {
    return {
      ready: false,
      number: versionNumber(newerRelease.value),
      release: newestRelease.value,
    }
  }
  return null
})

/** Which release notes are open: those of this version, or of the new one */
export const releaseNotes = ref<'current' | 'new' | null>(null)

export function openReleaseNotes(of: 'current' | 'new') {
  releaseNotes.value = of
  // The first try may have failed, for example offline
  if (of === 'new' && newVersion.value?.ready && !newVersion.value.release) void readServedRelease()
}
