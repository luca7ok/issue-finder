import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { parseIssuePool } from '../src/shared/issue.ts';
import { formatSample, sampleIssues } from './sampler.ts';

const file = new URL('../public/issues.json', import.meta.url);

if (!existsSync(file)) {
  console.error('Run npm run collect first.');
  process.exit(1);
}

const { collectedAt, issues } = parseIssuePool(JSON.parse(await readFile(file, 'utf8')));

console.log(`Collected at ${collectedAt}\n`);
console.log(formatSample(sampleIssues(issues, Math.random)));
