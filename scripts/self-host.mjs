/**
 * Adds what people need to host the diary themselves to the built site, under
 * /self-host: setup.tar.gz with the compose file and its scripts, and the site
 * as one archive that the web server in there downloads. So no Docker image has
 * to be published. npm runs this after every "build-only", when Vite has just
 * emptied and refilled dist.
 */
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Cloudflare's _headers for all pages ("/*"), as Caddy reads them. */
export function toCaddyHeaders(source) {
  const [path, ...lines] = source.split('\n').filter((line) => line.trim() && line[0] !== '#')
  const headers = lines.map((line) => line.match(/^\s+([\w-]+):\s*(.*?)\s*$/))
  if (path?.trim() !== '/*' || headers.includes(null))
    throw new Error('_headers has more than headers for /*, which self-hosting would miss')
  return `header {\n${headers.map(([, name, value]) => `\t${name} ${JSON.stringify(value)}`).join('\n')}\n}\n`
}

export function markSelfHosted(html) {
  if (!html.includes('</head>')) throw new Error('index.html has no </head>')
  return html.replace('</head>', '<meta name="self-hosted" content="true"></head>')
}

function pack(root) {
  const dist = join(root, 'dist')
  const target = join(dist, 'self-host')
  const headers = readFileSync(join(dist, '_headers'), 'utf8')
  // Search engines should find the official pages, not every copy of them
  const own = `${toCaddyHeaders(headers)}header X-Robots-Tag noindex\n`
  writeFileSync(join(dist, 'headers.caddy'), own)
  mkdirSync(target, { recursive: true })
  // Tells the app that it is a self-hosted copy, see src/selfHost.ts
  const index = readFileSync(join(dist, 'index.html'), 'utf8')
  writeFileSync(join(dist, 'index.html'), markSelfHosted(index))
  execFileSync('tar', [
    '-czf',
    join(target, 'gedankenbuch.tar.gz'),
    '--exclude=./self-host',
    '--exclude=./_headers',
    // Leads to the product page, which a copy only links to
    '--exclude=./_redirects',
    // Written for search engines. The app shows the documentation itself.
    '--exclude=./docs',
    '--exclude=./docs.html',
    '--exclude=./sitemap.xml',
    '--exclude=./robots.txt',
    '-C',
    dist,
    '.',
  ])
  writeFileSync(join(dist, 'index.html'), index)
  // Unpacks into a folder of its own, and never over somebody's .env or data
  const setup = join(target, 'gedankenbuch')
  for (const file of ['compose.yaml', 'env.example', 'web', 'couchdb'])
    cpSync(join(root, 'self-host', file), join(setup, file), { recursive: true })
  execFileSync('tar', ['-czf', join(target, 'setup.tar.gz'), '-C', target, 'gedankenbuch'])
  rmSync(setup, { recursive: true })
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  pack(fileURLToPath(new URL('..', import.meta.url)))
