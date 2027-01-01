/**
 * The folder for backups, through the File System Access API.
 * Chrome and Edge have it, Firefox and Safari don't.
 */
import type { BackupSink } from './backup'
import { localDateKey } from '@/utils/localDate'

type Mode = { mode: 'read' | 'readwrite' }

/** The parts of the API that TypeScript's DOM types lack. */
export type BackupFolder = FileSystemDirectoryHandle & {
  values(): AsyncIterable<FileSystemHandle>
  queryPermission(options: Mode): Promise<PermissionState>
  requestPermission(options: Mode): Promise<PermissionState>
}
type DirectoryPicker = (
  options: Mode & { id: string; startIn: string },
) => Promise<BackupFolder>

const picker = () => (window as unknown as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker

export const canPickFolder = () => !!picker()

/** Lets the user choose a folder. Call it from a click. Null if they cancel. */
export async function pickFolder(mode: Mode['mode'] = 'readwrite'): Promise<BackupFolder | null> {
  try {
    return await picker()!.call(window, {
      id: 'gedankenbuch-backup',
      mode,
      startIn: 'documents',
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') return null
    throw e
  }
}

// Only IndexedDB can keep the handle of a folder; PouchDB stores JSON.
const DB_NAME = 'gedankenbuch-backup-folder'
const STORE = 'folder'

async function inStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const idb = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1)
    open.onupgradeneeded = () => open.result.createObjectStore(STORE)
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = idb.transaction(STORE, mode)
      const request = run(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    idb.close()
  }
}

export const loadFolder = async (): Promise<BackupFolder | null> =>
  (await inStore<BackupFolder | undefined>('readonly', (s) => s.get(STORE))) ?? null
export const saveFolder = (folder: BackupFolder) => inStore('readwrite', (s) => s.put(folder, STORE))
export const forgetFolder = () => inStore('readwrite', (s) => s.delete(STORE))

/** Sorts by time. The device keeps two devices with one folder apart. */
export function folderBackupName(device: string, date = new Date()): string {
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join('')
  return `gedankenbuch-backup-${localDateKey(date)}-${time}-${device}.gdbackup`
}

/** All backups in the folder, whichever device made them, newest first. */
export async function listBackups(folder: BackupFolder): Promise<File[]> {
  const files: File[] = []
  for await (const entry of folder.values()) {
    if (entry.kind === 'file' && entry.name.endsWith('.gdbackup')) {
      files.push(await (entry as FileSystemFileHandle).getFile())
    }
  }
  return files.filter((f) => f.size > 0).sort((a, b) => b.lastModified - a.lastModified)
}

export async function removeFile(folder: BackupFolder, name: string): Promise<void> {
  await folder.removeEntry(name).catch((e: Error) => {
    if (e.name !== 'NotFoundError') console.warn('Failed to delete a backup file', e)
  })
}

/** Creates the file `name`, lets `write` fill it, and makes sure all of it arrived. */
export async function writeFile(
  folder: BackupFolder,
  name: string,
  write: (sink: BackupSink) => Promise<unknown>,
): Promise<number> {
  const file = await folder.getFileHandle(name, { create: true })
  let size = 0
  try {
    const writable = await file.createWritable()
    try {
      await write({
        write: async (chunk) => {
          await writable.write(chunk)
          size += chunk.length
        },
        close: () => writable.close(),
      })
    } catch (e) {
      await writable.abort().catch(() => {})
      throw e
    }
    if ((await file.getFile()).size !== size) throw new Error('The backup file is incomplete')
  } catch (e) {
    await removeFile(folder, name)
    throw e
  }
  return size
}
