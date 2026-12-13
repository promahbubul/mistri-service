// Fails when apps/web/src/contracts or apps/mobile/src/contracts differ from apps/api/src/contracts.
// The api copy is the source; web and mobile drop the tests and openapi.ts and import
// without the `.ts` extension. Run: pnpm contracts:check (CI runs it on every PR).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const source = 'apps/api/src/contracts';
const copies = ['apps/web/src/contracts', 'apps/mobile/src/contracts'];
const apiOnly = new Set(['openapi.ts', 'README.md']);

const expected = readdirSync(source).filter((f) => !f.endsWith('.test.ts') && !apiOnly.has(f));
const normalise = (text) => text.replace(/(from '\.\/[a-z0-9-]+)\.ts'/g, "$1'");

const problems = [];
for (const dir of copies) {
  const actual = new Set(readdirSync(dir));
  for (const file of expected) {
    if (!actual.has(file)) {
      problems.push(`${dir}/${file} is missing`);
      continue;
    }
    const want = normalise(readFileSync(join(source, file), 'utf8'));
    if (readFileSync(join(dir, file), 'utf8') !== want)
      problems.push(`${dir}/${file} differs from ${source}`);
    actual.delete(file);
  }
  for (const extra of actual) problems.push(`${dir}/${extra} has no counterpart in ${source}`);
}

if (!existsSync(source) || problems.length > 0) {
  process.stderr.write(`Contracts out of sync:\n${problems.map((p) => `  - ${p}`).join('\n')}\n`);
  process.stderr.write('Fix: change the api copy, then run `pnpm contracts:sync`.\n');
  process.exit(1);
}
process.stdout.write(`Contracts in sync (${expected.length} files x ${copies.length} copies).\n`);
