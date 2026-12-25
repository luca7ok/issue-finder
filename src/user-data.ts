import { parseIssue, type Issue } from './shared/issue.ts';
import { isDateString, isRecord } from './shared/validate.ts';

const LISTS = ['saved', 'trying', 'solved', 'tried', 'taken'] as const;

type List = (typeof LISTS)[number];

interface ListedIssue {
  list: List;
  issue: Issue;
}

interface Skip {
  url: string;
  skippedAt: string;
}

export interface UserData {
  listed: ListedIssue[];
  skipped: Skip[];
}

export const EMPTY_USER_DATA: UserData = { listed: [], skipped: [] };

const STORAGE_KEY = 'issue-finder';
const SKIP_DAYS = 14;
const DAY_MS = 86_400_000;

function isList(value: unknown): value is List {
  return LISTS.some((list) => list === value);
}

function parseListedIssue(value: unknown, index: number): ListedIssue {
  if (!isRecord(value) || !isList(value.list)) {
    throw new Error(`Listed issue ${String(index + 1)} has no valid list`);
  }

  return { list: value.list, issue: parseIssue(value.issue, index) };
}

function parseSkip(value: unknown, index: number): Skip {
  if (!isRecord(value) || typeof value.url !== 'string' || !isDateString(value.skippedAt)) {
    throw new Error(`Skipped issue ${String(index + 1)} is not valid`);
  }

  return { url: value.url, skippedAt: value.skippedAt };
}

function parseUserData(value: unknown): UserData {
  if (!isRecord(value) || !Array.isArray(value.listed) || !Array.isArray(value.skipped)) {
    throw new Error('The stored data must have listed and skipped issues');
  }

  return { listed: value.listed.map(parseListedIssue), skipped: value.skipped.map(parseSkip) };
}

export function loadUserData(storage: Pick<Storage, 'getItem'>): UserData {
  const stored = storage.getItem(STORAGE_KEY);
  return stored === null ? EMPTY_USER_DATA : parseUserData(JSON.parse(stored));
}

export function storeUserData(storage: Pick<Storage, 'setItem'>, data: UserData): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function listIssue(data: UserData, issue: Issue, list: List): UserData {
  const others = data.listed.filter((entry) => entry.issue.url !== issue.url);
  return { ...data, listed: [...others, { list, issue }] };
}

function isActive(skip: Skip, now: Date): boolean {
  return now.getTime() - Date.parse(skip.skippedAt) < SKIP_DAYS * DAY_MS;
}

export function skipIssue(data: UserData, issue: Issue, now: Date): UserData {
  const others = data.skipped.filter((skip) => skip.url !== issue.url && isActive(skip, now));
  return { ...data, skipped: [...others, { url: issue.url, skippedAt: now.toISOString() }] };
}

export function availableIssues(issues: Issue[], data: UserData, now: Date): Issue[] {
  const hidden = new Set([
    ...data.listed.map((entry) => entry.issue.url),
    ...data.skipped.filter((skip) => isActive(skip, now)).map((skip) => skip.url),
  ]);

  return issues.filter((issue) => !hidden.has(issue.url));
}
