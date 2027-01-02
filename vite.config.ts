import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'
import { completeLicenses, LICENSES_FILE } from './scripts/licenses'
import { newestChanges } from './scripts/changelog'
import { docsPages } from './scripts/docs'
import { STATIC_PAGES, staticPages } from './scripts/static-pages'
// import vueDevTools from 'vite-plugin-vue-devtools'

/**
 * The version is the time of the newest commit, in UTC: 2026.12.26.1436. So it
 * moves with every merge without anyone raising it. Cloudflare builds from a
 * shallow clone, which has that commit but not the history to count.
 */
function readAppVersion(): string {
  const format = '%Y.%m.%d.%H%M'
  try {
    return execSync(`git log -1 --format="%cd (%h)" --date="format-local:${format}"`, {
      env: { ...process.env, TZ: 'UTC' },
    })
      .toString()
      .trim()
  } catch {
    // Not a git checkout, e.g. a downloaded source archive
    return 'dev'
  }
}

const appVersion = readAppVersion()

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  plugins: [
    vue(),
    // vueDevTools(),
    tailwindcss(),
    completeLicenses(),
    docsPages(),
    staticPages(),
    {
      // The number of this version and what is new in it. Open apps read
      // version.json of their own server when there is an update, self-hosted
      // servers look at the other one for the newest version.
      name: 'version-file',
      generateBundle() {
        const source = JSON.stringify({ version: appVersion, changelog: newestChanges() })
        for (const fileName of ['version.json', 'self-host/version.json'])
          this.emitFile({ type: 'asset', fileName, source })
      },
    },
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'favicon.svg'],
      devOptions: {
        enabled: true,
      },
      workbox: {
        // Receives what other apps share, see share_target below, and shows the reminders
        importScripts: ['share-target-sw.js', 'reminders-sw.js'],
        // These addresses are downloads, which the server sends. Otherwise the app would open instead.
        navigateFallbackDenylist: [/^\/self-host\//],
        // The credits page shows the licenses offline too
        // and the logo and the handwriting of the name are there in the menus and on the lock screen
        globPatterns: [
          '**/*.{js,css,html}',
          'assets/logo*.svg',
          'assets/qwitcher-grypen-latin-400-*.woff2',
          // The fonts to choose from: the letters of western European languages, in the
          // styles that entries and menus use. Together they are about 420 KB.
          'assets/IBMPlex{Sans,Serif}-{Thin,Light,Regular,Medium,SemiBold,Bold}-Latin1-*.woff2',
          'assets/IBMPlex{Sans,Serif}-{Italic,SemiBoldItalic,BoldItalic}-Latin1-*.woff2',
          'assets/IBMPlexMono-{Regular,Italic,SemiBold}-Latin1-*.woff2',
          LICENSES_FILE,
        ],
        // Only for the first visit: the app shows these pages itself
        globIgnores: ['**/node_modules/**/*', ...STATIC_PAGES, 'theme.js'],
        // Other letters and styles are kept once they have been shown
        runtimeCaching: [
          {
            urlPattern: /\/assets\/IBMPlex[^/]*\.woff2$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts',
              expiration: { maxEntries: 60 },
            },
          },
        ],
      },
      manifest: {
        name: 'Gedankenbuch',
        short_name: 'Gedankenbuch',
        description: 'Lightweight, beautiful, offline-first journaling app',
        theme_color: '#222222',
        display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
        // Puts the installed app in the share menu of other apps. A POST, so
        // the shared content is not in an address that the server could see.
        share_target: {
          action: '/share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
            files: [{ name: 'files', accept: ['image/*', 'audio/*'] }],
          },
        },
        icons: [
          {
            src: 'web-app-manifest-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'web-app-manifest-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            // Smaller logo, for systems that cut icons into a circle or other shape
            src: 'web-app-manifest-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // https://stackoverflow.com/questions/77061323/error-pouchdb-on-vite-referenceerror-global-is-not-defined
  optimizeDeps: {
    rolldownOptions: {
      transform: {
        define: {
          global: 'window',
        },
      },
    },
  },
  server: {
    port: 5174,
  },
  build: {
    target: 'es2022',
    license: { fileName: LICENSES_FILE },
  },
})
