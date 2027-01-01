import { ref } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import { readServedRelease, updateAvailable } from '@/release'
import { readNewestVersion } from '@/selfHost'
import { activateUpdate, findUpdate } from '@/utils/serviceWorkerUpdate'

const swRegistration = ref<ServiceWorkerRegistration | undefined>(undefined)

registerSW({
  immediate: true,
  onNeedRefresh() {
    updateAvailable.value = true
    void readServedRelease()
  },
  onRegisteredSW(swUrl, r) {
    swRegistration.value = r
    if (r) {
      setInterval(
        async () => {
          if (r.installing || !navigator) return
          if ('connection' in navigator && !navigator.onLine) return

          const resp = await fetch(swUrl, {
            cache: 'no-store',
            headers: {
              cache: 'no-store',
              'cache-control': 'no-cache',
            },
          })

          if (resp?.status === 200) {
            await r.update()
          }
        },
        60 * 60 * 1000 /* 1 hour */,
      )
    }
  },
})

// A self-hosted server can know of a version that it doesn't have yet
void readNewestVersion()
setInterval(readNewestVersion, 60 * 60 * 1000 /* 1 hour */)

export async function checkForUpdates() {
  await readNewestVersion()
  if (swRegistration.value && (await findUpdate(swRegistration.value))) {
    updateAvailable.value = true
    await readServedRelease()
  }
}

export function applyUpdate() {
  return activateUpdate(swRegistration.value, () => window.location.reload())
}
