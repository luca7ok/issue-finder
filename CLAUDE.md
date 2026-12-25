# issue-finder

Static web app that shows one random, easy-to-start open-source issue at a time. SPEC.md defines the behaviour, PLAN.md the milestones.

## Commands

Milestone 1 creates these:

- `npm ci`: install
- `npm run dev`: run locally
- `npm test`: tests
- `npm run lint`: ESLint
- `npm run typecheck`: `tsc`
- `npm run build`: production build
- `npm run check`: lint, type check, tests and build

Added later: `verify:projects` (milestone 2), `collect` (3), `sample` (4). They call GitHub and need `GITHUB_TOKEN` in the environment.

## Workflow

- Work on one milestone at a time. Stop when its check passes and report the result.
- Run `npm run check` before calling anything done.
- Tick items in PLAN.md only once they are verified.
- If behaviour needs to change, ask first, then update SPEC.md with the code.
- Don't build anything listed under "Not in version 1" in SPEC.md.

## Code rules

- TypeScript strict mode. No `any`, and no lint or type errors silenced to pass a check.
- No code comments.
- No UI framework. Ask before adding a runtime dependency.
- The collector and the site share the same types and taken rules. Never duplicate them.
- Keep filters, ranking and random pick as pure functions, with time and randomness passed in.
- Tests never call the network. Use recorded responses.
- Validate data from GitHub, `localStorage` and imported files before using it.
- Issue titles and excerpts are untrusted. Render them with `textContent`, never `innerHTML`.
- Never put a token in the site, the repository or the logs.
