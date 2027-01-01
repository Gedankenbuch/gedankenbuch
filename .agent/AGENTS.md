# Project Guidelines

## Overview

This repository hosts a **Vue 3** diary application that uses **Pinia** for state management and **PouchDB** for local storage.

## Tooling

- Use npm scripts for all tasks.
- Format code with **Prettier** and lint with **ESLint**.
- Add new dependencies using `npm install <package>` so `package.json` and `package-lock.json` stay in sync; do not edit these files manually.

## Required Checks

Before committing, run:

- `npm run lint`
- `CI=1 npm run test:unit`
- `npm run build`

## Implementation Best Practices

### UI/UX Patterns
- **Sticky Elements**: When implementing sticky headers or drawers, verify z-indices against existing sticky elements (e.g., date headers). Use significantly higher z-index (e.g., `z-[100]`) for top-level drawers to ensure visibility.
- **Micro-Interactions**: Use distinct components (like `TeaserImage`) for specific UI parts to encapsulate logic and failover states (e.g., missing images).

### Logic & State
- **Date Handling**: Be explicit about date boundaries. For "historical" features, ensure strictly `< currentYear` comparisons to exclude today.
- **State Caching**: Cache computed lists (like `onThisDayEntries`) in the store to avoid redundant processing on every component mount.
- **Separation of Concerns**: Drawers and Modals should share data sources (Store) but maintain separate visibility controls.

### Reliability
- **Testing**: Ensure database isolation in tests. `db.reset()` must be awaited to ensure a clean state.

## Code Style

- Use **Tailwind CSS** utility classes for styling.
- Prefer the **Composition API** for Vue components.

## Development

Start the development server with:

- `npm run dev`

## Documentation

- `README.md` is short: it links to the product page and the documentation, and says how to start the app. Don't list features there. `DEVELOPMENT.md` is the place for what developers need beyond that, and only if they can't find it in the code.

## Product and Legal Pages

- When a new relevant feature is added, ask the user whether the product page (www.gedankenbuch.app, in a repository of its own) should mention or show it.
- The documentation, the privacy policy and the disclaimer use `PublicPage.vue`, which looks like the product page. The links in the footer of all of them are in `src/data/footer.json`. The product page has a copy: change this one first, then that one.
- When the app stores something new or contacts another service, update `src/data/privacyPolicy.ts` (both languages, and `policyDate`) in the same pull request.

- `docs/en/` and `docs/de/` explain the app to its users. When a change makes a page there wrong or incomplete, update it in both languages in the same pull request. Name buttons and settings exactly as the app does. Pages about usage are short and show screenshots (`src/assets/docs/`), setup pages say whom they are for, and reasons belong under concepts (groups in `src/data/docs.ts`). Keep the table in `encryption.md` in step with `entryCrypto.ts` and the privacy policy. When something on `roadmap.md` is built, remove it there. Only add what the owner has asked for.
- `terms.md` explains the words of the app. When the app gets a new word, or one changes its meaning, explain it there and on the page about it, starting with what it is to the reader and an example. All pages follow this order: first what something is for, then what to do, and rules and exceptions last, each as something the reader sees or does. Questions at the end of a page (“Common questions”) are in the reader's words.

## Wording

This applies to the app and the documentation, in English and German.

- Use active wording and say who does what: “The app couldn't save the entry”, not “The entry could not be saved”.
- Name buttons by what they do: “Back to the diary”, not “Don't lock”.
- Avoid AI catchphrases such as “if not this, then that” or “not X, but Y”.
- German texts say “du”.

## Changelog

- Every pull request that changes something a user can notice adds a file of its own to `src/changelog/`, named `<date>-<topic>.json`, so parallel pull requests don't conflict. Copy the form of an existing file: `date` (the day of writing), and per change a `type` (`new`, `improved` or `fixed`) with one plain sentence in `en` and `de`.
- Don't mention refactorings, tests or dependency updates there.
- The version number is the time of the newest commit (`vite.config.ts`). Don't add a version to `package.json`.

## Ideas and To-dos

- GitHub issues are the only list of ideas and to-dos. Don't start another one in `README.md` or elsewhere.
- Before adding an issue, search the existing ones, closed ones too. Give it one of the labels `to do` (decided), `needs decision`, `idea` (undecided) or `later`, or `bug`.
- Don't build an `idea` or a `later` issue until the owner asks for it.
- Decisions against something are recorded only on the page "Key decisions" (`docs/en/decisions.md`, `docs/de/decisions.md`). Check there before suggesting something. If such a decision has an issue, close it as not planned.
- Every pull request that changes code belongs to an issue. Look for it first and add one if there is none, then write `Closes #<number>` in the description, or `Part of #<number>` if something remains to be done.
- Issues are public. Don't put private details in them, and add something to `docs/*/roadmap.md` and the label `roadmap` only when the owner says so.

## Testing

- Always run unit tests with `CI=1` to avoid watch mode (e.g., `CI=1 npm run test:unit`).
