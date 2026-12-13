// Ember Lantern Maze — Six Gardens. The entry program for the make.fun
// maze bounty: it hands in this directory's game/ folder (plain static
// files, ES modules, no library, no network) plus screenshots/, and writes
// dossier.json with the vendored make.fun library so the judge reads
// exactly what the scorer recomputes.
//
// Run it the way the grader does, with MAKEFUN_OUTPUT_DIR standing in for
// the output directory outside the container:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it locally with `node serve.ts`, then open the printed address.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: dossier text budget, at most four screenshots of at
// most 256 KiB each, and generous ceilings on the game tree.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// One-line summary of what was handed in, so a local run shows at a glance
// that the dossier, the game tree and all four screenshots made it across.
function treeStats(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) {
      const sub = treeStats(path);
      files += sub.files;
      bytes += sub.bytes;
    } else {
      files += 1;
      bytes += st.size;
    }
  }
  return { files, bytes };
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const game = treeStats(join(out, 'game'));
  const shots = existsSync(join(out, 'screenshots')) ? treeStats(join(out, 'screenshots')) : { files: 0, bytes: 0 };
  console.log(
    `dossier.json written to ${out} (${Buffer.byteLength(dossier)} bytes; ` +
    `game ${game.files} files/${game.bytes} bytes; ` +
    `screenshots ${shots.files} files/${shots.bytes} bytes)`,
  );
} catch (err) {
  console.error(`main.ts: no dossier.json written: ${err instanceof Error ? err.message : err}`);
  process.exitCode = 1;
}
