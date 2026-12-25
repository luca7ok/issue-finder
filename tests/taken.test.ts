import { describe, expect, test } from 'vitest';
import { takenStatus, type IssueActivity } from '../src/shared/taken.ts';

const now = new Date('2026-12-25T00:00:00Z');
const untouched: IssueActivity = { closed: false, assigned: false, pullRequests: [] };
const recent = '2026-12-20T00:00:00Z';
const stale = '2026-10-01T00:00:00Z';

describe('takenStatus', () => {
  test.each<[string, Partial<IssueActivity>, string]>([
    ['closed', { closed: true }, 'closed'],
    ['assigned', { assigned: true }, 'assigned'],
    ['mentioned in a merged PR', { pullRequests: [{ state: 'merged', updatedAt: stale }] }, 'merged-pr'],
    ['mentioned in an active open PR', { pullRequests: [{ state: 'open', updatedAt: recent }] }, 'open-pr'],
  ])('is taken when %s', (_name, changes, reason) => {
    expect(takenStatus({ ...untouched, ...changes }, now)).toEqual({ taken: true, reason });
  });

  test('is free with no mentions', () => {
    expect(takenStatus(untouched, now)).toEqual({ taken: false, stalePullRequest: false });
  });

  test('is free with a warning when the open PR is stale', () => {
    const activity: IssueActivity = { ...untouched, pullRequests: [{ state: 'open', updatedAt: stale }] };

    expect(takenStatus(activity, now)).toEqual({ taken: false, stalePullRequest: true });
  });

  test('is free when only closed, unmerged PRs mention it', () => {
    const activity: IssueActivity = { ...untouched, pullRequests: [{ state: 'closed', updatedAt: recent }] };

    expect(takenStatus(activity, now)).toEqual({ taken: false, stalePullRequest: false });
  });

  test.each([
    ['2026-11-25T00:00:00Z', true],
    ['2026-11-24T23:59:59Z', false],
  ])('counts an open PR last active at %s as active: %s', (updatedAt, taken) => {
    const activity: IssueActivity = { ...untouched, pullRequests: [{ state: 'open', updatedAt }] };

    expect(takenStatus(activity, now).taken).toBe(taken);
  });

  test('looks at every PR', () => {
    const activity: IssueActivity = {
      ...untouched,
      pullRequests: [
        { state: 'open', updatedAt: stale },
        { state: 'merged', updatedAt: stale },
      ],
    };

    expect(takenStatus(activity, now)).toEqual({ taken: true, reason: 'merged-pr' });
  });
});
