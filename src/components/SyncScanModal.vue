<template>
  <BaseModal :title="$t('settings.sync.qr.scanTitle')" max-width="max-w-sm" @close="emit('close')">
    <div class="p-5 space-y-4">
      <p class="text-sm text-gray-700 dark:text-gray-300">{{ $t('settings.sync.qr.scanSteps') }}</p>
      <p v-if="error" class="text-sm text-red-600 dark:text-red-400" role="alert">{{ error }}</p>
      <template v-else>
        <video
          ref="video"
          class="w-full aspect-square object-cover rounded-lg bg-black"
          data-test="sync-scan-video"
          autoplay
          muted
          playsinline
        ></video>
        <p v-if="foreignCode" class="text-sm text-amber-700 dark:text-amber-500" role="status">
          {{ $t('settings.sync.qr.foreignCode') }}
        </p>
      </template>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from './BaseModal.vue'
import { decodeSyncSetup, type SyncSetup } from '@/utils/syncSetup'

/** Side of the picture that is searched, in pixels. More detail costs scanning speed. */
const SCAN_SIZE = 800
const SCAN_INTERVAL_MS = 150

const emit = defineEmits<{ close: []; scanned: [setup: SyncSetup] }>()
const { t } = useI18n()

const video = ref<HTMLVideoElement | null>(null)
const error = ref('')
const foreignCode = ref(false)

let stream: MediaStream | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let closed = false

function stop() {
  closed = true
  clearTimeout(timer)
  stream?.getTracks().forEach((track) => track.stop())
  stream = null
}

onBeforeUnmount(stop)

onMounted(async () => {
  if (!navigator.mediaDevices?.getUserMedia) {
    error.value = t('settings.sync.qr.noCamera')
    return
  }
  try {
    const [camera, { decodeQR }] = await Promise.all([
      navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } },
      }),
      import('qr/decode.js'),
    ])
    stream = camera
    if (closed || !video.value) return stop() // closed while the browser asked for permission
    video.value.srcObject = camera
    await video.value.play()
    scan(video.value, decodeQR)
  } catch (e) {
    if (closed) return
    console.error('Failed to open the camera', e)
    stop()
    error.value = t(
      (e as Error)?.name === 'NotAllowedError'
        ? 'settings.sync.qr.cameraDenied'
        : 'settings.sync.qr.noCamera',
    )
  }
})

function scan(source: HTMLVideoElement, decodeQR: (image: ImageData) => string) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return

  const look = () => {
    if (closed) return
    const text = readFrame()
    if (text) {
      const setup = decodeSyncSetup(text)
      if (setup) {
        stop()
        emit('scanned', setup)
        return
      }
      foreignCode.value = true
    }
    timer = setTimeout(look, SCAN_INTERVAL_MS)
  }

  const readFrame = (): string | null => {
    const { videoWidth, videoHeight } = source
    if (!videoWidth || !videoHeight) return null
    // Only the centre square, which is what the preview shows. Shrinking the
    // whole frame instead would blur a code held at some distance.
    const crop = Math.min(videoWidth, videoHeight)
    const size = Math.min(crop, SCAN_SIZE)
    canvas.width = size
    canvas.height = size
    const left = (videoWidth - crop) / 2
    const top = (videoHeight - crop) / 2
    context.drawImage(source, left, top, crop, crop, 0, 0, size, size)
    try {
      return decodeQR(context.getImageData(0, 0, size, size))
    } catch {
      return null // no code in this frame
    }
  }

  look()
}
</script>
