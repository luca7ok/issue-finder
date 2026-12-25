import { issueUrl, type Issue } from '../src/shared/issue.ts';

export function issue(changes: Partial<Issue> = {}): Issue {
  const { repo = 'curl/curl', number = 1 } = changes;

  return {
    company: 'curl',
    repo,
    language: 'C',
    number,
    title: 'Fix a typo',
    url: issueUrl(repo, number),
    createdAt: '2026-12-01T00:00:00Z',
    comments: 0,
    beginner: false,
    excerpt: '',
    ...changes,
  };
}
