#!/usr/bin/env node
/**
 * Zero-dependency lint for this repository.
 *
 * It parses every JavaScript file with `node --check` (which honours the
 * `"type": "module"` setting in package.json), validates package.json, checks
 * that the exported version matches the manifest and checks that the CLI entry
 * point keeps its shebang. No install step is needed, so CI can run it before
 * it installs anything.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Directories that contain source we are responsible for. */
const TARGET_DIRS = ['bin', 'src', 'scripts', 'test'];
const SKIP_DIRS = new Set(['node_modules', '.git', 'coverage']);
const JS_FILE = /\.[cm]?js$/;

/**
 * Recursively collect JavaScript files below a directory.
 *
 * @param {string} root repository root
 * @param {string} [rel] directory being walked, relative to the root
 * @returns {string[]} absolute file paths
 */
export function collectJavaScriptFiles(root, rel = '.') {
  const directory = path.join(root, rel);
  let entries;
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }

  const files = [];
  for (const entry of entries) {
    const next = rel === '.' ? entry.name : `${rel}/${entry.name}`;
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      files.push(...collectJavaScriptFiles(root, next));
    } else if (entry.isFile() && JS_FILE.test(entry.name)) {
      files.push(path.join(root, next));
    }
  }
  return files;
}

/**
 * Lint a repository.
 *
 * @param {string} root repository root
 * @returns {{checked: number, problems: string[], skipped: string|null}}
 */
export function lint(root) {
  const problems = [];
  const files = collectJavaScriptFiles(root, '.').filter((file) =>
    TARGET_DIRS.some((dir) => file.startsWith(path.join(root, dir))),
  );

  if (files.length === 0) {
    problems.push(`no JavaScript files found in ${TARGET_DIRS.join(', ')}`);
  }

  const manifestPath = path.join(root, 'package.json');
  let manifest = null;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    problems.push(`package.json: ${error.message}`);
  }

  // `node --check` resolves the nearest package.json to decide whether a file
  // is a module, so an unreadable manifest would make every single file fail
  // for the same reason. Report the root cause once instead of once per file.
  if (manifest === null) {
    return { checked: 0, problems, skipped: 'package.json is unreadable' };
  }

  for (const file of files) {
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (result.status !== 0) {
      const firstLine =
        String(result.stderr || result.stdout).split(/\r?\n/).find(Boolean) ?? 'syntax error';
      problems.push(`${path.relative(root, file).replace(/\\/g, '/')}: ${firstLine.trim()}`);
    }
  }

  for (const key of ['name', 'version']) {
    if (typeof manifest[key] !== 'string') problems.push(`package.json: missing "${key}"`);
  }

  const entry = path.join(root, 'src', 'index.js');
  if (fs.existsSync(entry)) {
    const source = fs.readFileSync(entry, 'utf8');
    const match = source.match(/export const VERSION = '([^']+)'/);
    if (!match) {
      problems.push('src/index.js: does not export VERSION');
    } else if (manifest.version && match[1] !== manifest.version) {
      problems.push(
        `src/index.js: VERSION ${match[1]} does not match package.json ${manifest.version}`,
      );
    }
  }

  const binPath = path.join(root, 'bin', 'repo-health.js');
  if (fs.existsSync(binPath) && !fs.readFileSync(binPath, 'utf8').startsWith('#!')) {
    problems.push('bin/repo-health.js: missing #! shebang');
  }

  return { checked: files.length, problems, skipped: null };
}

/** Run the linter as a CLI and return the process exit code. */
function main() {
  const root = process.cwd();
  const { checked, problems, skipped } = lint(root);

  if (skipped) {
    process.stderr.write(`SKIP per-file syntax checks: ${skipped}\n`);
  }
  for (const problem of problems) {
    process.stderr.write(`FAIL ${problem}\n`);
  }
  process.stdout.write(`checked ${checked} file(s), ${problems.length} problem(s)\n`);
  return problems.length === 0 ? 0 : 1;
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  process.exitCode = main();
}
