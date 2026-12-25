import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { parseIssuePool } from '../src/shared/issue.ts';
import { parseProjects } from '../src/shared/project.ts';
import { collectIssues } from './collector.ts';

const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.error('Set GITHUB_TOKEN first.');
  process.exit(1);
}

const file = new URL('../projects.json', import.meta.url);
const projects = parseProjects(JSON.parse(await readFile(file, 'utf8')));
const now = new Date();
let finished = 0;
const { issues, failures } = await collectIssues(projects, {
  fetch,
  token,
  now,
  wait: setTimeout,
  onProgress: (repo) => {
    finished += 1;
    console.log(`${String(finished)}/${String(projects.length)} ${repo}`);
  },
});

const pool = parseIssuePool({ collectedAt: now.toISOString(), issues });
const output = new URL('../public/issues.json', import.meta.url);
const draft = new URL('../issues.json.tmp', import.meta.url);
await mkdir(new URL('.', output), { recursive: true });
await writeFile(draft, `${JSON.stringify(pool)}\n`);
await rename(draft, output);

for (const failure of failures) console.error(failure);
console.log(
  `Wrote ${String(issues.length)} issues from ${String(projects.length - failures.length)} of ${String(projects.length)} projects.`,
);
