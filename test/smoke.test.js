import test from 'node:test';
import assert from 'node:assert/strict';
import { audit, VERSION } from '../src/index.js';

test('audit() requires a root path', () => {
  assert.throws(() => audit(), TypeError);
  assert.throws(() => audit(''), TypeError);
});

test('audit() with no checks returns an empty, zero-valued report', () => {
  const report = audit(process.cwd());
  assert.deepEqual(report.results, []);
  assert.equal(report.score, 0);
  assert.equal(report.total, 0);
  assert.equal(report.passed, 0);
  assert.equal(report.failed, 0);
});

test('audit() scores passing and failing checks', () => {
  const checks = [
    { id: 'a', title: 'Check A', weight: 70, run: () => ({ ok: true, detail: 'yes' }) },
    { id: 'b', title: 'Check B', weight: 30, run: () => ({ ok: false, detail: 'no' }) },
  ];

  const report = audit(process.cwd(), { checks });

  assert.equal(report.score, 70);
  assert.equal(report.total, 100);
  assert.equal(report.passed, 1);
  assert.equal(report.failed, 1);
  assert.equal(report.results[0].points, 70);
  assert.equal(report.results[1].points, 0);
});

test('audit() isolates a crashing check instead of failing the run', () => {
  const checks = [
    {
      id: 'boom',
      title: 'Exploding check',
      weight: 10,
      run() {
        throw new Error('kaput');
      },
    },
    { id: 'ok', title: 'Healthy check', weight: 5, run: () => ({ ok: true, detail: '' }) },
  ];

  const report = audit(process.cwd(), { checks });

  assert.equal(report.score, 5);
  assert.equal(report.results[0].ok, false);
  assert.match(report.results[0].detail, /kaput/);
});

test('exposes a semver version string', () => {
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
});
