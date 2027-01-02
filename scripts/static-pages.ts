import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { build, type Plugin } from 'vite'
import { docsPages } from './docs'

/** The files the build adds, as patterns. "/docs/de/sync" is served from docs/de/sync.html. */
export const STATIC_PAGES = ['docs.html', 'docs/**']

interface Head {
  path: string
  title: string
  description: string
  image: string
}

interface Page extends Head {
  /** The component in src/views, whose styles the page needs */
  view: string
  language: 'en' | 'de'
  alternates: { en: string; de: string }
  render(): Promise<string>
}

/** What src/staticPages.ts exports. Written out, as that file belongs to the app's own type check. */
interface StaticPages {
  SITE: string
  APP_HEAD: Head
  APP_NOSCRIPT: string
  pages: Page[]
}

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

// The stores bring the database with them, which only works in a browser.
// The pages need nothing of a diary but its language.
const STUBS: Record<string, string> = {
  '@/stores/config': `const store = { language: 'en' }; export const useConfigStore = () => store`,
  '@/stores/entries': `export const useEntriesStore = () => ({ hasEntries: false })`,
}

const stubs: Plugin = {
  name: 'static-pages-stubs',
  enforce: 'pre',
  // The alias "@" is already resolved here
  resolveId(id) {
    const stub = Object.keys(STUBS).find((name) => id.endsWith(name.slice(1)))
    return stub && `\0stub:${stub}`
  },
  load: (id) => (id.startsWith('\0stub:') ? STUBS[id.slice(6)] : undefined),
}

function preview(
  site: string,
  { title, description, path, image }: Head,
  locale: string,
): string[] {
  return [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Gedankenbuch" />`,
    `<meta property="og:title" content="${escape(title)}" />`,
    `<meta property="og:description" content="${escape(description)}" />`,
    `<meta property="og:url" content="${site}${path}" />`,
    `<meta property="og:image" content="${site}${image}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:locale" content="${locale}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ]
}

function head(site: string, page: Page): string {
  const { path, alternates, language } = page
  return [
    ...preview(site, page, language === 'de' ? 'de_DE' : 'en_US'),
    // The other pages of the app get theirs once it runs, see src/router/head.ts
    `<link rel="canonical" href="${site}${path}" />`,
    `<link rel="alternate" hreflang="en" href="${site}${alternates.en}" />`,
    `<link rel="alternate" hreflang="de" href="${site}${alternates.de}" />`,
    `<link rel="alternate" hreflang="x-default" href="${site}${alternates.en}" />`,
    `<script src="/theme.js"></script>`,
  ].join('\n  ')
}

function sitemap({ SITE, pages }: StaticPages): string {
  const urls = pages.map(({ path }) => `  <url><loc>${SITE}${path}</loc></url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

/**
 * Writes the documentation as HTML, in English and German.
 * The app shows the same pages, but only once its JavaScript runs, and search
 * engines and link previews don't all wait for that. Also adds the texts they
 * show, and a sitemap.
 */
export function staticPages(): Plugin {
  let out = ''
  /** The styles of each view, with those of what it shares with other pages */
  const styles = new Map<string, Set<string>>()
  return {
    name: 'static-pages',
    apply: (_, { command, mode }) => command === 'build' && mode !== 'test',
    configResolved(config) {
      out = resolve(config.root, config.build.outDir)
    },
    generateBundle(_, bundle) {
      const collect = (name: string, css: Set<string>, seen = new Set<string>()) => {
        const file = bundle[name]
        if (seen.has(name) || file?.type !== 'chunk') return
        seen.add(name)
        file.viteMetadata?.importedCss.forEach((style) => css.add(style))
        file.imports.forEach((other) => collect(other, css, seen))
      }
      styles.clear()
      for (const file of Object.values(bundle)) {
        if (file.type !== 'chunk') continue
        for (const id of file.moduleIds) {
          const view = /\/src\/views\/(\w+)\.vue$/.exec(id)?.[1]
          if (!view) continue
          const css = new Set<string>()
          collect(file.fileName, css)
          styles.set(view, css)
        }
      }
    },
    writeBundle: {
      sequential: true,
      async handler() {
        const dir = mkdtempSync(join(process.cwd(), 'node_modules/.static-'))
        try {
          await build({
            configFile: false,
            logLevel: 'warn',
            plugins: [stubs, vue(), tailwindcss(), docsPages()],
            resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
            build: {
              ssr: 'src/staticPages.ts',
              outDir: dir,
              copyPublicDir: false,
              target: 'es2022',
              rolldownOptions: { output: { entryFileNames: 'pages.mjs' } },
            },
          })
          const site: StaticPages = await import(pathToFileURL(join(dir, 'pages.mjs')).href)
          const shell = readFileSync(join(out, 'index.html'), 'utf8')
          const fill = (html: string, from: string | RegExp, to: string) => {
            const filled = html.replace(from, () => to)
            if (filled === html) throw new Error(`index.html has no ${from}`)
            return filled
          }
          const title = /<!-- Filled by.*?-->\s*<title>.*?<\/title>/s

          for (const page of site.pages) {
            const css = styles.get(page.view)
            if (!css) throw new Error(`${page.view} is not in the build`)
            const links = [...css]
              .filter((file) => !shell.includes(file))
              .map((file) => `<link rel="stylesheet" crossorigin href="/${file}">`)
            let html = fill(shell, title, head(site.SITE, page))
            html = html.replace('<html lang="en">', `<html lang="${page.language}">`)
            html = fill(html, '</head>', `${links.join('\n')}\n</head>`)
            html = fill(html, '<div id="app"></div>', `<div id="app">${await page.render()}</div>`)
            const file = join(out, `${page.path}.html`)
            mkdirSync(dirname(file), { recursive: true })
            writeFileSync(file, html)
          }

          const appHead = preview(site.SITE, site.APP_HEAD, 'en_US').join('\n  ')
          const noscript = `<noscript>${site.APP_NOSCRIPT}</noscript>`
          writeFileSync(
            join(out, 'index.html'),
            fill(fill(shell, title, appHead), /<noscript>.*?<\/noscript>/s, noscript),
          )
          writeFileSync(join(out, 'sitemap.xml'), sitemap(site))
          writeFileSync(
            join(out, 'robots.txt'),
            `User-agent: *\nAllow: /\n\nSitemap: ${site.SITE}/sitemap.xml\n`,
          )
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      },
    },
  }
}
