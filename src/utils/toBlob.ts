/** PouchDB returns attachments as Blobs in browsers and Buffers in Node. */
export function toBlob(data: Blob | Buffer): Blob {
  if (data instanceof Blob) return data
  return new Blob([new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice()])
}
