import { parseProject, type Project } from './project.ts';
import { isCount, isDateString, isRecord } from './validate.ts';

export interface Issue extends Project {
  number: number;
  title: string;
  url: string;
  createdAt: string;
  comments: number;
  beginner: boolean;
  excerpt: string;
}

export interface IssuePool {
  collectedAt: string;
  issues: Issue[];
}

export function issueUrl(repo: string, number: number): string {
  return `https://github.com/${repo}/issues/${String(number)}`;
}

export function parseIssue(value: unknown, index: number): Issue {
  const fail = (problem: string): never => {
    throw new Error(`Issue ${String(index + 1)}: ${problem}`);
  };

  if (!isRecord(value)) return fail('must be an object');

  const { number, title, url, createdAt, comments, beginner, excerpt, ...rest } = value;
  const project = parseProject(rest, index);

  if (!isCount(number) || number === 0) return fail('number must be a positive whole number');
  if (typeof title !== 'string' || title.trim() === '') return fail('title is missing');
  if (url !== issueUrl(project.repo, number)) return fail('url does not match the issue');
  if (!isDateString(createdAt)) return fail('createdAt must be a date');
  if (!isCount(comments)) return fail('comments must be a count');
  if (typeof beginner !== 'boolean') return fail('beginner must be true or false');
  if (typeof excerpt !== 'string') return fail('excerpt is missing');

  return { ...project, number, title, url, createdAt, comments, beginner, excerpt };
}

export function parseIssuePool(value: unknown): IssuePool {
  if (!isRecord(value)) throw new Error('The issue pool must be an object');

  const { collectedAt, issues } = value;
  if (!isDateString(collectedAt)) throw new Error('collectedAt must be a date');
  if (!Array.isArray(issues)) throw new Error('issues must be a list');

  return { collectedAt, issues: issues.map(parseIssue) };
}
