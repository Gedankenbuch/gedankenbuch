import { Blob as NodeBlob } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import { ZipFormatError, readZip } from '../unzip'

// Both hold "Tag/ä.md" (compressed), a folder, and "b.txt" (stored), and end with a comment
const ZIP =
  'UEsDBBQAAAgIAAAAIVy/jwcICwAAALQAAAAJAAAAVGFnL8OkLm1k80jMyclX8BhSJABQSwMEFAAAAAAAAAAhXAAAAAAAAAAAAAAAAAQAAABUYWcvUEsDBBQAAAAAAAAAIVwL+UNWBgAAAAYAAAAFAAAAYi50eHRzdG9yZWRQSwECFAMUAAAICAAAACFcv48HCAsAAAC0AAAACQAAAAAAAAAAAAAAgAEAAAAAVGFnL8OkLm1kUEsBAhQDFAAAAAAAAAAhXAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAIABMgAAAFRhZy9QSwECFAMUAAAAAAAAACFcC/lDVgYAAAAGAAAABQAAAAAAAAAAAAAAgAFUAAAAYi50eHRQSwUGAAAAAAMAAwCcAAAAfQAAAAQAbm90ZQ=='
/** With the numbers where files over 4 GB have them */
const ZIP64 =
  'UEsDBC0AAAgIAAAAIVy/jwcI//////////8JABQAVGFnL8OkLm1kAQAQALQAAAAAAAAACwAAAAAAAADzSMzJyVfwGFIkAFBLAwQUAAAAAAAAACFcAAAAAAAAAAAAAAAABAAAAFRhZy9QSwMELQAAAAAAAAAhXAv5Q1b//////////wUAFABiLnR4dAEAEAAGAAAAAAAAAAYAAAAAAAAAc3RvcmVkUEsBAi0DLQAACAgAAAAhXL+PBwj//////////wkAFAAAAAAAAAAAAIABAAAAAFRhZy/DpC5tZAEAEAC0AAAAAAAAAAsAAAAAAAAAUEsBAi0DLQAAAAAAAAAhXAAAAAAAAAAAAAAAAAQADAAAAAAAAAAAAIAB/////1RhZy8BAAgARgAAAAAAAABQSwECLQMtAAAAAAAAACFcC/lDVv//////////BQAcAAAAAAAAAAAAgAH/////Yi50eHQBABgABgAAAAAAAAAGAAAAAAAAAGgAAAAAAAAAUEsGBiwAAAAAAAAALQAtAAAAAAAAAAAAAwAAAAAAAAADAAAAAAAAANgAAAAAAAAApQAAAAAAAABQSwYHAAAAAH0BAAAAAAAAAQAAAFBLBQYAAAAAAwADANgAAAClAAAABABub3Rl'

// That of jsdom can't stream
const fromBase64 = (text: string) =>
  new NodeBlob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))]) as unknown as Blob

describe('readZip', () => {
  it.each([ZIP, ZIP64])('reads compressed and stored files', async (zip) => {
    const entries = await readZip(fromBase64(zip))
    expect(entries.map((e) => [e.path, e.size])).toEqual([
      ['Tag/ä.md', 180],
      ['b.txt', 6],
    ])
    expect(await (await entries[0].read()).text()).toBe('Hallo '.repeat(30))
    expect(await (await entries[1].read()).text()).toBe('stored')
  })

  it('refuses what is no ZIP, or only the start of one', async () => {
    await expect(readZip(new Blob(['text']))).rejects.toThrow(ZipFormatError)
    await expect(readZip(fromBase64(ZIP).slice(0, 100))).rejects.toThrow(ZipFormatError)
  })
})
