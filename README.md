# Gedankenbuch

A private diary for writing and looking back. It works offline in the browser or as an installed app, and syncs only with a server you choose, end-to-end encrypted.

**[See what it does](https://www.gedankenbuch.app)** · **[Open the diary](https://gedankenbuch.app)**

## Documentation

Read it [in the app](https://gedankenbuch.app/docs), or here on GitHub, in English or [in German](docs/de/):

- [Getting started](docs/en/getting-started.md)
- [Host it yourself](docs/en/self-hosting.md)
- [Sync between devices](docs/en/sync.md)
- [What encryption protects](docs/en/encryption.md)
- [How it is built](docs/en/architecture.md)
- [Key decisions](docs/en/decisions.md) and [roadmap](docs/en/roadmap.md)
- [All pages](docs/en/)

## Work on the code

You need Node.js 22.

```bash
npm install
npm run dev        # opens at http://localhost:5174
```

Before you commit:

```bash
npm run lint
npm run test:unit
npm run build
```

[DEVELOPMENT.md](DEVELOPMENT.md) says where to find what. To report a bug or suggest something, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Copyright (C) 2025-2026 Stefan Riß

Gedankenbuch is free software under the [GNU Affero General Public License, version 3](LICENSE) (`AGPL-3.0-only`). If you pass on a changed version or offer it over a network, you have to make its source code available under the same license.

The name “Gedankenbuch” and the logo are not covered by this license. You may keep them when you run or pass on the app unchanged. Give a changed version that you publish a name and a logo of its own.

Fonts, pictures, icons and libraries by others keep their own licenses, listed in the [credits](docs/en/credits.md).
