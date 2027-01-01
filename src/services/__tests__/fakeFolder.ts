import type { BackupFolder } from '../backupFolder'

/** A folder in memory that acts like one from the browser's folder picker. */
export function fakeFolder() {
  const files = new Map<string, File>()
  const access = { query: 'granted' as PermissionState, request: 'granted' as PermissionState }
  const notFound = () => new DOMException('No such file', 'NotFoundError')
  const folder = {
    name: 'Backups',
    async *values() {
      for (const [name, file] of files) yield { kind: 'file', name, getFile: async () => file }
    },
    queryPermission: async () => access.query,
    requestPermission: async () => (access.query = access.request),
    removeEntry: async (name: string) => {
      if (!files.delete(name)) throw notFound()
    },
    getFileHandle: async (name: string) => {
      if (!files.has(name)) files.set(name, new File([], name))
      const parts: Uint8Array<ArrayBuffer>[] = []
      return {
        createWritable: async () => ({
          write: async (part: Uint8Array<ArrayBuffer>) => void parts.push(part),
          close: async () => void files.set(name, new File(parts, name)),
          abort: async () => {},
        }),
        getFile: async () => files.get(name)!,
      }
    },
  } as unknown as BackupFolder
  return { folder, files, access }
}
