import { describe, expect, test } from 'vitest';
import { isBeginnerLabel, selectIssues, type Candidate } from '../src/shared/pool.ts';

const now = new Date('2026-12-25T00:00:00Z');

function candidate(changes: Partial<Candidate> = {}): Candidate {
  return {
    number: 1,
    title: 'Fix a typo',
    body: 'The docs say teh.',
    createdAt: '2026-12-01T00:00:00Z',
    comments: 0,
    labels: [],
    closed: false,
    assigned: false,
    pullRequests: [],
    ...changes,
  };
}

const project = { company: 'curl', repo: 'curl/curl', language: 'C' } as const;
const numbers = (candidates: Candidate[]) =>
  selectIssues(project, candidates, now).map((issue) => issue.number);

describe('selectIssues', () => {
  test('builds an issue from a candidate and its project', () => {
    const guided = { ...project, contributingUrl: 'https://curl.se/dev/contribute.html' };

    expect(selectIssues(guided, [candidate({ labels: ['help wanted'] })], now)).toEqual([
      {
        company: 'curl',
        repo: 'curl/curl',
        language: 'C',
        contributingUrl: 'https://curl.se/dev/contribute.html',
        number: 1,
        title: 'Fix a typo',
        url: 'https://github.com/curl/curl/issues/1',
        createdAt: '2026-12-01T00:00:00Z',
        comments: 0,
        beginner: true,
        excerpt: 'The docs say teh.',
      },
    ]);
  });

  test('shortens a long body and collapses its whitespace', () => {
    const [issue] = selectIssues(project, [candidate({ body: `a\n\n  b ${'x'.repeat(500)}` })], now);

    expect(issue?.excerpt).toHaveLength(240);
    expect(issue?.excerpt.startsWith('a b xxx')).toBe(true);
    expect(issue?.excerpt.endsWith('…')).toBe(true);
  });

  test.each<[string, Partial<Candidate>, number[]]>([
    ['opened exactly 6 months ago', { createdAt: '2026-06-25T00:00:00Z' }, [1]],
    ['opened more than 6 months ago', { createdAt: '2026-06-24T23:59:59Z' }, []],
    ['with 5 comments', { comments: 5 }, [1]],
    ['with 6 comments', { comments: 6 }, []],
    ['that is closed', { closed: true }, []],
    ['that is assigned', { assigned: true }, []],
    ['with a merged PR', { pullRequests: [{ state: 'merged', updatedAt: '2026-12-01T00:00:00Z' }] }, []],
    ['with a stale open PR', { pullRequests: [{ state: 'open', updatedAt: '2026-10-01T00:00:00Z' }] }, [1]],
  ])('handles an issue %s', (_name, changes, kept) => {
    expect(numbers([candidate(changes)])).toEqual(kept);
  });

  test('ranks beginner tags first, then newer, then fewer comments', () => {
    const ranked = numbers([
      candidate({ number: 1, createdAt: '2026-12-02T00:00:00Z' }),
      candidate({ number: 2, createdAt: '2026-11-01T00:00:00Z', labels: ['good first issue'] }),
      candidate({ number: 3, createdAt: '2026-12-03T00:00:00Z', comments: 4 }),
      candidate({ number: 4, createdAt: '2026-12-03T00:00:00Z', comments: 1 }),
    ]);

    expect(ranked).toEqual([2, 4, 3, 1]);
  });

  test('keeps the 10 best', () => {
    const many = Array.from({ length: 15 }, (_, i) =>
      candidate({ number: i + 1, createdAt: `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z` }),
    );

    expect(numbers(many)).toEqual([15, 14, 13, 12, 11, 10, 9, 8, 7, 6]);
  });
});

describe('isBeginnerLabel', () => {
  test.each([
    'good first issue',
    'Good-First-Issue',
    'help wanted',
    'status: help wanted',
    ':wave: good first issue',
    'E-easy',
    'beginner friendly',
    'contributions welcome',
    'good for beginners',
    'Beginners Welcome',
  ])('accepts %s', (label) => {
    expect(isBeginnerLabel(label)).toBe(true);
  });

  test.each(['bug', 'uneasy', 'needs help', 'wanted'])('rejects %s', (label) => {
    expect(isBeginnerLabel(label)).toBe(false);
  });
});
