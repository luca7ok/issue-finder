# issue-finder: specification

A minimalist web app on GitHub Pages. It shows one random, easy-to-start open-source issue at a time from well-known companies' projects, and keeps track of what you did with each one.

It is a personal tool on a public URL, used from one browser.

## 1. Version 1 scope

- 100-150 hand-reviewed projects from big, medium and small companies, plus other software that welcomes contributions
- Projects whose main language is C++, C, Python or Java
- Issues with or without a beginner tag
- One random issue at a time, with filters by company, project and language, and a toggle for beginner-tagged issues only
- Try it, Save and Skip
- Five personal lists, with export and import
- Automatic issue refresh every 6 hours

## 2. Pages

### Main page

The card shows:
- Title, company and project
- Language and age
- Whether it has a beginner tag
- Short excerpt
- **Open on GitHub** link
- Contribution guide link, where one exists

| Button | What happens |
|---|---|
| **Try it** | Runs the live check. If the issue is free, moves it to Trying. If it is taken, says why and shows another issue |
| **Save** | Moves it to Saved and shows another issue |
| **Skip** | Hides it for 14 days and shows another issue |

**Random pick:** company first, then project, then issue, each with equal chance among those matching the filters. This way smaller companies show up as often as giants. Skipped issues and issues already in a list are left out.

If nothing matches, the page says so and offers to clear the filters.

### My issues

| List | Meaning |
|---|---|
| **Saved** | Keep for later |
| **Trying** | Working on it now |
| **Solved** | You solved it |
| **Tried** | You tried and gave up |
| **Taken** | Someone else solved it first |

An issue is in one list at a time and can be moved to any other list by hand. A listed issue stays visible after it leaves the pool, so its details are stored with the list.

## 3. How it works

There is no server and no database.

```
projects.json      reviewed by hand, kept in the repository
GitHub Action      every 6 hours: projects.json -> issues.json -> deploy
GitHub Pages site  reads both files, shows one random issue
Your browser       stores your lists and skips
Live check         asks GitHub when you press Try it
```

### Projects

`projects.json` holds the company, repository, main language and contribution guide link for each project. A project is included if it:
- exists, is not archived and is active
- has C++, C, Python or Java as its main language
- accepts pull requests from outsiders, judged when it is added

Excluded, because they mostly don't accept outside PRs: `microsoft/playwright`, `openai/openai-python`, `openai/openai-agents-python`, `cloudflare/workers-sdk`.

### Issue pool

An issue gets in if it is:
- open and unassigned
- opened within the last 6 months
- at 5 comments or fewer
- not taken, as defined below

At most 10 issues are kept per project. When more qualify, they are ranked by:
1. Beginner tag first, such as "good first issue" or "help wanted"
2. Newer first
3. Fewer comments first

Ranking only decides which issues enter the pool. The pick from the pool is random.

These numbers are starting values. The quality review in PLAN.md may change them.

### When an issue is taken

| Situation | Result |
|---|---|
| Closed or assigned | Taken |
| Mentioned in a merged PR | Taken |
| Mentioned in an open PR active in the last 30 days | Taken |
| Mentioned in an open PR with no activity for 30 days | Free, with a warning |
| Mentioned only in closed, unmerged PRs | Free |

The collector and the live check use the same rules.

### Live check

It runs only when you press **Try it**, from the browser and without signing in. If GitHub can't be reached or its rate limit is hit, the card says the issue could not be checked and offers to retry or continue anyway.

### Your data

Lists and skips are stored in the browser's `localStorage`. Export downloads them as a JSON file. Import validates the file, then replaces the current data after confirmation. An invalid file changes nothing.

## 4. Stack

- TypeScript throughout, with Vite and no UI framework
- Vitest, ESLint and `tsc`
- GitHub Actions and GitHub Pages

## 5. Not in version 1

- 500-1000 projects
- Automatic project discovery, or scoring of how often outsider PRs are merged
- Live checks on every card or on your lists
- Automatic Taken suggestions
- Detecting issue type, such as docs or small bugs
- Accounts, logins or syncing between devices
- AI scoring of issues
- Statistics

## 6. Risks

| Risk | What we do about it |
|---|---|
| Untagged issues may not really be simple | Review tagged and untagged samples separately before building the pages |
| Easy issues get taken quickly | Refresh every 6 hours and check live on Try it |
| Someone claimed the issue only in a comment | Not detected in version 1. Read the comments before starting |
| A project has its own rules, such as asking to be assigned first | Link its contribution guide on the card |
| GitHub pauses scheduled Actions after 60 days without repository activity | Re-enable the workflow by hand. The site shows when its data was last refreshed |
