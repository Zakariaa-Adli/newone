import test from 'node:test';
import assert from 'node:assert/strict';

import { audit, gradeFor, summarize, meetsThreshold, GRADES } from '../src/index.js';

test('grade boundaries map to letters', () => {
  assert.equal(gradeFor(100).letter, 'A');
  assert.equal(gradeFor(90).letter, 'A');
  assert.equal(gradeFor(89).letter, 'B');
  assert.equal(gradeFor(80).letter, 'B');
  assert.equal(gradeFor(79).letter, 'C');
  assert.equal(gradeFor(70).letter, 'C');
  assert.equal(gradeFor(69).letter, 'D');
  assert.equal(gradeFor(50).letter, 'D');
  assert.equal(gradeFor(49).letter, 'F');
  assert.equal(gradeFor(0).letter, 'F');
});

test('gradeFor survives nonsense input', () => {
  assert.equal(gradeFor(Number.NaN).letter, 'F');
  assert.equal(gradeFor(undefined).letter, 'F');
  assert.equal(gradeFor(-20).letter, 'F');
});

test('grades are ordered from best to worst', () => {
  const thresholds = GRADES.map((entry) => entry.min);
  assert.deepEqual(thresholds, [...thresholds].sort((a, b) => b - a));
  assert.equal(GRADES[GRADES.length - 1].min, 0);
});

test('summarize adds percentage, grade and the missing work', () => {
  const report = audit(process.cwd(), {
    checks: [
      { id: 'a', title: 'Check A', weight: 75, run: () => ({ ok: true, detail: '' }) },
      { id: 'b', title: 'Check B', weight: 25, run: () => ({ ok: false, detail: '' }) },
    ],
  });

  assert.equal(report.percent, 75);
  assert.equal(report.grade.letter, 'C');
  assert.deepEqual(report.missing, [{ id: 'b', title: 'Check B', points: 25 }]);
});

test('an empty report is not a failure', () => {
  const report = audit(process.cwd());

  assert.equal(report.percent, 0);
  assert.equal(report.grade.letter, 'F');
  assert.deepEqual(report.missing, []);
});

test('meetsThreshold compares against the required score', () => {
  const report = audit(process.cwd(), {
    checks: [
      { id: 'a', title: 'Check A', weight: 90, run: () => ({ ok: true, detail: '' }) },
      { id: 'b', title: 'Check B', weight: 10, run: () => ({ ok: false, detail: '' }) },
    ],
  });

  assert.equal(meetsThreshold(report, 90), true);
  assert.equal(meetsThreshold(report, 91), false);
  assert.equal(meetsThreshold(report, 0), true);
});

test('summarize does not mutate the original report', () => {
  const base = {
    score: 50,
    total: 100,
    results: [{ id: 'a', title: 'A', weight: 50, ok: false }],
  };

  const summarized = summarize(base);

  assert.ok(!('percent' in base));
  assert.equal(summarized.percent, 50);
  assert.equal(summarized.score, 50);
});
