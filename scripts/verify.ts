import type { Project } from '../src/shared/project.ts';

interface Repository {
  full_name: string;
  private: boolean;
  archived: boolean;
  disabled: boolean;
  has_issues: boolean;
  language: string | null;
  pushed_at: string;
}

interface Options {
  fetch: typeof fetch;
  token: string;
  now: Date;
}

const ACTIVE_MONTHS = 6;
const TIMEOUT_MS = 15_000;
const BATCH_SIZE = 8;

function isRepository(value: unknown): value is Repository {
  if (typeof value !== 'object' || value === null) return false;
  const repo = value as Record<string, unknown>;

  return (
    typeof repo.full_name === 'string' &&
    typeof repo.private === 'boolean' &&
    typeof repo.archived === 'boolean' &&
    typeof repo.disabled === 'boolean' &&
    typeof repo.has_issues === 'boolean' &&
    (typeof repo.language === 'string' || repo.language === null) &&
    typeof repo.pushed_at === 'string' &&
    !Number.isNaN(Date.parse(repo.pushed_at))
  );
}

function monthsBefore(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() - months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0));
  result.setUTCDate(Math.min(date.getUTCDate(), lastDay.getUTCDate()));

  return result;
}

function repositoryProblems(project: Project, repo: Repository, now: Date): string[] {
  const cutoff = monthsBefore(now, ACTIVE_MONTHS);

  const problems: string[] = [];
  if (repo.full_name !== project.repo) problems.push(`now ${repo.full_name}`);
  if (repo.private) problems.push('private');
  if (repo.archived) problems.push('archived');
  if (repo.disabled) problems.push('disabled');
  if (!repo.has_issues) problems.push('issues are turned off');
  if (repo.language !== project.language) {
    problems.push(`main language is ${repo.language ?? 'unknown'}, not ${project.language}`);
  }
  if (Date.parse(repo.pushed_at) < cutoff.getTime()) {
    problems.push(`no push since ${repo.pushed_at.slice(0, 10)}`);
  }

  return problems;
}

async function projectProblems(project: Project, options: Options): Promise<string[]> {
  const response = await options.fetch(`https://api.github.com/repos/${project.repo}`, {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${options.token}`,
      'user-agent': 'issue-finder',
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return [`GitHub answered ${String(response.status)}`];

  const body: unknown = await response.json();
  if (!isRepository(body)) return ['unexpected response from GitHub'];

  const problems = repositoryProblems(project, body, options.now);

  if (project.contributingUrl !== undefined) {
    const guide = await options.fetch(project.contributingUrl, {
      method: 'HEAD',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!guide.ok) problems.push(`contribution guide answered ${String(guide.status)}`);
  }

  return problems;
}

export async function verifyProjects(projects: Project[], options: Options): Promise<string[]> {
  const results: string[] = [];

  for (let start = 0; start < projects.length; start += BATCH_SIZE) {
    const batch = projects.slice(start, start + BATCH_SIZE).map(async (project) => {
      const problems = await projectProblems(project, options).catch((error: unknown) => [
        error instanceof Error ? error.message : String(error),
      ]);
      return problems.map((problem) => `${project.repo}: ${problem}`);
    });
    results.push(...(await Promise.all(batch)).flat());
  }

  return results;
}
