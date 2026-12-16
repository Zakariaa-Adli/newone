import test from 'node:test';
import assert from 'node:assert/strict';

import { audit } from '../src/index.js';
import { renderJson, renderText } from '../src/report.js';

function sampleReport() {
  return audit(process.cwd(), {
    checks: [
      { id: 'readme', title: 'README documents the project', weight: 70, run: () => ({ ok: true, detail: 'README.md: 900 characters' }) },
      { id: 'ci', title: 'Continuous integration runs', weight: 30, run: () => ({ ok: false, detail: 'no workflow files in .github/workflows' }) },
    ],
  });
}

test('renderText shows the grade, every check and what is still needed', () => {
  const text = renderText(sampleReport());

  assert.match(text, /Grade C \(fair\) - 70\/100 points \(70%\)/);
  assert.match(text, /✓ README documents the project \[70\/70\]/);
  assert.match(text, /✗ Continuous integration runs \[0\/30\]/);
  assert.match(text, /README\.md: 900 characters/);
  assert.match(text, /1\/2 checks passed/);
  assert.match(text, /Still needed:/);
  assert.match(text, /- Continuous integration runs \(30 points\)/);
});

test('renderText on a perfect report has no remaining work', () => {
  const report = audit(process.cwd(), {
    checks: [{ id: 'a', title: 'Check A', weight: 100, run: () => ({ ok: true, detail: '' }) }],
  });

  const text = renderText(report);

  assert.match(text, /Grade A \(excellent\) - 100\/100 points \(100%\)/);
  assert.doesNotMatch(text, /Still needed:/);
});

test('renderJson is valid JSON with the full report', () => {
  const report = sampleReport();
  const parsed = JSON.parse(renderJson(report));

  assert.equal(parsed.score, 70);
  assert.equal(parsed.total, 100);
  assert.equal(parsed.percent, 70);
  assert.equal(parsed.grade.letter, 'C');
  assert.equal(parsed.passed, 1);
  assert.equal(parsed.failed, 1);
  assert.equal(parsed.results.length, 2);
  assert.deepEqual(parsed.missing, [
    { id: 'ci', title: 'Continuous integration runs', points: 30 },
  ]);
});

test('renderJson output round-trips through JSON.parse without loss', () => {
  const report = sampleReport();
  const parsed = JSON.parse(renderJson(report));

  assert.deepEqual(parsed.results, report.results);
  assert.equal(parsed.root, report.root);
});
