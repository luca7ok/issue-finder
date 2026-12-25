import { isCount, isDateString, isRecord } from './validate.ts';

export function malformed(): never {
  throw new Error('unexpected response from GitHub');
}

export function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : malformed();
}

export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : malformed();
}

export function text(value: unknown): string {
  return typeof value === 'string' ? value : malformed();
}

export function count(value: unknown): number {
  return isCount(value) ? value : malformed();
}

export function flag(value: unknown): boolean {
  return typeof value === 'boolean' ? value : malformed();
}

export function date(value: unknown): string {
  return isDateString(value) ? value : malformed();
}
