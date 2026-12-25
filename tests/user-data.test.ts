import { describe, expect, test } from 'vitest';
import {
  availableIssues,
  EMPTY_USER_DATA,
  exportUserData,
  importUserData,
  issuesIn,
  listIssue,
  LISTS,
  loadUserData,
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
    const data = listIssue(EMPTY_USER_DATA, first, 'saved');

    expect(data.listed).toEqual([{ list: 'saved', issue: first }]);
    expect(availableIssues([first, second], data, now)).toEqual([second]);
  });

  test('lists an issue only once', () => {
    expect(listIssue(listIssue(EMPTY_USER_DATA, first, 'saved'), first, 'saved').listed).toHaveLength(1);
  });

  test('adds to the issues already listed', () => {
    const data = listIssue(listIssue(EMPTY_USER_DATA, first, 'saved'), second, 'saved');

    expect(data.listed.map((entry) => entry.issue)).toEqual([first, second]);
  });
});

describe('Try it', () => {
  test('moves the issue to Trying and out of the pick', () => {
    const data = listIssue(listIssue(EMPTY_USER_DATA, first, 'saved'), first, 'trying');

    expect(data.listed).toEqual([{ list: 'trying', issue: first }]);
    expect(availableIssues([first, second], data, now)).toEqual([second]);
  });
});

describe('My issues', () => {
  const moves = LISTS.flatMap((from) => LISTS.map((to) => [from, to] as const));

  test.each(moves)('moves an issue from %s to %s', (from, to) => {
    const start = listIssue(listIssue(EMPTY_USER_DATA, first, from), second, from);
    const data = listIssue(start, first, to);

    for (const list of LISTS) {
      const expected = [...(list === from ? [second] : []), ...(list === to ? [first] : [])];
      expect(issuesIn(data, list)).toEqual(expected);
    }
  });
});

describe('Export and import', () => {
  test('restores every list and skip after the data is cleared', () => {
    const listed = LISTS.reduce(
      (data, list, index) => listIssue(data, issue({ number: index + 10 }), list),
      EMPTY_USER_DATA,
    );
    const data = skipIssue(listed, first, now);
    const file = exportUserData(data);

    const storage = fakeStorage();
    expect(loadUserData(storage)).toEqual(EMPTY_USER_DATA);
    storeUserData(storage, importUserData(file));

    expect(loadUserData(storage)).toEqual(data);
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
    const data = skipIssue(listIssue(EMPTY_USER_DATA, first, 'saved'), second, now);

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
    [
      'an issue in two lists',
      JSON.stringify({ listed: [{ list: 'saved', issue: first }, { list: 'tried', issue: first }], skipped: [] }),
    ],
    ['a bad skip time', JSON.stringify({ listed: [], skipped: [{ url: first.url, skippedAt: 'x' }] })],
    ['a skip without a link', JSON.stringify({ listed: [], skipped: [{ skippedAt: now.toISOString() }] })],
  ])('rejects %s', (_name, stored) => {
    expect(() => loadUserData(fakeStorage(stored))).toThrow();
    expect(() => importUserData(stored)).toThrow();
  });
});
