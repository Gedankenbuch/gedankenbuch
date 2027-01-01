import { describe, expect, it, vi } from 'vitest'
import { folderBackupName, listBackups, writeFile } from '../backupFolder'
import { fakeFolder } from './fakeFolder'

describe('backup files in a folder', () => {
  it('have names that sort by time', () => {
    expect(folderBackupName('ab12', new Date(2026, 11, 30, 7, 5, 9))).toBe(
      'gedankenbuch-backup-2026-12-30-070509-ab12.gdbackup',
    )
  })

  it('are listed newest first, without other or empty files', async () => {
    const { folder, files } = fakeFolder()
    const add = (name: string, lastModified: number, content = 'x') =>
      files.set(name, new File([content], name, { lastModified }))
    add('old.gdbackup', 1)
    add('new.gdbackup', 3)
    add('notes.txt', 2)
    add('unfinished.gdbackup', 4, '')
    expect((await listBackups(folder)).map((f) => f.name)).toEqual(['new.gdbackup', 'old.gdbackup'])
  })

  it('leaves nothing behind when writing fails or a part is missing', async () => {
    const { folder, files } = fakeFolder()
    await expect(
      writeFile(folder, 'a', async (sink) => {
        await sink.write(new Uint8Array([1]))
        throw new Error('locked')
      }),
    ).rejects.toThrow('locked')
    expect(files.size).toBe(0)

    vi.spyOn(folder, 'getFileHandle').mockResolvedValue({
      createWritable: async () => ({ write: async () => {}, close: async () => {}, abort: async () => {} }),
      getFile: async () => new Blob([]),
    } as unknown as FileSystemFileHandle)
    await expect(
      writeFile(folder, 'b', async (sink) => {
        await sink.write(new Uint8Array([1]))
        await sink.close()
      }),
    ).rejects.toThrow('incomplete')
  })
})
