import { monthsBefore } from '../src/shared/date.ts';
import type { Issue } from '../src/shared/issue.ts';
import { MAX_AGE_MONTHS, selectIssues } from '../src/shared/pool.ts';
import type { Project } from '../src/shared/project.ts';
import { fetchCandidates, RateLimitError, type GitHubOptions } from './github.ts';

interface Options extends GitHubOptions {
  now: Date;
  onProgress?: (repo: string) => void;
}

interface Collection {
  issues: Issue[];
  failures: string[];
}

const CONCURRENCY = 8;

async function collectProject(project: Project, since: Date, options: Options): Promise<Collection> {
  try {
    const candidates = await fetchCandidates(project.repo, since, options);
    return { issues: selectIssues(project, candidates, options.now), failures: [] };
  } catch (error) {
    if (error instanceof RateLimitError) throw error;

    const problem = error instanceof Error ? error.message : String(error);
    return { issues: [], failures: [`${project.repo}: ${problem}`] };
  }
}

export async function collectIssues(projects: Project[], options: Options): Promise<Collection> {
  const since = monthsBefore(options.now, MAX_AGE_MONTHS);
  const results = projects.map((): Collection => ({ issues: [], failures: [] }));
  const queue = projects.entries();

  const work = async () => {
    for (const [index, project] of queue) {
      results[index] = await collectProject(project, since, options);
      options.onProgress?.(project.repo);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, work));

  const issues = results.flatMap((result) => result.issues);
  const failures = results.flatMap((result) => result.failures);

  if (failures.length * 2 > projects.length) {
    const summary = `${String(failures.length)} of ${String(projects.length)} projects failed`;
    throw new Error(`${summary}:\n${failures.join('\n')}`);
  }

  return { issues, failures };
}
