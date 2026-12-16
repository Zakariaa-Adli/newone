import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { lint, collectJavaScriptFiles } from '../scripts/lint.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const LINT = fileURLToPath(new URL('../scripts/lint.js', import.meta.url));

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-health-lint-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('the repository itself is lint clean', () => {
  const { checked, problems } = lint(ROOT);

  assert.ok(checked >= 5, 'expected several source files to be checked');
  assert.deepEqual(problems, []);
});

test('a syntax error is reported with its file name', (t) => {
  const dir = tempDir(t);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }));
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src', 'broken.js'), 'export const = ;');

  const { problems } = lint(dir);

  assert.equal(problems.length, 1);
  assert.match(problems[0], /^src\/broken\.js: /);
});

test('a broken manifest is reported once instead of once per file', (t) => {
  const dir = tempDir(t);
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src', 'ok.js'), 'export const ok = 1;\n');
  fs.writeFileSync(path.join(dir, 'package.json'), '{ "name": "x", ');

  const { checked, problems, skipped } = lint(dir);

  assert.equal(problems.length, 1);
  assert.match(problems[0], /^package\.json: /);
  assert.equal(checked, 0);
  assert.equal(skipped, 'package.json is unreadable');
});

test('a version mismatch between package.json and the source is reported', (t) => {
  const dir = tempDir(t);
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src', 'index.js'), "export const VERSION = '9.9.9';\n");
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }));

  const { problems } = lint(dir);

  assert.equal(problems.length, 1);
  assert.match(problems[0], /VERSION 9\.9\.9 does not match package\.json 1\.0\.0/);
});

test('file collection skips build and dependency directories', (t) => {
  const dir = tempDir(t);
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'node_modules', 'dep'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'a.js'), 'export const a = 1;\n');
  fs.writeFileSync(path.join(dir, 'node_modules', 'dep', 'b.js'), 'export const b = 1;\n');

  const files = collectJavaScriptFiles(dir);

  assert.equal(files.length, 1);
  assert.match(files[0], /src[\\/]a\.js$/);
});

test('running the script directly exits successfully', () => {
  const result = spawnSync(process.execPath, [LINT], { cwd: ROOT, encoding: 'utf8' });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /checked \d+ file\(s\), 0 problem\(s\)/);
});
