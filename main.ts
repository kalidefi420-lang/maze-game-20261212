// VESPER — eleven night gardens. Entry builder: copies the offline game
// and its screenshots into the output directory, then writes the dossier
// with the kit's buildDossier so the grader sees exactly what we staged.
// Paths resolve from this file, never from the working directory, and the
// output is byte-identical across runs.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const rootDir = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || "/output");

function countFiles(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1;
  }
  return total;
}

function copyTree(name: string): number {
  const from = join(rootDir, name);
  const to = join(outDir, name);
  if (!existsSync(from)) throw new Error("missing staged directory: " + name);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
  return countFiles(to);
}

mkdirSync(outDir, { recursive: true });
const gameFiles = copyTree("game");
const shotFiles = copyTree("screenshots");
const dossier = buildDossier(outDir, { text_max_bytes: 65_536 });
writeFileSync(join(outDir, "dossier.json"), dossier as Uint8Array);
console.log(
  "VESPER built: game/ entries=" + gameFiles +
  " screenshots=" + shotFiles + " dossier=" + join(outDir, "dossier.json"),
);
