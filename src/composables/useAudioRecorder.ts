import { computed, onBeforeUnmount, ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { activeRecording, type ActiveRecording } from '@/utils/activeRecording'

/**
 * Echo cancellation is for calls. With it on, Android can treat the microphone
 * as a phone call: call-quality sound, and playback moves to the call volume.
 * Gain control stays on, because phones deliver a very quiet signal without it.
 */
const MICROPHONE: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: true,
  autoGainControl: true,
}

const FORMATS = [
  { mimeType: 'audio/webm;codecs=opus', type: 'audio/webm', ext: 'webm' },
  { mimeType: 'audio/mp4', type: 'audio/mp4', ext: 'm4a' }, // for Safari versions without WebM
  { mimeType: 'audio/ogg;codecs=opus', type: 'audio/ogg', ext: 'ogg' },
]
const BITS_PER_SECOND = 128_000

// Peaks below this for a few seconds mean that no sound arrives at all; even a
// quiet room is louder.
const SILENCE_PEAK = 0.0005
const SILENCE_MS = 3000
// The level meter shows this range, so that speech visibly moves it
const METER_FLOOR_DB = -60

export type RecorderState = 'idle' | 'starting' | 'recording' | 'paused' | 'saving'

// Async, so that a browser without `mediaDevices` rejects instead of throwing
async function requestMicrophone(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({ audio: MICROPHONE })
}

function describeFormat(mime: string): { type: string; ext: string } {
  const type = mime.split(';')[0].trim() || 'audio/webm'
  return { type, ext: FORMATS.find((f) => f.type === type)?.ext ?? 'webm' }
}

/**
 * Records from the microphone and hands the finished file to `save`. A
 * recording is also finished and saved when the component goes away or the
 * microphone is taken from the page.
 */
export function useAudioRecorder(options: {
  save: (file: File) => Promise<void>
  onMicrophoneError: (error: unknown) => void
}) {
  const state = ref<RecorderState>('idle')
  const seconds = ref(0)
  /** 0 to 1 */
  const level = ref(0)
  /** The microphone is on but delivers no sound */
  const isSilent = ref(false)

  let stream: MediaStream | null = null
  let streamRequest: Promise<MediaStream> | null = null
  let recorder: MediaRecorder | null = null
  let finished: Promise<void> | null = null
  let audioContext: AudioContext | null = null
  let frame = 0
  let timer: number | undefined
  let wakeLock: WakeLockSentinel | null = null
  let isUnmounted = false

  function startMeter(source: MediaStream): void {
    if (typeof AudioContext === 'undefined') return
    const context = new AudioContext()
    audioContext = context
    void context.resume?.()
    const analyser = context.createAnalyser()
    analyser.fftSize = 2048
    context.createMediaStreamSource(source).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    let lastSound = performance.now()

    const update = (): void => {
      analyser.getFloatTimeDomainData(samples)
      let sum = 0
      let peak = 0
      for (const v of samples) {
        sum += v * v
        peak = Math.max(peak, Math.abs(v))
      }
      const db = 20 * Math.log10(Math.sqrt(sum / samples.length) || 1e-9)
      level.value = Math.min(1, Math.max(0, 1 - db / METER_FLOOR_DB))

      const now = performance.now()
      // A suspended context reads as zeros, which says nothing about the mic
      if (peak > SILENCE_PEAK || context.state !== 'running') lastSound = now
      isSilent.value = now - lastSound > SILENCE_MS
      frame = requestAnimationFrame(update)
    }
    update()
  }

  function releaseMicrophone(): void {
    stream?.getTracks().forEach((track) => track.stop())
    stream = null
    cancelAnimationFrame(frame)
    void audioContext?.close()
    audioContext = null
    level.value = 0
    isSilent.value = false
  }

  /** Turns the microphone on, so the level shows before recording starts. */
  async function open(): Promise<boolean> {
    if (stream) return true
    streamRequest ??= requestMicrophone()
    const request = streamRequest
    try {
      const opened = await request
      // Another call that waited for the same request got here first
      if (stream === opened) return true
      // Closed while the browser was still asking for permission
      if (isUnmounted || streamRequest !== request) {
        opened.getTracks().forEach((track) => track.stop())
        return stream !== null
      }
      stream = opened
      startMeter(opened)
      return true
    } catch (error) {
      if (!isUnmounted && streamRequest === request) options.onMicrophoneError(error)
      return false
    } finally {
      if (streamRequest === request) streamRequest = null
    }
  }

  // Android mutes the microphone of a page once the screen turns off
  async function keepScreenOn(): Promise<void> {
    if (!('wakeLock' in navigator) || (wakeLock && !wakeLock.released)) return
    try {
      const lock = await navigator.wakeLock.request('screen')
      if (state.value === 'recording') wakeLock = lock
      else await lock.release()
    } catch {
      // Refused, e.g. in battery saver: recording works without it
    }
  }

  function releaseScreen(): void {
    void wakeLock?.release().catch(() => {})
    wakeLock = null
  }

  // The browser drops the wake lock whenever the page is hidden
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.value === 'recording') void keepScreenOn()
  })

  function startTimer(): void {
    timer = window.setInterval(() => (seconds.value += 1), 1000)
  }

  const registration: ActiveRecording = {
    isRunning: () => state.value === 'recording',
    finish: () => stop(),
  }

  async function start(): Promise<void> {
    if (state.value !== 'idle') return
    state.value = 'starting'
    if (!(await open()) || !stream || isUnmounted) {
      state.value = 'idle'
      return
    }
    try {
      const format = FORMATS.find((f) => MediaRecorder.isTypeSupported(f.mimeType))
      const current = new MediaRecorder(stream, {
        mimeType: format?.mimeType,
        audioBitsPerSecond: BITS_PER_SECOND,
      })
      const chunks: Blob[] = []
      current.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data)
      }
      finished = new Promise((resolve) => {
        // Also fires when the microphone goes away by itself
        current.onstop = () => {
          const mime = current.mimeType || format?.mimeType || 'audio/webm'
          void finishRecording(chunks, mime).finally(resolve)
        }
      })
      current.start()
      recorder = current
    } catch (error) {
      recorder = null
      finished = null
      releaseMicrophone()
      state.value = 'idle'
      options.onMicrophoneError(error)
      return
    }
    seconds.value = 0
    state.value = 'recording'
    activeRecording.start(registration)
    startTimer()
    void keepScreenOn()
  }

  async function finishRecording(chunks: Blob[], mime: string): Promise<void> {
    state.value = 'saving'
    clearInterval(timer)
    releaseScreen()
    releaseMicrophone()
    try {
      if (chunks.length) {
        const { type, ext } = describeFormat(mime)
        await options.save(new File(chunks, `recording-${Date.now()}.${ext}`, { type }))
      }
    } finally {
      recorder = null
      finished = null
      seconds.value = 0
      state.value = 'idle'
      activeRecording.end(registration)
    }
  }

  /** Starts, pauses or resumes, depending on the state. */
  async function toggle(): Promise<void> {
    if (state.value === 'idle') {
      await start()
    } else if (state.value === 'recording') {
      recorder?.pause()
      clearInterval(timer)
      releaseScreen()
      state.value = 'paused'
    } else if (state.value === 'paused') {
      recorder?.resume()
      startTimer()
      state.value = 'recording'
      void keepScreenOn()
    }
  }

  /** Ends the recording and resolves once it is saved. Turns the microphone off. */
  async function stop(): Promise<void> {
    if (!recorder) {
      streamRequest = null // a pending request closes its stream itself
      releaseMicrophone()
      return
    }
    if (recorder.state !== 'inactive') recorder.stop()
    await finished
  }

  onBeforeUnmount(() => {
    isUnmounted = true
    void stop()
  })

  return {
    state,
    seconds,
    level,
    isSilent,
    isActive: computed(() => state.value !== 'idle' && state.value !== 'starting'),
    open,
    toggle,
    stop,
  }
}
