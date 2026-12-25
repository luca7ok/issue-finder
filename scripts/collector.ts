import { monthsBefore } from '../src/shared/date.ts';
import type { Issue } from '../src/shared/issue.ts';
import { MAX_AGE_MONTHS, selectIssues } from '../src/shared/pool.ts';
import type { Project } from '../src/shared/project.ts';
import { fetchCandidates, type GitHubOptions } from './github.ts';

interface Options extends GitHubOptions {
  now: Date;
}

interface Collection {
  issues: Issue[];
  failures: string[];
}

const BATCH_SIZE = 4;

export async function collectIssues(projects: Project[], options: Options): Promise<Collection> {
  const since = monthsBefore(options.now, MAX_AGE_MONTHS);
  const issues: Issue[] = [];
  const failures: string[] = [];

  for (let start = 0; start < projects.length; start += BATCH_SIZE) {
    const batch = projects.slice(start, start + BATCH_SIZE).map(async (project) => {
      try {
        const candidates = await fetchCandidates(project.repo, since, options);
        return { issues: selectIssues(project, candidates, options.now) };
      } catch (error) {
        const problem = error instanceof Error ? error.message : String(error);
        return { failure: `${project.repo}: ${problem}` };
      }
    });

    for (const result of await Promise.all(batch)) {
      if (result.issues) issues.push(...result.issues);
      else failures.push(result.failure);
    }
  }

  if (failures.length * 2 > projects.length) {
    const summary = `${String(failures.length)} of ${String(projects.length)} projects failed`;
    throw new Error(`${summary}:\n${failures.join('\n')}`);
  }

  return { issues, failures };
}
