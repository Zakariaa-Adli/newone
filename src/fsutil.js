import fs from 'node:fs';
import path from 'node:path';

/** Directories that are never interesting for a community-health audit. */
const SKIP_DIRS = new Set(['node_modules', '.git', 'coverage', 'dist', 'build', '.next']);

/**
 * @param {string} root repository root
 * @param {string} rel relative path ('.' for the root itself)
 * @returns {string} absolute path
 */
export function join(root, rel = '.') {
  return path.join(root, rel);
}

/**
 * List the entries of a directory. Missing directories yield an empty list so
 * callers never need try/catch.
 *
 * @returns {Array<fs.Dirent>}
 */
export function listDir(root, rel = '.') {
  try {
    return fs.readdirSync(join(root, rel), { withFileTypes: true });
  } catch {
    return [];
  }
}

/**
 * Find the first file in a directory whose name matches a pattern.
 *
 * @param {string} root repository root
 * @param {RegExp} pattern tested against the file name only
 * @param {string} rel directory to search, relative to the root
 * @returns {string|null} path relative to the repository root
 */
export function findFile(root, pattern, rel = '.') {
  const entry = listDir(root, rel).find((item) => item.isFile() && pattern.test(item.name));
  if (!entry) return null;
  return rel === '.' ? entry.name : `${rel}/${entry.name}`;
}

/**
 * Find the first file matching `pattern` across several directories.
 *
 * @param {string} root repository root
 * @param {RegExp} pattern tested against the file name only
 * @param {string[]} dirs directories to search, relative to the root
 * @returns {string|null} path relative to the repository root
 */
export function findFileIn(root, pattern, dirs = ['.']) {
  for (const dir of dirs) {
    const found = findFile(root, pattern, dir);
    if (found) return found;
  }
  return null;
}

/**
 * Read a text file. Missing or unreadable files yield null.
 *
 * @returns {string|null}
 */
export function readText(root, rel) {
  try {
    return fs.readFileSync(join(root, rel), 'utf8');
  } catch {
    return null;
  }
}

/**
 * Recursively list files under a directory, skipping build and dependency
 * directories.
 *
 * @returns {string[]} paths relative to the repository root, using '/'
 */
export function listFilesRecursive(root, rel = '.') {
  const found = [];

  const walk = (current) => {
    for (const entry of listDir(root, current)) {
      const next = current === '.' ? entry.name : `${current}/${entry.name}`;
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walk(next);
      } else if (entry.isFile()) {
        found.push(next);
      }
    }
  };

  walk(rel);
  return found;
}

/**
 * Count the meaningful lines of a text file (blank and comment lines are
 * ignored, which keeps tiny placeholder files from passing length checks).
 *
 * @returns {number}
 */
export function meaningfulLines(text) {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0 && !line.trim().startsWith('#')).length;
}
