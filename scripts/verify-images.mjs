/**
 * Validates every image URL we ship by requesting it, so broken icon paths are
 * found in the data rather than showing up as empty boxes in the UI.
 *
 * Usage: node scripts/verify-images.mjs [concurrency]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONCURRENCY = Number(process.argv[2] ?? 12);

const heroes = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', 'src', 'data', 'heroes.json'), 'utf8')
);
const items = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', 'src', 'data', 'items.json'), 'utf8')
).items;

const targets = [];
for (const h of heroes) {
  if (h.image) targets.push({ kind: 'hero portrait', name: h.name, url: h.image });
  if (h.icon) targets.push({ kind: 'hero icon', name: h.name, url: h.icon });
  for (const a of h.abilities) {
    if (a.image) targets.push({ kind: 'ability', name: `${h.name} / ${a.name}`, url: a.image });
  }
}
for (const i of items) {
  if (i.image) targets.push({ kind: 'item', name: i.name, url: i.image });
}

const UA = 'Mozilla/5.0';
let done = 0;
const broken = [];

/** Follows redirects; a 3xx that lands on 200 is fine. */
async function check(target) {
  try {
    const res = await fetch(target.url, {
      method: 'GET',
      headers: { 'User-Agent': UA, Range: 'bytes=0-1' },
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) broken.push({ ...target, status: res.status });
  } catch (err) {
    broken.push({ ...target, status: err.message });
  }
  done++;
  if (done % 100 === 0) process.stdout.write(`\r  …${done}/${targets.length}`);
}

for (let i = 0; i < targets.length; i += CONCURRENCY) {
  await Promise.all(targets.slice(i, i + CONCURRENCY).map(check));
}
process.stdout.write('\r');

const byKind = {};
for (const b of broken) byKind[b.kind] = (byKind[b.kind] ?? 0) + 1;

console.log(`проверено URL: ${targets.length}`);
console.log(`битых:         ${broken.length}`);
for (const [kind, n] of Object.entries(byKind)) console.log(`  ${kind}: ${n}`);
console.log('');
for (const b of broken.slice(0, 25)) {
  console.log(`  [${b.status}] ${b.kind.padEnd(13)} ${b.name}`);
  console.log(`      ${b.url}`);
}
if (broken.length > 25) console.log(`  …и ещё ${broken.length - 25}`);

/*
 * Persist the result so builds can drop these references offline. Some
 * reworked abilities point at icon paths Valve never published, which would
 * otherwise render as empty boxes.
 */
const cachePath = path.resolve(__dirname, '..', 'src', 'data', 'broken-images.json');
fs.writeFileSync(
  cachePath,
  JSON.stringify({ checkedAt: new Date().toISOString(), broken: broken.map((b) => b.url) }, null, 1)
);
console.log(`\nсписок записан: ${path.relative(process.cwd(), cachePath)}`);

process.exit(broken.length ? 1 : 0);