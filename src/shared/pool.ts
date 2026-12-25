import { monthsBefore } from './date.ts';
import { issueUrl, type Issue } from './issue.ts';
import type { Project } from './project.ts';
import { takenStatus, type IssueActivity } from './taken.ts';

export interface Candidate extends IssueActivity {
  number: number;
  title: string;
  body: string;
  createdAt: string;
  comments: number;
  labels: string[];
}

export const MAX_AGE_MONTHS = 6;
const MAX_COMMENTS = 5;
const PER_PROJECT = 10;
const EXCERPT_LENGTH = 240;

const BEGINNER_LABEL =
  /\b(good first (issue|bug|contribution)|help wanted|beginners?|first timers only|contributions? welcome|easy)\b/;

export function isBeginnerLabel(label: string): boolean {
  return BEGINNER_LABEL.test(label.toLowerCase().replace(/[^a-z0-9]+/g, ' '));
}

function excerptOf(body: string): string {
  const text = body.replace(/\s+/g, ' ').trim();
  if (text.length <= EXCERPT_LENGTH) return text;

  const characters = Array.from(text).slice(0, EXCERPT_LENGTH - 1);
  return `${characters.join('')}…`;
}

export function selectIssues(project: Project, candidates: Candidate[], now: Date): Issue[] {
  const oldest = monthsBefore(now, MAX_AGE_MONTHS).getTime();

  return candidates
    .filter(
      (candidate) =>
        Date.parse(candidate.createdAt) >= oldest &&
        candidate.comments <= MAX_COMMENTS &&
        !takenStatus(candidate, now).taken,
    )
    .map((candidate) => ({
      ...project,
      number: candidate.number,
      title: candidate.title,
      url: issueUrl(project.repo, candidate.number),
      createdAt: candidate.createdAt,
      comments: candidate.comments,
      beginner: candidate.labels.some(isBeginnerLabel),
      excerpt: excerptOf(candidate.body),
    }))
    .sort(
      (a, b) =>
        Number(b.beginner) - Number(a.beginner) ||
        Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
        a.comments - b.comments,
    )
    .slice(0, PER_PROJECT);
}
