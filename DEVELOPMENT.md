# Development

The app is built with Vue 3, Vite, Pinia and PouchDB. [How it is built](docs/en/architecture.md) explains the whole, and [.agent/AGENTS.md](.agent/AGENTS.md) has the rules for changes.

## Where to find what

| What | Where |
| --- | --- |
| Documentation for users, in English and German | `docs/`, its screenshots in `src/assets/docs/` |
| What is new, one file per change | `src/changelog/` |
| Sample entries | `public/demo/` |
| Setup for self-hosting | `self-host/`, packed by `scripts/self-host.mjs` |
| Privacy policy and disclaimer | `src/data/` |
| Encryption | `src/services/entryCrypto.ts`, `src/services/pageCrypto.ts` |
| Format of backup files | `src/services/backup.ts` |
| Book export, Markdown export and import | `src/services/book.ts`, `markdown.ts` and `markdownImport.ts` |
| Collections | `src/types/page.ts` |

The product page at www.gedankenbuch.app has a repository of its own.

## Publish a version

gedankenbuch.app updates with every change on `main`. Self-hosted diaries get a version when the owner starts **Actions → Release → Run workflow** on GitHub. The version number is the time of the newest commit.

## Sync with a test server

To fill in the sync server during development, create a file `.env`:

```bash
VITE_REMOTE_DB_URL=https://couchdb.example.com/diary
VITE_REMOTE_DB_USERNAME=your-username
VITE_REMOTE_DB_PASSWORD=your-password
```

Never build a public copy with it, because the password would be part of the files.
