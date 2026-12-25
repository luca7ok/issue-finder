import { readFile } from 'node:fs/promises';
import { parseProjects } from '../src/shared/project.ts';
import { verifyProjects } from './verify.ts';

const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.error('Set GITHUB_TOKEN first.');
  process.exit(1);
}

const file = new URL('../projects.json', import.meta.url);
const projects = parseProjects(JSON.parse(await readFile(file, 'utf8')));
const problems = await verifyProjects(projects, { fetch, token, now: new Date() });

for (const problem of problems) console.error(problem);
console.log(`Checked ${String(projects.length)} projects, ${String(problems.length)} problems.`);
process.exitCode = problems.length > 0 ? 1 : 0;
