// Ember Lantern Maze — hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/ (index.html plus ES modules,
// no library, no network). This program copies game/ and screenshots/ from
// beside this file into the output directory and writes dossier.json there
// with the vendored make.fun library, under the bounty's caps. Outside the
// grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Serve the game locally with `node serve.ts` and open the printed address.

import { cpSync, existsSync, lstatSync, mkdirSync, openSync, closeSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  const shotCount = readdirSync(join(outputDir, 'screenshots'))
    .filter((name) => !name.startsWith('.')).length;
  console.log(
    `Ember Lantern Maze: dossier.json written (${dossier.length} bytes, `
    + `${shotCount} screenshots, caps text ${caps.text_max_bytes} / shots ${caps.screenshots?.max}).`,
  );
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  // buildDossier stops at its first refusal; list every problem we can find
  // ourselves so one local run shows the whole repair list at once.
  const problems = collectRefusals(outputDir, caps);
  console.error(`Ember Lantern Maze: no dossier.json written — ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error(`  (buildDossier's own first refusal: ${error.message})`);
  process.exitCode = 1;
}

// Walk game/ and screenshots/ checking each cap and shape rule, collecting
// every refusal instead of stopping at the first.
function collectRefusals(dir: string, limits: DossierCaps): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  const maxEntries = limits.game_max_files ?? 993;
  const maxBytes = limits.game_max_bytes ?? 50331648;
  const maxPathBytes = limits.game_path_max_bytes ?? 1000;

  let entries = 0;
  let totalBytes = 0;
  let indexBytes: number | null = null;
  const walk = (relative: string): void => {
    let listing;
    try {
      listing = readdirSync(join(gameDir, relative), { withFileTypes: true });
    } catch {
      problems.push(`game/${relative} cannot be read`);
      return;
    }
    for (const entry of listing) {
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
      entries++;
      if (Buffer.byteLength(path) > maxPathBytes) {
        problems.push(`game/${path} is a path of ${Buffer.byteLength(path)} bytes (max ${maxPathBytes})`);
      }
      const stat = lstatSync(join(gameDir, path));
      if (stat.isDirectory()) {
        if (path === 'index.html') problems.push('game/index.html is a directory, not the page');
        walk(path);
      } else if (stat.isFile()) {
        totalBytes += stat.size;
        if (path === 'index.html') indexBytes = stat.size;
      } else {
        problems.push(`game/${path} is a link or special file (plain files only)`);
      }
    }
  };

  let gameIsDirectory = false;
  try {
    gameIsDirectory = lstatSync(gameDir).isDirectory();
  } catch {
    gameIsDirectory = false;
  }
  if (!gameIsDirectory) {
    problems.push('game/ is missing or not a directory');
  } else {
    walk('');
    if (entries > maxEntries) problems.push(`game/ holds ${entries} files and directories (max ${maxEntries})`);
    if (totalBytes > maxBytes) problems.push(`game/ files come to ${totalBytes} bytes (max ${maxBytes})`);
    if (indexBytes === null) problems.push('game/index.html is missing');
    else if (indexBytes > 1024 * 1024) problems.push(`game/index.html is ${indexBytes} bytes (max ${1024 * 1024})`);
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = limits.screenshots?.max ?? 4;
  const maxShotBytes = limits.screenshots?.max_bytes ?? 262144;
  let shotNames: string[] = [];
  try {
    shotNames = readdirSync(shotsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();
  } catch {
    problems.push('screenshots/ is missing or cannot be read');
  }
  if (shotNames.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
  if (shotNames.length > maxShots) {
    problems.push(`screenshots/ has ${shotNames.length} files (max ${maxShots}): ${shotNames.join(', ')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shotNames) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`screenshots/${name}: names are letters, digits and . _ -, at most 128 characters`);
    }
    const size = lstatSync(join(shotsDir, name)).size;
    if (size > maxShotBytes) problems.push(`screenshots/${name} is ${size} bytes (max ${maxShotBytes})`);
    const head = Buffer.alloc(8);
    const fd = openSync(join(shotsDir, name), 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
  }
  return problems;
}
