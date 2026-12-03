// main.ts — hands the Velocity GP entry in: copies game/ and screenshots/
// from this repository into the output directory and writes dossier.json
// with buildDossier from vendor/makefun-game.ts. Outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for /output.
//
// Run it from the repository root:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, cpSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = resolve(import.meta.dirname);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Make a copied tree writable again, then remove it: files copied from the
// read-only repository arrive mode 0444 inside mode 0555 directories, and
// unlinking inside a read-only directory is refused.
function makeWritable(path: string): void {
  const st = lstatSync(path);
  if (st.isSymbolicLink()) return;
  if (st.isDirectory()) {
    for (const entry of readdirSync(path)) makeWritable(join(path, entry));
    chmodSync(path, 0o755);
  } else {
    chmodSync(path, 0o644);
  }
}

mkdirSync(outDir, { recursive: true });
// Clear only the contents of outDir, never outDir itself: in the grader
// /output's parent is read-only, so removing /output itself is refused
// (EACCES), while removing entries inside it is allowed.
for (const entry of readdirSync(outDir)) {
  const target = join(outDir, entry);
  makeWritable(target);
  rmSync(target, { recursive: true, force: true });
}

cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

// Leave every entry in the output readable by anyone (files 0644,
// directories 0755): the grader reads them as another user, and a
// restrictive umask would otherwise leave dossier.json unreadable.
function makeReadable(path: string): void {
  const st = lstatSync(path);
  if (st.isSymbolicLink()) return;
  if (st.isDirectory()) {
    for (const entry of readdirSync(path)) makeReadable(join(path, entry));
    chmodSync(path, 0o755);
  } else {
    chmodSync(path, 0o644);
  }
}
// Only the entries inside outDir, never outDir itself: /output belongs to
// the grader, and chmod on a directory owned by someone else is refused
// (EPERM).
for (const entry of readdirSync(outDir)) makeReadable(join(outDir, entry));

console.log(`Wrote ${outDir}/dossier.json (${dossier.length} bytes)`);
