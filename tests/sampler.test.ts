import { describe, expect, test } from 'vitest';
import { formatSample, sampleIssues } from '../scripts/sampler.ts';
import type { Issue } from '../src/shared/issue.ts';

function issue(number: number, changes: Partial<Issue> = {}): Issue {
  return {
    company: 'curl',
    repo: 'curl/curl',
    language: 'C',
    number,
    title: `Issue ${String(number)}`,
    url: `https://github.com/curl/curl/issues/${String(number)}`,
    createdAt: '2026-12-01T00:00:00Z',
    comments: 0,
    beginner: false,
    excerpt: '',
    ...changes,
  };
}

const range = (count: number, start = 1) => Array.from({ length: count }, (_, i) => i + start);
const numbers = (issues: Issue[]) => issues.map((item) => item.number);

describe('sampleIssues', () => {
  test('takes 25 different issues from each group', () => {
    const tagged = range(40).map((number) => issue(number, { beginner: true }));
    const untagged = range(40, 41).map((number) => issue(number));
    const sample = sampleIssues([...untagged, ...tagged], () => 0.5);

    expect(new Set(numbers(sample.tagged)).size).toBe(25);
    expect(new Set(numbers(sample.untagged)).size).toBe(25);
    expect(sample.tagged.every((item) => item.beginner)).toBe(true);
    expect(sample.untagged.some((item) => item.beginner)).toBe(false);
  });

  test('takes every issue when a group has fewer than 25', () => {
    const sample = sampleIssues(range(3).map((number) => issue(number)), () => 0.99);

    expect(sample.tagged).toEqual([]);
    expect(numbers(sample.untagged).sort()).toEqual([1, 2, 3]);
  });

  test('follows the random values', () => {
    const issues = range(100).map((number) => issue(number));

    expect(numbers(sampleIssues(issues, () => 0).untagged)).toEqual(range(25));
    expect(numbers(sampleIssues(issues, () => 0.999).untagged)[0]).toBe(100);
  });

  test('gives every issue the same chance', () => {
    const issues = range(50).map((number) => issue(number));
    const counts = new Map<number, number>();
    let seed = 1;
    const random = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };

    for (let run = 0; run < 2000; run += 1) {
      for (const number of numbers(sampleIssues(issues, random).untagged)) {
        counts.set(number, (counts.get(number) ?? 0) + 1);
      }
    }

    expect(counts.size).toBe(50);
    expect(Math.min(...counts.values())).toBeGreaterThan(850);
    expect(Math.max(...counts.values())).toBeLessThan(1150);
  });

  test('leaves the given list unchanged', () => {
    const issues = range(30).map((number) => issue(number));
    sampleIssues(issues, () => 0.7);

    expect(numbers(issues)).toEqual(range(30));
  });
});

describe('formatSample', () => {
  test('prints both groups with numbered titles and links', () => {
    const text = formatSample({ tagged: [issue(7, { beginner: true })], untagged: [issue(8), issue(9)] });

    expect(text).toBe(
      [
        'Tagged (1)',
        ' 1. curl/curl: Issue 7',
        '    https://github.com/curl/curl/issues/7',
        '',
        'Untagged (2)',
        ' 1. curl/curl: Issue 8',
        '    https://github.com/curl/curl/issues/8',
        ' 2. curl/curl: Issue 9',
        '    https://github.com/curl/curl/issues/9',
      ].join('\n'),
    );
  });

  test('removes control characters from titles', () => {
    const text = formatSample({ tagged: [], untagged: [issue(1, { title: 'a\u001b[31m\nb\u009b\u202ec' })] });

    expect(text).toContain('curl/curl: a [31m b c\n');
  });
});
