import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { checkIssue } from '../src/live-check.ts';
import { issue } from './issues.ts';

interface Recorded {
  issue: Record<string, unknown>;
  timeline: Record<string, unknown>[];
}

const recorded = JSON.parse(
  readFileSync(new URL('./fixtures/live-check.json', import.meta.url), 'utf8'),
) as Record<'free' | 'taken' | 'stale', Recorded>;

const now = new Date('2026-12-25T12:00:00Z');
const target = issue({ repo: 'curl/curl', number: 7 });
const issuePath = 'https://api.github.com/repos/curl/curl/issues/7';
const timelinePath = `${issuePath}/timeline?per_page=100&page=1`;

function github(answers: Record<string, () => Response>) {
  const calls: string[] = [];
  const fetchFake: typeof fetch = (input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    expect(new Headers(init?.headers).has('authorization')).toBe(false);
    calls.push(url);
    const answer = answers[url];
    return answer ? Promise.resolve(answer()) : Promise.reject(new Error(`unexpected ${url}`));
  };
  return { calls, fetch: fetchFake };
}

function replay({ issue: details, timeline }: Recorded) {
  return github({
    [issuePath]: () => Response.json(details),
    [timelinePath]: () => Response.json(timeline),
  });
}

describe('checkIssue', () => {
  test.each([
    ['free', recorded.free, { taken: false, stalePullRequest: false }],
    ['taken by a merged PR', recorded.taken, { taken: true, reason: 'merged-pr' }],
    ['free with a stale PR', recorded.stale, { taken: false, stalePullRequest: true }],
  ])('recognises an issue that is %s', async (_name, response, status) => {
    await expect(checkIssue(target, now, replay(response).fetch)).resolves.toEqual({
      checked: true,
      status,
    });
  });

  test.each([
    ['closed', { state: 'closed' }],
    ['assigned', { assignees: [{}] }],
  ])('needs only one request when the issue is %s', async (reason, changes) => {
    const fake = replay({ ...recorded.free, issue: { ...recorded.free.issue, ...changes } });

    await expect(checkIssue(target, now, fake.fetch)).resolves.toEqual({
      checked: true,
      status: { taken: true, reason },
    });
    expect(fake.calls).toEqual([issuePath]);
  });

  test('ignores mentions from other issues', async () => {
    const mention = {
      event: 'cross-referenced',
      source: { type: 'issue', issue: { state: 'open', updated_at: '2026-12-24T00:00:00Z' } },
    };
    const fake = replay({ ...recorded.free, timeline: [mention] });

    await expect(checkIssue(target, now, fake.fetch)).resolves.toMatchObject({
      status: { taken: false, stalePullRequest: false },
    });
  });

  test.each([
    ['free when its PR was closed unmerged', 'closed', { taken: false, stalePullRequest: false }],
    ['taken when its open PR is active', 'open', { taken: true, reason: 'open-pr' }],
  ])('is %s', async (_name, state, status) => {
    const mention = {
      event: 'cross-referenced',
      source: {
        type: 'issue',
        issue: { state, updated_at: '2026-12-24T00:00:00Z', pull_request: { merged_at: null } },
      },
    };
    const fake = replay({ ...recorded.free, timeline: [mention] });

    await expect(checkIssue(target, now, fake.fetch)).resolves.toEqual({ checked: true, status });
  });

  test.each([404, 410])('reports a missing issue answered with %i', async (status) => {
    const fake = github({ [issuePath]: () => new Response('{}', { status }) });

    await expect(checkIssue(target, now, fake.fetch)).resolves.toEqual({
      checked: false,
      reason: 'not-found',
    });
  });

  test('reads every timeline page', async () => {
    const link = `<${issuePath}/timeline?per_page=100&page=2>; rel="next"`;
    const fake = github({
      [issuePath]: () => Response.json(recorded.free.issue),
      [timelinePath]: () => Response.json(recorded.free.timeline, { headers: { link } }),
      [`${issuePath}/timeline?per_page=100&page=2`]: () => Response.json(recorded.taken.timeline),
    });

    await expect(checkIssue(target, now, fake.fetch)).resolves.toMatchObject({
      status: { taken: true, reason: 'merged-pr' },
    });
  });

  test.each([403, 429])('reports a rate limit answered with %i', async (status) => {
    const fake = github({ [issuePath]: () => new Response('{}', { status }) });

    await expect(checkIssue(target, now, fake.fetch)).resolves.toEqual({
      checked: false,
      reason: 'rate-limited',
    });
  });

  test('reports a rate limit hit halfway', async () => {
    const fake = github({
      [issuePath]: () => Response.json(recorded.free.issue),
      [timelinePath]: () => new Response('{}', { status: 403 }),
    });

    await expect(checkIssue(target, now, fake.fetch)).resolves.toEqual({
      checked: false,
      reason: 'rate-limited',
    });
  });

  test.each<[string, () => Response]>([
    ['the browser is offline', () => { throw new TypeError('Failed to fetch'); }],
    ['GitHub has an error', () => new Response(null, { status: 502 })],
    ['the answer is not JSON', () => new Response('<html>')],
    ['the answer has the wrong shape', () => Response.json({ state: 'open' })],
    ['the state is unknown', () => Response.json({ state: 'other', assignees: [] })],
  ])('could not check when %s', async (_name, answer) => {
    const fake = github({ [issuePath]: answer });

    await expect(checkIssue(target, now, fake.fetch)).resolves.toEqual({
      checked: false,
      reason: 'unreachable',
    });
  });
});
