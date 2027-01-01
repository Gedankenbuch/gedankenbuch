import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

export const LICENSES_FILE = 'licenses.json'

export interface PackageLicense {
  name: string
  version: string
  identifier?: string
  text?: string
}

// Vite lists the packages whose JavaScript is bundled. These ship too, but only
// as styles and fonts, or in the service worker, which is built separately.
const ALSO_SHIPPED = [
  '@fontsource/qwitcher-grypen',
  '@ibm/plex-sans',
  '@ibm/plex-serif',
  'tailwindcss',
  'workbox-core',
]

// Vite only knows files whose name starts with "license", not "MIT-LICENCE.txt"
const LICENSE_FILE = /licen[sc]e|copying/i

export function readPackageLicense(name: string, root = process.cwd()): PackageLicense {
  const dir = join(root, 'node_modules', name)
  const { version, license } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const file = readdirSync(dir).find((f) => LICENSE_FILE.test(f))
  return {
    name,
    version,
    identifier: license,
    text: file && readFileSync(join(dir, file), 'utf8').trim(),
  }
}

/** Completes the list that Vite writes for `build.license`, for the credits page. */
export function completeLicenses(): Plugin {
  return {
    name: 'complete-licenses',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const file = bundle[LICENSES_FILE]
        if (file?.type !== 'asset') {
          this.error(`${LICENSES_FILE} is missing, is build.license still set?`)
        }
        const bundled: PackageLicense[] = JSON.parse(file.source.toString())
        const complete = [
          ...bundled.map((p) => (p.text ? p : { ...p, text: readPackageLicense(p.name).text })),
          ...ALSO_SHIPPED.map((name) => readPackageLicense(name)),
        ].sort((a, b) => a.name.localeCompare(b.name))
        file.source = JSON.stringify(complete)
      },
    },
  }
}
