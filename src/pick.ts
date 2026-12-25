import type { Issue } from './shared/issue.ts';
import type { Project } from './shared/project.ts';

export interface Filters {
  company: string;
  repo: string;
  language: string;
  beginner: boolean;
}

export const NO_FILTERS: Filters = { company: '', repo: '', language: '', beginner: false };

function matchesProject(project: Project, filters: Filters): boolean {
  return (
    (filters.company === '' || project.company === filters.company) &&
    (filters.repo === '' || project.repo === filters.repo) &&
    (filters.language === '' || project.language === filters.language)
  );
}

export function matchesFilters(issue: Issue, filters: Filters): boolean {
  return matchesProject(issue, filters) && (!filters.beginner || issue.beginner);
}

export function projectOptions(projects: Project[], filters: Filters): string[] {
  return projects
    .filter((project) => matchesProject(project, { ...filters, repo: '' }))
    .map((project) => project.repo)
    .sort((a, b) => a.localeCompare(b, 'en'));
}

function pickOne<T>(items: Iterable<T>, random: () => number): T | undefined {
  const list = [...new Set(items)];
  return list.length === 0 ? undefined : list[Math.floor(random() * list.length)];
}

export function pickIssue(issues: Issue[], random: () => number): Issue | undefined {
  const company = pickOne(issues.map((issue) => issue.company), random);
  const inCompany = issues.filter((issue) => issue.company === company);
  const repo = pickOne(inCompany.map((issue) => issue.repo), random);

  return pickOne(inCompany.filter((issue) => issue.repo === repo), random);
}
