import { describe, expect, test } from 'vitest';
import { parseIssuePool } from '../src/shared/issue.ts';

const issue = {
  company: 'curl',
  repo: 'curl/curl',
  language: 'C',
  number: 7,
  title: 'Fix a typo',
  url: 'https://github.com/curl/curl/issues/7',
  createdAt: '2026-12-01T00:00:00Z',
  comments: 0,
  beginner: false,
  excerpt: '',
};

const pool = (changes: Record<string, unknown> = {}) => ({
  collectedAt: '2026-12-25T00:00:00Z',
  issues: [{ ...issue, ...changes }],
});

describe('parseIssuePool', () => {
  test('accepts a valid pool, with or without a contribution guide', () => {
    const guided = pool({ contributingUrl: 'https://curl.se/dev/contribute.html' });

    expect(parseIssuePool(pool())).toEqual(pool());
    expect(parseIssuePool(guided)).toEqual(guided);
  });

  test.each<[string, unknown, string]>([
    ['not an object', [], 'pool'],
    ['a bad collection time', { ...pool(), collectedAt: 'today' }, 'collectedAt'],
    ['issues that are not a list', { ...pool(), issues: {} }, 'issues'],
    ['an issue that is not an object', { ...pool(), issues: [null] }, 'object'],
    ['an empty company', pool({ company: '' }), 'company'],
    ['a bad repo', pool({ repo: 'curl' }), 'repo'],
    ['another language', pool({ language: 'Rust' }), 'language'],
    ['a fractional number', pool({ number: 1.5 }), 'number'],
    ['an empty title', pool({ title: ' ' }), 'title'],
    ['a link elsewhere', pool({ url: 'https://evil.test/curl/curl/issues/7' }), 'url'],
    ['a bad creation time', pool({ createdAt: 'x' }), 'createdAt'],
    ['negative comments', pool({ comments: -1 }), 'comments'],
    ['a text beginner flag', pool({ beginner: 'yes' }), 'beginner'],
    ['a missing excerpt', pool({ excerpt: undefined }), 'excerpt'],
    ['a script guide link', pool({ contributingUrl: 'javascript:alert(1)' }), 'contributingUrl'],
  ])('rejects %s', (_name, input, message) => {
    expect(() => parseIssuePool(input)).toThrow(message);
  });
});
