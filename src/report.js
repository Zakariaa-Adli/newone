/**
 * Report rendering: human readable text and machine readable JSON.
 */

const PASS = '\u2713';
const FAIL = '\u2717';

/**
 * Render a summarized audit report as plain text.
 *
 * @param {object} report result of `audit()`
 * @returns {string}
 */
export function renderText(report) {
  const lines = [];
  const { grade, results, missing } = report;

  lines.push(`repo-health: ${report.root}`);
  lines.push('');
  lines.push(
    `Grade ${grade.letter} (${grade.label}) - ${report.score}/${report.total} points (${report.percent}%)`,
  );
  lines.push('');

  for (const result of results) {
    lines.push(`  ${result.ok ? PASS : FAIL} ${result.title} [${result.points}/${result.weight}]`);
    if (result.detail) lines.push(`      ${result.detail}`);
  }

  lines.push('');
  lines.push(`${report.passed}/${results.length} checks passed`);

  if (missing.length > 0) {
    lines.push('');
    lines.push('Still needed:');
    for (const item of missing) {
      lines.push(`  - ${item.title} (${item.points} points)`);
    }
  }

  return lines.join('\n');
}

/**
 * Render a summarized audit report as JSON.
 *
 * @param {object} report result of `audit()`
 * @returns {string}
 */
export function renderJson(report) {
  return JSON.stringify(
    {
      root: report.root,
      score: report.score,
      total: report.total,
      percent: report.percent,
      grade: report.grade,
      passed: report.passed,
      failed: report.failed,
      missing: report.missing,
      results: report.results,
    },
    null,
    2,
  );
}
