import { expect, test } from 'vitest';
import { showPlaceholder } from '../src/placeholder';

test('writes the placeholder message as text', () => {
  const root: { textContent: string | null } = { textContent: null };

  showPlaceholder(root);

  expect(root.textContent).toBe('issue-finder is not ready yet.');
});
