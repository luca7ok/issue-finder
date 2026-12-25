import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { verifyProjects } from '../scripts/verify.ts';
import type { Project } from '../src/shared/project.ts';

const recorded = JSON.parse(
  readFileSync(new URL('./fixtures/repo.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

const curl: Project = {
  company: 'curl',
  repo: 'curl/curl',
  language: 'C',
  contributingUrl: 'https://github.com/curl/curl/blob/master/CONTRIBUTING.md',
};

const now = new Date('2026-12-25T00:00:00Z');

function github(repo: Response, guide = new Response(null)): typeof fetch {
  return (input) => {
    const url = input instanceof Request ? input.url : input.toString();
    return Promise.resolve(url.startsWith('https://api.github.com/') ? repo : guide);
  };
}

function verify(changes: Record<string, unknown>) {
  const response = Response.json({ ...recorded, ...changes });
  return verifyProjects([curl], { fetch: github(response), token: 'test-token', now });
}

describe('verifyProjects', () => {
  test('passes a project that matches its recorded response', async () => {
    await expect(verify({})).resolves.toEqual([]);
  });

  test.each([
    ['renamed', { full_name: 'curl/curl-ng' }, 'now curl/curl-ng'],
    ['private', { private: true }, 'private'],
    ['archived', { archived: true }, 'archived'],
    ['disabled', { disabled: true }, 'disabled'],
    ['without issues', { has_issues: false }, 'issues are turned off'],
    ['in another language', { language: 'Shell' }, 'main language is Shell, not C'],
    ['without a language', { language: null }, 'main language is unknown, not C'],
    ['inactive', { pushed_at: '2026-06-24T00:00:00Z' }, 'no push since 2026-06-24'],
  ])('reports a project that is %s', async (_name, changes, problem) => {
    await expect(verify(changes)).resolves.toEqual([`curl/curl: ${problem}`]);
  });

  test('accepts a push exactly six months old', async () => {
    await expect(verify({ pushed_at: '2026-06-25T00:00:00Z' })).resolves.toEqual([]);
  });

  test.each([
    ['2026-12-31T00:00:00Z', '2026-06-30T00:00:00Z'],
    ['2026-08-31T00:00:00Z', '2026-02-28T00:00:00Z'],
  ])('at %s still counts a push on %s', async (today, pushed) => {
    const response = Response.json({ ...recorded, pushed_at: pushed });
    const options = { fetch: github(response), token: 'test-token', now: new Date(today) };

    await expect(verifyProjects([curl], options)).resolves.toEqual([]);
  });

  test('checks projects beyond the first batch', async () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ ...curl, repo: `curl/${String(i)}` }));
    const fetchFake: typeof fetch = () => Promise.reject(new Error('offline'));

    await expect(
      verifyProjects(many, { fetch: fetchFake, token: 'test-token', now }),
    ).resolves.toEqual(many.map((project) => `${project.repo}: offline`));
  });

  test.each([
    ['a missing repository', new Response(null, { status: 404 }), 'GitHub answered 404'],
    ['a response of the wrong shape', Response.json({}), 'unexpected response from GitHub'],
  ])('reports %s', async (_name, response, problem) => {
    const options = { fetch: github(response), token: 'test-token', now };

    await expect(verifyProjects([curl], options)).resolves.toEqual([`curl/curl: ${problem}`]);
  });

  test('reports a contribution guide that is gone', async () => {
    const fetchFake = github(Response.json(recorded), new Response(null, { status: 404 }));

    await expect(
      verifyProjects([curl], { fetch: fetchFake, token: 'test-token', now }),
    ).resolves.toEqual(['curl/curl: contribution guide answered 404']);
  });

  test('reports a network failure and carries on', async () => {
    const fetchFake: typeof fetch = () => Promise.reject(new Error('offline'));
    const other = { ...curl, repo: 'curl/trurl' };

    await expect(
      verifyProjects([curl, other], { fetch: fetchFake, token: 'test-token', now }),
    ).resolves.toEqual(['curl/curl: offline', 'curl/trurl: offline']);
  });

  test('sends the token to the API only', async () => {
    const sent: [string, string | null][] = [];
    const fetchFake: typeof fetch = (input, init) => {
      const url = input instanceof Request ? input.url : input.toString();
      sent.push([new URL(url).host, new Headers(init?.headers).get('authorization')]);
      return Promise.resolve(Response.json(recorded));
    };

    await verifyProjects([curl], { fetch: fetchFake, token: 'test-token', now });

    expect(sent).toEqual([
      ['api.github.com', 'Bearer test-token'],
      ['github.com', null],
    ]);
  });
});
