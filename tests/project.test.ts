import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parseProjects } from '../src/shared/project.ts';

const valid = {
  company: 'Example',
  repo: 'example/tool',
  language: 'Python',
  contributingUrl: 'https://github.com/example/tool/blob/main/CONTRIBUTING.md',
};

describe('parseProjects', () => {
  test('accepts a valid list, with or without a contribution guide', () => {
    const withoutGuide = { company: 'Example', repo: 'example/other', language: 'C++' };

    expect(parseProjects([valid, withoutGuide])).toEqual([valid, withoutGuide]);
  });

  test.each([
    ['not a list', { projects: [] }, 'must be a list'],
    ['an entry that is not an object', [null], 'must be an object'],
    ['an empty company', [{ ...valid, company: ' ' }], 'company'],
    ['a repo without an owner', [{ ...valid, repo: 'tool' }], 'repo'],
    ['a repo given as a URL', [{ ...valid, repo: 'https://github.com/a/b' }], 'repo'],
    ['a dot segment in a repo', [{ ...valid, repo: 'example/..' }], 'repo'],
    ['another language', [{ ...valid, language: 'Rust' }], 'language'],
    ['a guide that is not https', [{ ...valid, contributingUrl: 'http://a.test' }], 'contributingUrl'],
    ['a script guide link', [{ ...valid, contributingUrl: 'javascript:alert(1)' }], 'contributingUrl'],
    ['an unknown field', [{ ...valid, stars: 1 }], 'stars'],
    ['a repo listed twice', [valid, { ...valid, repo: 'Example/Tool' }], 'twice'],
    ['one company spelled two ways', [valid, { ...valid, repo: 'a/b', company: 'EXAMPLE' }], 'spelled'],
  ])('rejects %s', (_name, input, message) => {
    expect(() => parseProjects(input)).toThrow(message);
  });
});

test.each([
  'microsoft/playwright',
  'openai/openai-python',
  'OpenAI/openai-agents-python',
  'cloudflare/workers-sdk',
])('parseProjects rejects the excluded repo %s', (repo) => {
  expect(() => parseProjects([{ ...valid, repo }])).toThrow('excluded');
});

describe('projects.json', () => {
  const projects = parseProjects(
    JSON.parse(readFileSync(new URL('../projects.json', import.meta.url), 'utf8')),
  );

  test('holds 100 to 150 valid projects', () => {
    expect(projects.length).toBeGreaterThanOrEqual(100);
    expect(projects.length).toBeLessThanOrEqual(150);
  });

  test('covers every allowed language', () => {
    expect(new Set(projects.map((project) => project.language))).toEqual(
      new Set(['C++', 'C', 'Python', 'Java']),
    );
  });
});
