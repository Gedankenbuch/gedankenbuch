import { describe, it, expect } from 'vitest'
import { encodeQR } from 'qr'
import { decodeQR } from 'qr/decode.js'
import { decodeSyncSetup, encodeSyncSetup } from '../syncSetup'

const setup = {
  url: 'https://couch.example.com/diary',
  username: 'jörg',
  password: 'p"ä,ss 🔑:{}',
  encrypted: true,
}

describe('sync setup code', () => {
  it('survives a trip through a QR code', () => {
    const rows = encodeQR(encodeSyncSetup(setup), 'raw', { border: 4 })
    const scale = 4
    const size = rows.length * scale
    const data = new Uint8ClampedArray(size * size * 4).fill(255)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dark = rows[Math.floor(y / scale)]![Math.floor(x / scale)]
        if (dark) data.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3)
      }
    }
    expect(decodeSyncSetup(decodeQR({ width: size, height: size, data }))).toEqual(setup)
  })

  it('refuses other codes and broken settings', () => {
    expect(decodeSyncSetup('https://example.com')).toBeNull()
    expect(decodeSyncSetup('gedankenbuch-sync-1:{oops')).toBeNull()
    expect(decodeSyncSetup('gedankenbuch-sync-1:{}')).toBeNull()
    expect(decodeSyncSetup(encodeSyncSetup({ ...setup, url: 'javascript:alert(1)' }))).toBeNull()
    expect(decodeSyncSetup(encodeSyncSetup({ ...setup, url: 'not a url' }))).toBeNull()
    expect(decodeSyncSetup(encodeSyncSetup({ ...setup, password: '' }))).toBeNull()
  })
})
