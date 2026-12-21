import * as fs from 'node:fs';
import * as path from 'node:path';

export function fileExists(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

export function dirExists(dirPath: string): boolean {
  try {
    return fs.statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

export function readTextSafe(filePath: string, maxBytes = 2 * 1024 * 1024): string | null {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size > maxBytes) {
      return null;
    }
    const buf = fs.readFileSync(filePath);
    if (isProbablyBinary(buf)) {
      return null;
    }
    return buf.toString('utf8');
  } catch {
    return null;
  }
}

export function isProbablyBinary(buf: Buffer): boolean {
  const sampleLength = Math.min(buf.length, 4096);
  for (let i = 0; i < sampleLength; i++) {
    if (buf[i] === 0) {
      return true;
    }
  }
  return false;
}

export function findFirstExisting(targetDir: string, relativeCandidates: string[]): string | undefined {
  for (const rel of relativeCandidates) {
    if (fileExists(path.join(targetDir, rel))) {
      return rel;
    }
  }
  return undefined;
}

export interface WalkFilesResult {
  files: string[];
  truncated: boolean;
  maxFiles: number;
}

export function walkFilesDetailed(
  rootDir: string,
  ignoreNames: Set<string>,
  maxFiles = 10_000,
): WalkFilesResult {
  const results: string[] = [];
  let truncated = false;

  function visit(currentRel: string): void {
    if (truncated) {
      return;
    }
    const abs = currentRel ? path.join(rootDir, currentRel) : rootDir;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(abs, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (truncated) {
        break;
      }
      if (ignoreNames.has(entry.name)) {
        continue;
      }
      const nextRel = currentRel ? `${currentRel}/${entry.name}` : entry.name;
      if (ignoreNames.has(nextRel)) {
        continue;
      }
      if (entry.isDirectory()) {
        visit(nextRel);
      } else if (entry.isFile()) {
        if (results.length >= maxFiles) {
          truncated = true;
          break;
        }
        results.push(nextRel);
      }
    }
  }

  visit('');
  return { files: results, truncated, maxFiles };
}

export function walkFiles(
  rootDir: string,
  ignoreNames: Set<string>,
  maxFiles = 10_000,
): string[] {
  return walkFilesDetailed(rootDir, ignoreNames, maxFiles).files;
}

export function toPosixPath(p: string): string {
  return p.split(path.sep).join('/');
}
