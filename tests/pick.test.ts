import { describe, expect, test } from 'vitest';
import { matchesFilters, NO_FILTERS, pickIssue, projectOptions } from '../src/pick.ts';
import { issue } from './issues.ts';

const google = [1, 2, 3].map((number) => issue({ company: 'Google', repo: 'google/gson', language: 'Java', number }));
const benchmark = issue({ company: 'Google', repo: 'google/benchmark', language: 'C++' });
const curl = issue({ number: 9 });
const pool = [...google, benchmark, curl];

function sequence(...values: number[]): () => number {
  return () => {
    const value = values.shift();
    if (value === undefined) throw new Error('No random values left');
    return value;
  };
}

describe('pickIssue', () => {
  test.each([
    ['the last company, whatever its size', [0.5, 0, 0], curl],
    ['the first project of the first company', [0.49, 0, 0.99], google[2]],
    ['the second project of the first company', [0, 0.5, 0], benchmark],
    ['the middle issue of a project', [0, 0, 0.34], google[1]],
  ])('picks %s', (_name, values, expected) => {
    expect(pickIssue(pool, sequence(...values))).toBe(expected);
  });

  test('picks nothing from an empty pool', () => {
    expect(pickIssue([], sequence())).toBeUndefined();
  });
});

describe('matchesFilters', () => {
  test.each([
    ['no filters', {}, pool],
    ['a company', { company: 'Google' }, [...google, benchmark]],
    ['a project', { repo: 'google/gson' }, google],
    ['a language', { language: 'C++' }, [benchmark]],
    ['C without C++', { language: 'C' }, [curl]],
    ['a company and a language', { company: 'Google', language: 'Java' }, google],
    ['filters that exclude each other', { company: 'curl', language: 'Java' }, []],
  ])('keeps issues for %s', (_name, filters, expected) => {
    expect(pool.filter((item) => matchesFilters(item, { ...NO_FILTERS, ...filters }))).toEqual(expected);
  });
});

describe('the beginner filter', () => {
  const tagged = issue({ number: 10, beginner: true });
  const mixed = [...pool, tagged];

  test('keeps only tagged issues when on, and every issue when off', () => {
    expect(mixed.filter((item) => matchesFilters(item, { ...NO_FILTERS, beginner: true }))).toEqual([tagged]);
    expect(mixed.filter((item) => matchesFilters(item, NO_FILTERS))).toEqual(mixed);
  });

  test('combines with the other filters', () => {
    const filters = { ...NO_FILTERS, beginner: true, company: 'Google' };

    expect(mixed.filter((item) => matchesFilters(item, filters))).toEqual([]);
  });

  test('leaves the project list alone', () => {
    expect(projectOptions([curl, benchmark], { ...NO_FILTERS, beginner: true })).toHaveLength(2);
  });
});

describe('projectOptions', () => {
  test('lists projects in order for the chosen company and language', () => {
    const all = [curl, ...google.slice(0, 1), benchmark];

    expect(projectOptions(all, NO_FILTERS)).toEqual(['curl/curl', 'google/benchmark', 'google/gson']);
    expect(projectOptions(all, { ...NO_FILTERS, company: 'Google' })).toEqual(['google/benchmark', 'google/gson']);
    expect(projectOptions(all, { ...NO_FILTERS, company: 'Google', language: 'Java' })).toEqual(['google/gson']);
  });

  test('ignores the chosen project', () => {
    expect(projectOptions([curl, benchmark], { ...NO_FILTERS, repo: 'curl/curl' })).toHaveLength(2);
  });
});
