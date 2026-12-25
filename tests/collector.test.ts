import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { collectIssues } from '../scripts/collector.ts';
import type { Project } from '../src/shared/project.ts';

const recorded = readFileSync(new URL('./fixtures/issues.json', import.meta.url), 'utf8');

interface Recorded {
  data: {
    repository: {
      issues: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: Record<string, unknown>[];
      };
    };
  };
}

function response(change: (issues: Recorded['data']['repository']['issues']) => void = () => {}) {
  const body = JSON.parse(recorded) as Recorded;
  change(body.data.repository.issues);
  return Response.json(body);
}

const curl: Project = { company: 'curl', repo: 'curl/curl', language: 'C' };
const named = (name: string): Project => ({ ...curl, repo: `curl/${name}` });
const now = new Date('2026-12-25T00:00:00Z');

interface Variables {
  owner: string;
  name: string;
  cursor: string | null;
}

function github(answer: (variables: Variables) => Response) {
  const calls: Variables[] = [];
  const fetchFake: typeof fetch = (_input, init) => {
    const { variables } = JSON.parse(init?.body as string) as { variables: Variables };
    calls.push(variables);
    return Promise.resolve(answer(variables));
  };
  return { calls, fetch: fetchFake };
}

function collect(projects: Project[], fetchFake: typeof fetch) {
  return collectIssues(projects, { fetch: fetchFake, token: 'test-token', now, wait: () => Promise.resolve() });
}

describe('collectIssues', () => {
  test('turns a recorded response into an issue', async () => {
    const result = await collect([curl], github(() => response()).fetch);

    expect(result.failures).toEqual([]);
    expect(result.issues).toEqual([
      {
        company: 'curl',
        repo: 'curl/curl',
        language: 'C',
        number: 7,
        title: 'Fix a typo',
        url: 'https://github.com/curl/curl/issues/7',
        createdAt: '2026-12-01T00:00:00Z',
        comments: 2,
        beginner: true,
        excerpt: 'The docs say teh.',
      },
    ]);
  });

  test.each([
    ['a merged PR', { state: 'MERGED', updatedAt: '2026-12-10T00:00:00Z' }],
    ['an active open PR', { state: 'OPEN', updatedAt: '2026-12-10T00:00:00Z' }],
  ])('leaves out an issue with %s', async (_name, source) => {
    const taken = response(({ nodes }) => {
      Object.assign(nodes[0] ?? {}, {
        timelineItems: { pageInfo: { hasNextPage: false }, nodes: [{ source }] },
      });
    });

    await expect(collect([curl], github(() => taken).fetch)).resolves.toMatchObject({ issues: [] });
  });

  test('leaves out an assigned issue', async () => {
    const assigned = response(({ nodes }) => {
      Object.assign(nodes[0] ?? {}, { assignees: { totalCount: 1 } });
    });

    await expect(collect([curl], github(() => assigned).fetch)).resolves.toMatchObject({
      issues: [],
    });
  });

  test('asks the GraphQL API for open issues and their PR mentions, with the token', async () => {
    const sent: [string, string | null, string][] = [];
    const fetchFake: typeof fetch = (input, init) => {
      const url = input instanceof Request ? input.url : input.toString();
      const { query } = JSON.parse(init?.body as string) as { query: string };
      sent.push([url, new Headers(init?.headers).get('authorization'), query]);
      return Promise.resolve(response());
    };

    await collect([curl], fetchFake);

    expect(sent).toEqual([
      ['https://api.github.com/graphql', 'Bearer test-token', expect.any(String)],
    ]);
    expect(sent[0]?.[2]).toContain('states: OPEN');
    expect(sent[0]?.[2]).toContain('CROSS_REFERENCED_EVENT');
  });

  test.each<[string, () => Response]>([
    ['a network error', () => { throw new Error('socket hang up'); }],
    ['a rate limit', () => new Response(null, { status: 429, headers: { 'retry-after': '30' } })],
    ['a secondary rate limit', () => new Response(null, { status: 403, headers: { 'retry-after': '30' } })],
  ])('retries after %s', async (_name, broken) => {
    let calls = 0;
    const fake = github(() => (++calls === 1 ? broken() : response()));

    await expect(collect([curl], fake.fetch)).resolves.toMatchObject({ failures: [] });
    expect(calls).toBe(2);
  });

  test('waits as long as GitHub asks', async () => {
    const waits: number[] = [];
    let calls = 0;
    const fake = github(() =>
      ++calls === 1
        ? new Response(null, { status: 429, headers: { 'retry-after': '30' } })
        : response(),
    );
    const wait = (milliseconds: number) => Promise.resolve(waits.push(milliseconds));

    await collectIssues([curl], { fetch: fake.fetch, token: 'test-token', now, wait });

    expect(waits).toEqual([30_000]);
  });

  test('leaves out an issue with more mentions than it can read', async () => {
    const crowded = response(({ nodes }) => {
      Object.assign(nodes[0] ?? {}, {
        timelineItems: { pageInfo: { hasNextPage: true }, nodes: [] },
      });
    });

    await expect(collect([curl], github(() => crowded).fetch)).resolves.toMatchObject({
      issues: [],
      failures: [],
    });
  });

  test('follows pages until it reaches issues older than 6 months', async () => {
    const fake = github(({ cursor }) =>
      response((issues) => {
        issues.pageInfo = { hasNextPage: true, endCursor: cursor === null ? 'a' : 'b' };
        if (cursor === 'a') Object.assign(issues.nodes[0] ?? {}, { createdAt: '2026-01-01T00:00:00Z' });
      }),
    );

    const result = await collect([curl], fake.fetch);

    expect(fake.calls.map((call) => call.cursor)).toEqual([null, 'a']);
    expect(result.issues).toHaveLength(1);
  });

  test.each<[string, () => Response, string]>([
    ['an error status', () => new Response(null, { status: 401 }), 'GitHub answered 401'],
    [
      'a GraphQL error',
      () => Response.json({ errors: [{ message: 'Could not resolve to a Repository' }] }),
      'Could not resolve to a Repository',
    ],
    ['a response of the wrong shape', () => Response.json({}), 'unexpected response from GitHub'],
    [
      'a malformed issue',
      () => response(({ nodes }) => Object.assign(nodes[0] ?? {}, { title: 3 })),
      'unexpected response from GitHub',
    ],
  ])('reports %s and keeps the other projects', async (_name, broken, problem) => {
    const fake = github(({ name }) => (name === 'bad' ? broken() : response()));

    const result = await collect([named('bad'), curl], fake.fetch);

    expect(result.failures).toEqual([`curl/bad: ${problem}`]);
    expect(result.issues.map((issue) => issue.repo)).toEqual(['curl/curl']);
  });

  test('retries a server error', async () => {
    let calls = 0;
    const fake = github(() => (++calls === 1 ? new Response(null, { status: 502 }) : response()));

    await expect(collect([curl], fake.fetch)).resolves.toMatchObject({ failures: [] });
    expect(calls).toBe(2);
  });

  test('gives up after three server errors', async () => {
    const fake = github(() => new Response(null, { status: 502 }));

    await expect(collect([curl], fake.fetch)).rejects.toThrow();
    expect(fake.calls).toHaveLength(3);
  });

  test('fails when most projects fail', async () => {
    const fake = github(({ name }) =>
      name === 'curl' ? response() : new Response(null, { status: 404 }),
    );

    await expect(collect([curl, named('a'), named('b')], fake.fetch)).rejects.toThrow(
      '2 of 3 projects failed',
    );
  });

  test.each<[string, () => Response]>([
    ['a GraphQL error', () => Response.json({ errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] })],
    ['a secondary GraphQL error', () => Response.json({ errors: [{ message: 'You have exceeded a secondary rate limit.' }] })],
    ['a 429', () => new Response(null, { status: 429 })],
    ['a 403', () => new Response(null, { status: 403, headers: { 'x-ratelimit-remaining': '0' } })],
    ['a lasting secondary limit', () => new Response(null, { status: 403, headers: { 'retry-after': '30' } })],
  ])('fails when one project hits the rate limit with %s', async (_name, limited) => {
    const fake = github(({ name }) => (name === 'limited' ? limited() : response()));

    await expect(collect([curl, named('a'), named('limited')], fake.fetch)).rejects.toThrow(
      'GitHub rate limit reached',
    );
  });

  test('carries on when half fail', async () => {
    const fake = github(({ name }) =>
      name === 'curl' ? response() : new Response(null, { status: 404 }),
    );

    await expect(collect([curl, named('a')], fake.fetch)).resolves.toMatchObject({
      failures: ['curl/a: GitHub answered 404'],
    });
  });

  test('starts the next project without waiting for a slow one', async () => {
    let release: (value: Response) => void = () => {};
    const slow = new Promise<Response>((resolve) => { release = resolve; });
    const many = Array.from({ length: 20 }, (_, i) => named(String(i)));
    const done: string[] = [];
    const fetchFake: typeof fetch = (_input, init) => {
      const { variables } = JSON.parse(init?.body as string) as { variables: Variables };
      return variables.name === '0' ? slow : Promise.resolve(response());
    };

    const running = collectIssues(many, {
      fetch: fetchFake,
      token: 'test-token',
      now,
      wait: () => Promise.resolve(),
      onProgress: (repo) => {
        done.push(repo);
        if (done.length === 19) release(response());
      },
    });

    const result = await running;
    expect(done.at(-1)).toBe('curl/0');
    expect(result.issues.map((issue) => issue.repo)).toEqual(many.map((project) => project.repo));
  }, 1000);

  test('covers projects beyond the first batch', async () => {
    const many = Array.from({ length: 11 }, (_, i) => named(String(i)));

    const result = await collect(many, github(() => response()).fetch);

    expect(result.issues.map((issue) => issue.repo)).toEqual(many.map((project) => project.repo));
  });
});
