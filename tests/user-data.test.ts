import { describe, expect, test } from 'vitest';
import {
  availableIssues,
  EMPTY_USER_DATA,
  loadUserData,
  saveIssue,
  skipIssue,
  storeUserData,
} from '../src/user-data.ts';
import { issue } from './issues.ts';

const now = new Date('2026-12-25T12:00:00Z');
const first = issue({ number: 1 });
const second = issue({ number: 2 });

function fakeStorage(initial?: string) {
  let value = initial ?? null;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => {
      value = next;
    },
  };
}

describe('Save', () => {
  test('keeps the full issue in Saved and out of the pick', () => {
    const data = saveIssue(EMPTY_USER_DATA, first);

    expect(data.listed).toEqual([{ list: 'saved', issue: first }]);
    expect(availableIssues([first, second], data, now)).toEqual([second]);
  });

  test('lists an issue only once', () => {
    expect(saveIssue(saveIssue(EMPTY_USER_DATA, first), first).listed).toHaveLength(1);
  });

  test('adds to the issues already listed', () => {
    const data = saveIssue(saveIssue(EMPTY_USER_DATA, first), second);

    expect(data.listed.map((entry) => entry.issue)).toEqual([first, second]);
  });
});

describe('Skip', () => {
  const data = skipIssue(EMPTY_USER_DATA, first, now);

  test.each([
    ['right away', '2026-12-25T12:00:00.000Z', [second]],
    ['just before 14 days', '2027-01-08T11:59:59.999Z', [second]],
    ['after 14 days', '2027-01-08T12:00:00.000Z', [first, second]],
  ])('handles a skipped issue %s', (_name, time, expected) => {
    expect(availableIssues([first, second], data, new Date(time))).toEqual(expected);
  });

  test('forgets expired skips and keeps current ones', () => {
    const third = issue({ number: 3 });
    const later = skipIssue(data, second, new Date('2027-01-07T12:00:00Z'));
    const latest = skipIssue(later, third, new Date('2027-01-08T12:00:00Z'));

    expect(latest.skipped.map((skip) => skip.url)).toEqual([second.url, third.url]);
  });
});

describe('storage', () => {
  test('starts empty', () => {
    expect(loadUserData(fakeStorage())).toEqual(EMPTY_USER_DATA);
  });

  test('restores what was stored', () => {
    const storage = fakeStorage();
    const data = skipIssue(saveIssue(EMPTY_USER_DATA, first), second, now);

    storeUserData(storage, data);

    expect(loadUserData(storage)).toEqual(data);
  });

  test.each([
    ['broken JSON', '{'],
    ['another type', '[]'],
    ['missing lists', '{"skipped":[]}'],
    ['missing skips', '{"listed":[]}'],
    ['an unknown list', JSON.stringify({ listed: [{ list: 'other', issue: first }], skipped: [] })],
    ['a broken issue', JSON.stringify({ listed: [{ list: 'saved', issue: { ...first, url: 'javascript:alert(1)' } }], skipped: [] })],
    ['a bad skip time', JSON.stringify({ listed: [], skipped: [{ url: first.url, skippedAt: 'x' }] })],
    ['a skip without a link', JSON.stringify({ listed: [], skipped: [{ skippedAt: now.toISOString() }] })],
  ])('rejects %s', (_name, stored) => {
    expect(() => loadUserData(fakeStorage(stored))).toThrow();
  });
});
