/** Thrown when a file is no ZIP, is damaged, or uses something this can't read. */
export class ZipFormatError extends Error {
  constructor(detail: string) {
    super(detail)
    this.name = 'ZipFormatError'
  }
}

export interface ZipEntry {
  path: string
  /** Size when unpacked */
  size: number
  read: () => Promise<Blob>
}

const END = 0x06054b50
const END64 = 0x06064b50
const LOCATOR64 = 0x07064b50
const FILE = 0x02014b50
const LOCAL = 0x04034b50
const FULL16 = 0xffff
const FULL32 = 0xffffffff

const viewOf = async (blob: Blob) => new DataView(await blob.arrayBuffer())
const u64 = (view: DataView, at: number) => Number(view.getBigUint64(at, true))

function decodeName(bytes: Uint8Array): string {
  try {
    // macOS writes UTF-8 without saying so
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** Where the list of files is, from the record at the end of the file. */
async function findDirectory(zip: Blob): Promise<{ offset: number; size: number }> {
  // The record is 22 bytes long, and a comment of up to 64 KB can follow
  const start = Math.max(0, zip.size - 22 - FULL16)
  const tail = await viewOf(zip.slice(start))
  let at = tail.byteLength - 22
  while (at >= 0 && tail.getUint32(at, true) !== END) at--
  if (at < 0) throw new ZipFormatError('Not a ZIP file')
  const size = tail.getUint32(at + 12, true)
  const offset = tail.getUint32(at + 16, true)
  if (size !== FULL32 && offset !== FULL32 && tail.getUint16(at + 10, true) !== FULL16) {
    return { offset, size }
  }
  // Files over 4 GB have the true numbers in a second record
  if (at < 20 || tail.getUint32(at - 20, true) !== LOCATOR64) return { offset, size }
  const end64 = u64(tail, at - 20 + 8)
  const record = await viewOf(zip.slice(end64, end64 + 56))
  if (record.byteLength < 56 || record.getUint32(0, true) !== END64) {
    throw new ZipFormatError('The list of files is damaged')
  }
  return { size: u64(record, 40), offset: u64(record, 48) }
}

/**
 * Lists the files of a ZIP without unpacking it. Each is read from the disk
 * only when it is needed, so archives larger than the memory work too.
 */
export async function readZip(zip: Blob): Promise<ZipEntry[]> {
  const { offset, size } = await findDirectory(zip)
  const view = await viewOf(zip.slice(offset, offset + size))
  const entries: ZipEntry[] = []
  let at = 0
  while (at + 46 <= view.byteLength && view.getUint32(at, true) === FILE) {
    const flags = view.getUint16(at + 8, true)
    const method = view.getUint16(at + 10, true)
    let packed = view.getUint32(at + 20, true)
    let unpacked = view.getUint32(at + 24, true)
    const nameLength = view.getUint16(at + 28, true)
    const extraLength = view.getUint16(at + 30, true)
    let header = view.getUint32(at + 42, true)
    const nameAt = at + 46
    const extraEnd = nameAt + nameLength + extraLength
    const next = extraEnd + view.getUint16(at + 32, true)
    if (next > view.byteLength) throw new ZipFormatError('The list of files is damaged')

    for (let x = nameAt + nameLength; x + 4 <= extraEnd;) {
      const length = view.getUint16(x + 2, true)
      if (view.getUint16(x, true) === 1) {
        // Only the numbers that didn't fit are here, in this order
        let field = x + 4
        const large = (value: number) => {
          if (value !== FULL32) return value
          field += 8
          return u64(view, field - 8)
        }
        unpacked = large(unpacked)
        packed = large(packed)
        header = large(header)
      }
      x += 4 + length
    }

    const path = decodeName(new Uint8Array(view.buffer, nameAt, nameLength)).replace(/\\/g, '/')
    if (!path.endsWith('/')) {
      entries.push({
        path,
        size: unpacked,
        read: () => unpack(zip, header, packed, method, !!(flags & 1)),
      })
    }
    at = next
  }
  return entries
}

async function unpack(
  zip: Blob,
  header: number,
  packed: number,
  method: number,
  encrypted: boolean,
): Promise<Blob> {
  if (encrypted) throw new ZipFormatError('The file has a password')
  const local = await viewOf(zip.slice(header, header + 30))
  if (local.byteLength < 30 || local.getUint32(0, true) !== LOCAL) {
    throw new ZipFormatError('A file in the ZIP is damaged')
  }
  const start = header + 30 + local.getUint16(26, true) + local.getUint16(28, true)
  const data = zip.slice(start, start + packed)
  if (data.size < packed) throw new ZipFormatError('The ZIP is incomplete')
  if (method === 0) return data
  if (method !== 8) throw new ZipFormatError('Unknown compression')
  return new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
}
