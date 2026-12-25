# Plan

Work on one milestone at a time, in order. A milestone is done only when its check passes. SPEC.md defines the behaviour.

## 1. Project skeleton

- [x] Vite and TypeScript in strict mode, with a placeholder page
- [x] Vitest with one real test, ESLint and type checking
- [x] `npm run check` runs lint, type check, tests and build
- [x] GitHub Actions workflow that runs `npm run check` on every push

**Check:** `npm run check` passes from a clean `npm ci`, locally and in GitHub Actions. The Actions half needs a GitHub repository.

## 2. Project list

- [ ] Shared `Project` type and validation
- [ ] `projects.json` with 100-150 projects
- [ ] `npm run verify:projects`, which checks every project against GitHub

**Check:** the script confirms that every project exists, is active, isn't archived, uses an allowed language and isn't on the exclude list. Luca reviews the list.

## 3. Issue collector

- [ ] Shared `Issue` type and validation
- [ ] Taken rules, filters, ranking and the limit of 10 per project, as pure functions
- [ ] `npm run collect`, which writes `issues.json`
- [ ] One failing project is reported and doesn't stop the run. If most fail, the run fails and writes nothing

**Check:** tests cover every row of the taken table, each filter limit and the ranking order. A real run writes a valid `issues.json` with at most 10 issues per project.

## 4. Quality gate

- [ ] `npm run sample`, which prints 25 random tagged and 25 random untagged issues with links

**Check:** Luca reviews both groups. At least 18 of 25 in each must be simple and free. If a group fails, adjust the rules, update SPEC.md and sample again. Don't start milestone 5 before this passes.

## 5. Main page

- [ ] Card, filters and last-refreshed time
- [ ] Random pick by company, then project, then issue
- [ ] Save and Skip, stored in `localStorage`
- [ ] Empty and failed-to-load states

**Check:** tests cover the pick, the filters, and a skipped issue returning after 14 days. In a browser, Save and Skip each show another issue, and neither issue returns after a reload.

## 6. Try it

- [ ] Live check that reuses the taken rules from milestone 3
- [ ] Taken, stale PR warning and could-not-check messages

**Check:** tests with recorded GitHub responses cover free, taken, stale PR, rate-limited and offline. In a browser, one real free issue moves to Trying and one real taken issue is refused.

## 7. My issues

- [ ] Five lists, with moving between them
- [ ] Export and import

**Check:** lists survive a reload. Export, clear, then import restores the same data. Importing an invalid file changes nothing.

## 8. Publish

- [ ] Workflow that collects, builds and deploys to GitHub Pages every 6 hours, on push to `main` and on demand
- [ ] A failed collection leaves the published site as it was

**Check:** the public URL works for all three buttons and both pages, and a scheduled run updates the last-refreshed time.
