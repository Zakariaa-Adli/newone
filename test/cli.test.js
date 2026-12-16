import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { parseArgs, run, UsageError, USAGE } from '../src/cli.js';
import { VERSION } from '../src/index.js';

const BIN = fileURLToPath(new URL('../bin/repo-health.js', import.meta.url));
const ROOT = fileURLToPath(new URL('../', import.meta.url));

function capture() {
  const chunks = [];
  return {
    stream: { write: (chunk) => chunks.push(chunk) },
    get text() {
      return chunks.join('');
    },
  };
}

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-health-cli-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('parseArgs applies defaults', () => {
  const options = parseArgs([], { cwd: '/somewhere' });
  assert.equal(options.path, '/somewhere');
  assert.equal(options.format, 'text');
  assert.equal(options.minScore, null);
  assert.equal(options.help, false);
  assert.equal(options.version, false);
});

test('parseArgs reads every supported flag', () => {
  const options = parseArgs(['--path', 'docs', '-f', 'json', '-m', '85'], { cwd: '/x' });
  assert.equal(options.path, 'docs');
  assert.equal(options.format, 'json');
  assert.equal(options.minScore, 85);
});

test('parseArgs rejects bad input with UsageError', () => {
  assert.throws(() => parseArgs(['--nope']), UsageError);
  assert.throws(() => parseArgs(['--format', 'yaml']), UsageError);
  assert.throws(() => parseArgs(['--min-score', 'lots']), UsageError);
  assert.throws(() => parseArgs(['--min-score', '101']), UsageError);
  assert.throws(() => parseArgs(['--path']), UsageError);
});

test('--help prints usage and succeeds', () => {
  const out = capture();
  const code = run(['--help'], { stdout: out.stream, stderr: capture().stream });

  assert.equal(code, 0);
  assert.equal(out.text.trim(), USAGE);
});

test('--version prints the package version', () => {
  const out = capture();
  const code = run(['--version'], { stdout: out.stream, stderr: capture().stream });

  assert.equal(code, 0);
  assert.equal(out.text.trim(), VERSION);
});

test('an invalid option exits with code 2 and explains itself', () => {
  const out = capture();
  const err = capture();
  const code = run(['--format', 'yaml'], { stdout: out.stream, stderr: err.stream, cwd: '/' });

  assert.equal(code, 2);
  assert.equal(out.text, '');
  assert.match(err.text, /unknown format/);
  assert.match(err.text, /Usage: repo-health/);
});

test('auditing an empty directory scores 0 and still exits 0', (t) => {
  const dir = tempDir(t);
  const out = capture();

  const code = run(['--path', dir], { stdout: out.stream, stderr: capture().stream, cwd: dir });

  assert.equal(code, 0);
  assert.match(out.text, /repo-health:/);
  assert.match(out.text, /Grade F \(failing\) - 0\/100 points \(0%\)/);
  assert.match(out.text, /Still needed:/);
});

test('--min-score turns a low score into exit code 1', (t) => {
  const dir = tempDir(t);
  const out = capture();

  const code = run(['--path', dir, '--min-score', '80'], {
    stdout: out.stream,
    stderr: capture().stream,
    cwd: dir,
  });

  assert.equal(code, 1);
  assert.match(out.text, /0\/100 points/);
});

test('--format json emits a machine readable report', (t) => {
  const dir = tempDir(t);
  const out = capture();

  const code = run(['--path', dir, '--format', 'json'], {
    stdout: out.stream,
    stderr: capture().stream,
    cwd: dir,
  });

  assert.equal(code, 0);
  const parsed = JSON.parse(out.text);
  assert.equal(parsed.score, 0);
  assert.equal(parsed.total, 100);
  assert.equal(parsed.grade.letter, 'F');
  assert.equal(parsed.results.length, 12);
});

test('the installed entry point runs', () => {
  const result = spawnSync(process.execPath, [BIN, '--version'], { encoding: 'utf8' });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), VERSION);
});

test('the entry point audits the current directory by default', () => {
  const result = spawnSync(process.execPath, [BIN, '--format', 'json'], {
    encoding: 'utf8',
    cwd: ROOT,
  });

  assert.equal(result.status, 0, result.stderr);
  const parsed = JSON.parse(result.stdout);
  assert.ok(parsed.score > 0, 'the project should score above zero on its own checks');
});
