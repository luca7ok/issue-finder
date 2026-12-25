import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { expect, test } from 'vitest';

test('built pages load their files from any folder', async () => {
  const result = await build({
    root: fileURLToPath(new URL('..', import.meta.url)),
    logLevel: 'silent',
    build: { write: false },
  });
  if (!('output' in result)) throw new Error('expected one build');

  const pages = result.output.flatMap((file) =>
    file.type === 'asset' && file.fileName.endsWith('.html') ? [String(file.source)] : [],
  );

  expect(pages).toHaveLength(2);
  for (const page of pages) {
    expect(page).toMatch(/src="\.\/assets\//);
    expect(page).not.toMatch(/(?:src|href)="\//);
  }
});
