/**
 * Writes the text of a GitHub release: what is new since the release before.
 * Both are described by their version.json, see vite.config.ts.
 *
 *   node scripts/release-notes.mjs new/version.json [old/version.json]
 */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const HEADINGS = { new: 'New', improved: 'Improved', fixed: 'Fixed' }
const GUIDE = 'https://gedankenbuch.app/docs/self-hosting'

/** Stands above the first release, for people who don't know the diary yet */
const INTRODUCTION = `This is the first public release of Gedankenbuch, a private diary for writing and looking back.

You write about your days and add photos, recordings and places. Later you find them again in a calendar, on a map or along the timeline of your whole life. The diary runs in the browser or as an installed app, works offline and stays on your own devices. To use it on several of them, you connect a server of your choice, and everything you write is encrypted before it gets there.

- **Try it:** [gedankenbuch.app](https://gedankenbuch.app), without an account
- **See what it does:** [www.gedankenbuch.app](https://www.gedankenbuch.app)
- **Report a bug or suggest something:** open an issue in this repository`

export function releaseNotes(release, previous) {
  const known = new Set(previous?.changelog.flatMap((part) => part.changes.map((c) => c.en)))
  // The first release has nothing to compare with
  const changes = previous
    ? release.changelog.flatMap((part) => part.changes).filter((change) => !known.has(change.en))
    : []
  const sections = Object.entries(HEADINGS).flatMap(([type, heading]) => {
    const lines = changes.filter((change) => change.type === type).map((c) => `- ${c.en}`)
    return lines.length ? [`## ${heading}\n\n${lines.join('\n')}`] : []
  })
  const guide = `To run the diary on your own server, follow [the guide](${GUIDE}).`
  return [...(previous ? sections : [INTRODUCTION]), guide].join('\n\n') + '\n'
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [release, previous] = process.argv
    .slice(2)
    .map((file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined))
  process.stdout.write(releaseNotes(release, previous))
}
