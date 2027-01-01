import { BlobSink, type BackupSink } from '@/services/backup'

// File System Access API (Chromium): lets a large file stream to disk.
type SaveFilePicker = (options: {
  suggestedName: string
  types: { description: string; accept: Record<string, string[]> }[]
}) => Promise<{
  createWritable(): Promise<{
    write(data: Uint8Array): Promise<void>
    close(): Promise<void>
    abort(): Promise<void>
  }>
}>

export interface SaveTarget {
  sink: BackupSink
  /** Call once the sink is closed; starts the download where one is needed. */
  done: () => void
  /** Call instead of `done` after a failure, so no partial file is left. */
  discard: () => Promise<void>
}

/**
 * Where to write a new file: straight to disk where the browser allows it,
 * otherwise into a Blob that is downloaded at the end. Returns null if the
 * user cancels the save dialog. Must be called from a user gesture.
 */
export async function openSaveTarget(
  name: string,
  description: string,
  mimeType: string,
): Promise<SaveTarget | null> {
  const picker = (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker
  if (picker) {
    try {
      const handle = await picker({
        suggestedName: name,
        types: [{ description, accept: { [mimeType]: [name.slice(name.lastIndexOf('.'))] } }],
      })
      const writable = await handle.createWritable()
      return {
        sink: { write: (c) => writable.write(c), close: () => writable.close() },
        done: () => {},
        discard: () => writable.abort().catch(() => {}),
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null
      console.warn('Save dialog unavailable, falling back to download', e)
    }
  }
  const sink = new BlobSink()
  return {
    sink,
    done: () => download(new Blob([sink.result()], { type: mimeType }), name),
    discard: async () => {},
  }
}

function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
