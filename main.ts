// Kestrel Horizon — make.fun entry builder (Node 22+, standard library only).
// Copies static game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (or /output)
// and generates a deterministic dossier.json via the vendored makefun-game library.

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(rootDir, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(rootDir, 'screenshots'))) {
  cpSync(join(rootDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(formatRefusalReport(outputDir, 'game', caps, err));
  process.exitCode = 1;
}

function collectRefusals(dir: string, root: 'game' | 'app', limits: DossierCaps): string[] {
  const issues: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');
  const getCap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (limits as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDir = (p: string): boolean => {
    try {
      return lstatSync(p).isDirectory();
    } catch {
      return false;
    }
  };
  const listDir = (p: string, label: string) => {
    try {
      return readdirSync(p, { withFileTypes: true });
    } catch {
      issues.push(`dossier: ${label} cannot be read`);
      return [];
    }
  };

  const treeDir = join(dir, root);
  const maxEntries = getCap('max_files') ?? Infinity;
  const maxBytes = getCap('max_bytes') ?? Infinity;
  const maxPathBytes = getCap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;

  if (!isDir(treeDir)) {
    issues.push(`dossier: ${root}/ is missing or not a directory`);
  } else {
    const files: { path: string; bytes: number }[] = [];
    const dirs: string[] = [];
    let count = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const curPath = rel === '' ? treeDir : join(treeDir, rel);
      const label = rel === '' ? `${root}/` : `${root}/${rel}/`;
      for (const entry of listDir(curPath, label)) {
        const sub = rel === '' ? entry.name : `${rel}/${entry.name}`;
        const pathBytes = Buffer.byteLength(sub);
        if (pathBytes > maxPathBytes) {
          issues.push(`dossier cap: ${root}/${sub} path is ${fmt(pathBytes)} bytes (max ${fmt(maxPathBytes)})`);
        }
        count++;
        const st = lstatSync(join(treeDir, sub));
        if (st.isDirectory()) {
          dirs.push(sub);
          stack.push(sub);
        } else if (st.isFile()) {
          files.push({ path: sub, bytes: st.size });
        } else {
          issues.push(`dossier: ${root}/${sub} is not a regular file or directory`);
        }
      }
    }
    if (count > maxEntries) {
      issues.push(`dossier cap: ${root}/ has ${fmt(count)} entries (max ${fmt(maxEntries)})`);
    }
    const total = files.reduce((acc, f) => acc + f.bytes, 0);
    if (total > maxBytes) {
      issues.push(`dossier cap: ${root}/ totals ${fmt(total)} bytes (max ${fmt(maxBytes)})`);
    }
    const indexFile = files.find((f) => f.path === 'index.html');
    if (dirs.includes('index.html')) {
      issues.push(`dossier: ${root}/index.html is a directory`);
    } else if (!indexFile) {
      issues.push(`dossier: ${root}/index.html is missing`);
    } else if (indexFile.bytes > INDEX_HTML_MAX_BYTES) {
      issues.push(`dossier cap: ${root}/index.html is ${fmt(indexFile.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(limits.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(limits.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    issues.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const names = listDir(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) issues.push('dossier: screenshots/ contains no images');
    if (names.length > maxShots) {
      issues.push(`dossier cap: screenshots/ has ${fmt(names.length)} files (max ${fmt(maxShots)})`);
    }
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) {
      const p = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        issues.push(`dossier: screenshots/${name} has an invalid filename`);
      }
      const bytes = lstatSync(p).size;
      if (bytes > maxShotBytes) {
        issues.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(p, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!head.equals(pngSig) && !isJpeg) {
        issues.push(`dossier: screenshots/${name} is neither PNG nor JPEG`);
      }
    }
  }
  return issues;
}

function formatRefusalReport(dir: string, root: 'game' | 'app', limits: DossierCaps, err: Error): string {
  let issues: string[] = [];
  try {
    issues = collectRefusals(dir, root, limits);
  } catch {
    // Fall back to buildDossier message below.
  }
  if (issues.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written (${issues.length} issue${issues.length === 1 ? '' : 's'}):`,
    ...issues.map((line) => `  ${line}`),
    `(first refusal: ${err.message})`,
  ].join('\n');
}
