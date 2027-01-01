# Gedankenbuch

A private diary for writing and looking back. It works offline in the browser or as an installed app, and syncs only with a server you choose, end-to-end encrypted if you like.

- **[What it does](https://www.gedankenbuch.app)**: the product page, with pictures
- **[How to use it](https://gedankenbuch.app/docs)**: the documentation, including sync, encryption and Immich
- **[What is planned](docs/en/roadmap.md)**: the roadmap
- **[Key decisions](docs/en/decisions.md)**: what the app leaves out, and why
- **[What has changed](src/changelog/)**: one file per change, shown in the app under Settings → System

The rest of this page is for working on the code. The app is built with **Vue 3**, **Vite**, **Pinia** and **PouchDB**.

## Getting Started

```bash
npm install
npm run dev
```

Visit http://localhost:5173 to view the app.

### Self-Hosting

`self-host/compose.yaml` runs the diary and a CouchDB behind one address, as described in [docs/en/self-hosting.md](docs/en/self-hosting.md). No Docker image is published: `npm run build` puts two archives into `dist/self-host`, one with the compose file and its scripts and one with the built app, and the stock Caddy container downloads the second from the live site (`APP_ARCHIVE`), at the first start and with `docker compose exec web update`. The headers in `public/_headers` are part of the archive, so they apply there too. Once a day, the container also fetches `self-host/version.json` from the live site (off with `UPDATE_CHECK=off`), and `src/selfHost.ts` shows a green dot if that version is newer.

### Environment Variables
Create a `.env` file in the root:
```bash
VITE_REMOTE_DB_URL=https://your-remote-couchdb.example.com/gedankenbuch-entries
VITE_REMOTE_DB_USERNAME=your-username
VITE_REMOTE_DB_PASSWORD=your-password
```

## Maintenance

```bash
npm run lint       # format & lint code
npm run test:unit  # run unit tests
npm run build      # production build
```

Changes that a user can notice are listed in `src/changelog/`, one file per pull request. The version number comes from the newest commit and needs no upkeep.

To publish a version for self-hosted diaries, run the workflow **Release** on GitHub (**Actions → Release → Run workflow**). It tests and builds the newest commit, and attaches the archive, `version.json`, the compose file and `env.example` to a release that lists the changes since the last one (`scripts/release-notes.mjs`).

The product page and the legal notice are a site of their own at www.gedankenbuch.app, with a separate repository. Their addresses are in `src/data/site.ts`. Newcomers to gedankenbuch.app without a diary are sent there first (`src/router/productSite.ts`), and `public/_redirects` leads the page's old addresses there. All other copies of the app only link to it and never send anyone away. Links from there open the app with `?start`, which keeps it from sending people back, `lang` for the language and `samples` for sample entries (`useProductLink.ts`).

The sample entries are in `public/demo/`. Their photos and those in the screenshots are in the public domain (CC0): `fjord` by fortuneblues, `lake` by pitchanok, `clouds` by Rosan Harmens, `crossing` by Ryan McGilchrist, `coffee` by Brodie Vissers and `waterfall` by Jared Erondu.

The privacy policy (`/privacy`) has its texts in `src/data/privacyPolicy.ts`; keep them true when the app stores something new or contacts another service. The disclaimer (`/disclaimer`) has its texts in `src/data/disclaimer.ts`; German law does not allow excluding all liability, so keep the exceptions listed there. Its gist has to be confirmed once before the diary opens (`useFirstUseNotice.ts`), or after five entries of one's own when someone only tries it out (`useTrial.ts`). Devices that sync the diary take the confirmation over (`settings/notice`); raise `NOTICE_VERSION` when that changes in substance.

The documentation for users (`/docs`) is written in Markdown: one file per page in `docs/en/` and `docs/de/`, sorted into usage, setup and concepts in `src/data/docs.ts`. Its screenshots are in `src/assets/docs/`, in both languages; take new ones when the views they show change. The build turns the files into HTML (`scripts/docs.ts`). Start each with a `# ` heading and a short introduction, and link to other pages by file name, such as `sync.md#add-another-device`; a test checks the links.

The emoji names in `src/data/emojis.json` are generated from [emojibase-data](https://emojibase.dev) (MIT); see `scripts/build-emoji-data.mjs` for how to update them.

The credits are a page of the documentation (`/docs/credits`, also linked in Settings → System) and end with the libraries and their licenses. The build writes that list (`licenses.json`), so new libraries appear by themselves; the dev server doesn't have it. Pictures, fonts, icons and data by others belong in `docs/en/credits.md` and `docs/de/credits.md`.

## Ideas and To-dos

Ideas and to-dos are [GitHub issues](../../issues). The labels say where each one stands: `to do` is decided, `needs decision` waits for an answer, `idea` is undecided and `later` is the long list. `roadmap` marks what the public [roadmap](docs/en/roadmap.md) mentions. Decisions against something are explained under [Key decisions](docs/en/decisions.md).

## Contributing

Bug reports and ideas are welcome as [issues](../../issues). [CONTRIBUTING.md](CONTRIBUTING.md) explains what to know before you write one, and how to report a security problem.

## Where Formats Are Described

- **Encryption**: [what it protects and how](docs/en/encryption.md) in the documentation, the code in `src/services/entryCrypto.ts` and `src/services/pageCrypto.ts`
- **Backup files** (`.gdbackup`): `src/services/backup.ts`, and `src/stores/backup.ts` for backups into a folder
- **Book export** (EPUB and web pages): `src/services/book.ts`
- **Collections**: `src/types/page.ts`
- **Synced devices**: `src/stores/devices.ts`

## License

Copyright (C) 2025-2026 Stefan Riß

Gedankenbuch is free software under the [GNU Affero General Public License, version 3](LICENSE) (`AGPL-3.0-only`). You may use, host, change and pass it on. If you pass on a changed version or offer it over a network, you have to make its source code available under the same license.

The name “Gedankenbuch” and the logo (the circle with the feather) are not covered by this license. You may keep them when you run or pass on the app unchanged. Give a changed version that you publish a name and a logo of its own.

Fonts, pictures, icons and libraries by others keep their own licenses, listed in the [credits](docs/en/credits.md).
