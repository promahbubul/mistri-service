// Copies apps/api/src/contracts (the source) to apps/web and apps/mobile:
// no tests, no openapi.ts, imports without the `.ts` extension. Run: pnpm contracts:sync
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const source = 'apps/api/src/contracts';
const copies = ['apps/web/src/contracts', 'apps/mobile/src/contracts'];
const apiOnly = new Set(['openapi.ts', 'README.md']);

const files = readdirSync(source).filter((f) => !f.endsWith('.test.ts') && !apiOnly.has(f));
for (const dir of copies) {
  for (const old of readdirSync(dir)) if (!files.includes(old)) rmSync(join(dir, old));
  for (const file of files) {
    const text = readFileSync(join(source, file), 'utf8');
    writeFileSync(join(dir, file), text.replace(/(from '\.\/[a-z0-9-]+)\.ts'/g, "$1'"));
  }
}
process.stdout.write(`Copied ${files.length} contract files to ${copies.join(', ')}.\n`);
