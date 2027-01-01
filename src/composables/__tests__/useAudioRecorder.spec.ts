import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { useAudioRecorder } from '../useAudioRecorder'
import { activeRecording } from '@/utils/activeRecording'

class FakeRecorder {
  static isTypeSupported = (type: string) => type.startsWith('audio/webm')
  static last: FakeRecorder
  state = 'inactive'
  mimeType: string
  ondataavailable?: (e: { data: Blob }) => void
  onstop?: () => void
  constructor(
    public stream: MediaStream,
    options: MediaRecorderOptions,
  ) {
    this.mimeType = options.mimeType ?? ''
    FakeRecorder.last = this
  }
  start() {
    this.state = 'recording'
  }
  pause() {
    this.state = 'paused'
  }
  resume() {
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['sound']) })
    this.onstop?.()
  }
}

describe('useAudioRecorder', () => {
  const stopTrack = vi.fn()
  const getUserMedia = vi.fn()
  const save = vi.fn<(file: File) => Promise<void>>()
  const onMicrophoneError = vi.fn()
  const releaseWakeLock = vi.fn().mockResolvedValue(undefined)
  const requestWakeLock = vi.fn()

  function setup() {
    let recorder!: ReturnType<typeof useAudioRecorder>
    const wrapper = mount(
      defineComponent({
        setup() {
          recorder = useAudioRecorder({ save, onMicrophoneError })
          return () => null
        },
      }),
    )
    return { wrapper, recorder }
  }

  beforeEach(() => {
    vi.clearAllMocks()
    save.mockResolvedValue(undefined)
    getUserMedia.mockImplementation(async () => ({ getTracks: () => [{ stop: stopTrack }] }))
    requestWakeLock.mockImplementation(async () => ({ released: false, release: releaseWakeLock }))
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia },
      configurable: true,
      writable: true,
    })
    Object.defineProperty(navigator, 'wakeLock', {
      value: { request: requestWakeLock },
      configurable: true,
    })
  })

  afterEach(async () => {
    await activeRecording.finish()
    vi.unstubAllGlobals()
  })

  it('asks for a microphone without call processing', async () => {
    const { recorder } = setup()
    await recorder.open()
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true },
    })
  })

  it('saves the recording and turns the microphone and wake lock off', async () => {
    const { recorder } = setup()
    await recorder.toggle()
    await flushPromises()
    expect(recorder.state.value).toBe('recording')
    expect(requestWakeLock).toHaveBeenCalledWith('screen')

    await recorder.stop()
    const file = save.mock.calls[0][0]
    expect(file.name).toMatch(/^recording-\d+\.webm$/)
    expect(file.type).toBe('audio/webm')
    expect(file.size).toBe(5)
    expect(stopTrack).toHaveBeenCalled()
    expect(releaseWakeLock).toHaveBeenCalled()
    expect(recorder.state.value).toBe('idle')
    expect(activeRecording.exists()).toBe(false)
  })

  it('saves a running recording when its component goes away', async () => {
    const { wrapper, recorder } = setup()
    await recorder.toggle()
    wrapper.unmount()
    await flushPromises()
    expect(save).toHaveBeenCalledTimes(1)
    expect(stopTrack).toHaveBeenCalled()
  })

  it('saves what there is when the microphone is taken away', async () => {
    const { recorder } = setup()
    await recorder.toggle()
    FakeRecorder.last.stop()
    await flushPromises()
    expect(save).toHaveBeenCalledTimes(1)
    expect(recorder.state.value).toBe('idle')
  })

  it('reports a refused microphone and does not pretend to record', async () => {
    const error = new DOMException('no', 'NotAllowedError')
    getUserMedia.mockRejectedValue(error)
    const { recorder } = setup()
    await recorder.toggle()
    expect(onMicrophoneError).toHaveBeenCalledWith(error)
    expect(recorder.state.value).toBe('idle')
  })

  it('closes a microphone that is granted after the recorder was closed', async () => {
    let grant!: (stream: unknown) => void
    getUserMedia.mockReturnValue(new Promise((resolve) => (grant = resolve)))
    const { recorder } = setup()
    const opening = recorder.open()
    await recorder.stop()
    grant({ getTracks: () => [{ stop: stopTrack }] })
    expect(await opening).toBe(false)
    expect(stopTrack).toHaveBeenCalled()
  })

  it('is running only while not paused', async () => {
    const { recorder } = setup()
    await recorder.toggle()
    expect(activeRecording.isRunning()).toBe(true)
    await recorder.toggle()
    expect(activeRecording.isRunning()).toBe(false)
    expect(activeRecording.exists()).toBe(true)
  })
})
