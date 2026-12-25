import { expect, test } from 'vitest';
import { formatAge } from '../src/age.ts';

const now = new Date('2026-12-25T12:00:00Z');

test.each([
  ['2026-12-25T11:00:00Z', 'today'],
  ['2026-12-25T13:00:00Z', 'today'],
  ['2026-12-24T12:00:00Z', 'yesterday'],
  ['2026-11-26T12:00:00Z', '29 days ago'],
  ['2026-11-25T12:00:00Z', 'last month'],
  ['2026-09-20T12:00:00Z', '3 months ago'],
])('describes %s as %s', (createdAt, expected) => {
  expect(formatAge(createdAt, now)).toBe(expected);
});
