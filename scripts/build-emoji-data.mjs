// Builds src/data/emojis.json, the names and text codes for typing emojis.
//
// The data comes from emojibase-data (MIT, https://emojibase.dev). That package
// is about 50 MB unpacked, so it isn't a dependency; unpack it when an update
// is wanted:
//
//   npm pack emojibase-data && tar xzf emojibase-data-*.tgz
//   node scripts/build-emoji-data.mjs ./package
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Newer emojis still show as an empty box on many devices
const MAX_EMOJI_VERSION = 15.1
// Skin and hair components, which aren't emojis on their own
const COMPONENT_GROUP = 2

const source = process.argv[2]
if (!source) {
  console.error('Usage: node scripts/build-emoji-data.mjs <unpacked emojibase-data folder>')
  process.exit(1)
}
const read = (path) => JSON.parse(readFileSync(join(source, path), 'utf8'))

const german = new Map(read('de/compact.json').map((e) => [e.hexcode, e]))
const github = read('en/shortcodes/github.json')
const emojibase = read('en/shortcodes/emojibase.json')
const tooNew = new Set(
  Object.entries(read('versions/emoji.json'))
    .filter(([version]) => Number(version) > MAX_EMOJI_VERSION)
    .flatMap(([, hexcodes]) => hexcodes),
)

const rows = read('en/compact.json')
  .filter((e) => e.group !== undefined && e.group !== COMPONENT_GROUP && !tooNew.has(e.hexcode))
  .sort((a, b) => a.order - b.order)
  .map((e) => {
    // GitHub's codes first: they are the ones people know from elsewhere
    const codes = [...new Set([github[e.hexcode] ?? [], emojibase[e.hexcode] ?? []].flat())]
    const de = german.get(e.hexcode)
    return [
      e.unicode,
      codes.join(' '),
      e.label,
      (e.tags ?? []).join(' '),
      de?.label ?? '',
      (de?.tags ?? []).join(' '),
    ]
  })

const target = new URL('../src/data/emojis.json', import.meta.url)
writeFileSync(target, `[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]\n`)
console.log(`${rows.length} emojis written`)
