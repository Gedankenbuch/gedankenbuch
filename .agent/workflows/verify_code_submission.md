---
description: Run required checks before submission
---
1. Run linting
```bash
npm run lint
```

2. Run unit tests
```bash
CI=1 npm run test:unit
```

3. Run build
```bash
npm run build
```

4. Review and Update Documentation
Check if the pages in `docs/en/` and `docs/de/` need updates reflecting your changes, and which GitHub issue the change finishes (`Closes #<number>`).

5. Check Git Status
Check which files are modified.
```bash
git status
```

6. (Conditional) Run Browser Tests if UX is modified
If the changes involve UX/UI modifications, you must run browser tests.
Start the test browser with this command:
```bash
google-chrome --remote-debugging-port=9222 --no-first-run --no-default-browser-check &
```
After starting the browser, use the agent's browser tools to verify the changes.

7. Selective Stage and Commit
**CRITICAL**: Only stage files related to the specific feature you are implementing.
If you have modified multiple unrelated files, use `git add -p` or stage specific files `git add <file>`.
Do NOT indiscriminately use `git add .` if there are unrelated changes.

```bash
# Example: Stage specific files
git add src/components/MyNewFeature.vue src/components/__tests__/MyNewFeature.spec.ts

# Example: Interactive staging (for partial file changes)
git add -p src/components/ExistingFile.vue
```

8. Commit
```bash
git commit -m "feat: description of specific feature"
```
