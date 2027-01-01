/**
 * The audio recording that is in progress, if any. Lets the diary lock save it
 * first: locking drops the keys and unmounts the entry it belongs to.
 */
export interface ActiveRecording {
  /** False while paused */
  isRunning: () => boolean
  /** Stops recording and resolves once it is saved (or failed to save) */
  finish: () => Promise<void>
}

// The lock must not wait forever for a browser that never delivers the audio
const FINISH_TIMEOUT_MS = 5000

let active: ActiveRecording | null = null

export const activeRecording = {
  start(recording: ActiveRecording): void {
    active = recording
  },
  end(recording: ActiveRecording): void {
    if (active === recording) active = null
  },
  exists(): boolean {
    return active !== null
  },
  isRunning(): boolean {
    return active?.isRunning() ?? false
  },
  async finish(): Promise<void> {
    if (!active) return
    let timeout: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
      active.finish().catch((e) => console.error('Failed to finish the recording', e)),
      new Promise<void>((resolve) => {
        timeout = setTimeout(resolve, FINISH_TIMEOUT_MS)
      }),
    ])
    clearTimeout(timeout)
  },
}
