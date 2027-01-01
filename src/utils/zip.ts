import type { BackupSink } from '@/services/backup'

/** Thrown when an archive would exceed what the classic ZIP format can hold. */
export class ZipTooLargeError extends Error {
  constructor() {
    super('The archive is too large')
    this.name = 'ZipTooLargeError'
  }
}

const MAX_U32 = 0xffffffff
const MAX_FILES = 0xfffe

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n
})

function crc32(bytes: Uint8Array): number {
  let c = MAX_U32
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ MAX_U32) >>> 0
}

/** Little-endian record of [byte size, value] fields. */
function pack(fields: [2 | 4, number][]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(fields.reduce((n, [size]) => n + size, 0))
  const view = new DataView(out.buffer)
  let at = 0
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true)
    else view.setUint32(at, value, true)
    at += size
  }
  return out
}

/**
 * Writes a ZIP file by file, so only one file is in memory at a time.
 *
 * Files are stored, not compressed: the bulk is photos, which don't shrink.
 * Sizes and checksums go into the header before each file rather than after
 * it, because some e-book readers refuse stored files with trailing sizes.
 */
export class ZipWriter {
  private offset = 0
  private directory: Uint8Array<ArrayBuffer>[] = []
  private readonly time: number
  private readonly day: number

  constructor(
    private sink: BackupSink,
    now = new Date(),
  ) {
    this.time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
    this.day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  }

  private async write(bytes: Uint8Array<ArrayBuffer>) {
    if (this.offset + bytes.length > MAX_U32) throw new ZipTooLargeError()
    await this.sink.write(bytes)
    this.offset += bytes.length
  }

  async add(name: string, content: string | Uint8Array<ArrayBuffer>): Promise<void> {
    if (this.directory.length / 2 >= MAX_FILES) throw new ZipTooLargeError()
    const encoder = new TextEncoder()
    const bytes = typeof content === 'string' ? encoder.encode(content) : content
    const path = encoder.encode(name)
    const start = this.offset
    const common: [2 | 4, number][] = [
      [2, 10], // version needed
      [2, 0x0800], // UTF-8 names
      [2, 0], // stored
      [2, this.time],
      [2, this.day],
      [4, crc32(bytes)],
      [4, bytes.length],
      [4, bytes.length],
      [2, path.length],
      [2, 0], // no extra field
    ]
    await this.write(pack([[4, 0x04034b50], ...common]))
    await this.write(path)
    await this.write(bytes)
    const central = pack([
      [4, 0x02014b50],
      [2, 10],
      ...common,
      [2, 0], // comment length
      [2, 0], // disk
      [2, 0], // internal attributes
      [4, 0], // external attributes
      [4, start],
    ])
    this.directory.push(central, path)
  }

  /** Writes the file list and closes the sink. */
  async finish(): Promise<void> {
    const start = this.offset
    for (const part of this.directory) await this.write(part)
    const files = this.directory.length / 2
    await this.write(
      pack([
        [4, 0x06054b50],
        [2, 0],
        [2, 0],
        [2, files],
        [2, files],
        [4, this.offset - start],
        [4, start],
        [2, 0],
      ]),
    )
    await this.sink.close()
  }
}
