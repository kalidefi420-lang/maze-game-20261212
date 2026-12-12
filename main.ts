// Ember Lantern Maze — make.fun entry point (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file into the output
// directory (MAKEFUN_OUTPUT_DIR, or /output in the grader) and writes
// dossier.json with the vendored make.fun library, under the scorer's caps.
// If the dossier builder refuses, every problem found in the tree is listed
// before exiting, so one local run shows the whole repair list at once.
//
// Play it locally with `node serve.ts`, then open the printed address.
// Hand it in locally with:  MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
if (existsSync(join(here, 'game'))) {
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
}
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const kib = (dossier.byteLength / 1024).toFixed(1);
  console.log(`Ember Lantern Maze: dossier.json written (${kib} KiB of the 1536 KiB cap), game and screenshots copied.`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const problems = auditOutput(out, caps);
  console.error(`No dossier written — the entry breaks ${problems.length || 1} rule(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  if (!problems.length) console.error(`  - ${err.message}`);
  process.exitCode = 1;
}

// Walk the copied tree the way the scorer counts it and name every breach:
// missing pieces, entry/byte/path caps, screenshot count, size and format.
function auditOutput(dir: string, limits: DossierCaps): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir) || !lstatSync(gameDir).isDirectory()) {
    problems.push('game/ is missing (the static game folder, index.html at its root)');
  } else {
    let entries = 0;
    let bytes = 0;
    let sawIndex = false;
    const walk = (rel: string) => {
      for (const entry of readdirSync(join(gameDir, rel), { withFileTypes: true })) {
        const path = rel ? `${rel}/${entry.name}` : entry.name;
        entries++;
        if (Buffer.byteLength(path) > (limits.game_path_max_bytes ?? 1000)) {
          problems.push(`game/${path} has a path over ${limits.game_path_max_bytes} bytes`);
        }
        const stat = lstatSync(join(gameDir, path));
        if (entry.isDirectory()) walk(path);
        else if (entry.isFile()) {
          bytes += stat.size;
          if (path === 'index.html') {
            sawIndex = true;
            if (stat.size > 1024 * 1024) problems.push(`game/index.html is ${stat.size} bytes (max 1048576)`);
          }
        } else {
          problems.push(`game/${path} is not a plain file or directory`);
        }
      }
    };
    walk('');
    if (!sawIndex) problems.push('game/index.html is missing');
    if (entries > (limits.game_max_files ?? 993)) {
      problems.push(`game/ holds ${entries} files and directories (max ${limits.game_max_files})`);
    }
    if (bytes > (limits.game_max_bytes ?? 50331648)) {
      problems.push(`game/ files total ${bytes} bytes (max ${limits.game_max_bytes})`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = limits.screenshots?.max ?? 4;
  const maxShotBytes = limits.screenshots?.max_bytes ?? 262144;
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const names = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (!names.length) problems.push('screenshots/ holds no image (the first by name is the cover)');
    if (names.length > maxShots) problems.push(`screenshots/ holds ${names.length} files (max ${maxShots}): ${names.join(', ')}`);
    for (const name of names) {
      const path = join(shotsDir, name);
      if (!lstatSync(path).isFile()) { problems.push(`screenshots/${name} is not a plain file`); continue; }
      const size = lstatSync(path).size;
      if (size > maxShotBytes) problems.push(`screenshots/${name} is ${size} bytes (max ${maxShotBytes})`);
      const head = readFileSync(path).subarray(0, 8);
      const isPng = head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither PNG nor JPEG`);
    }
  }
  return problems;
}
