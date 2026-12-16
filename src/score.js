/**
 * Score interpretation: percentages, letter grades and threshold checks.
 *
 * The audit score is a percentage of the available points, so grading works
 * for any set of checks even if the weights stop adding up to 100.
 */

/** Grade boundaries, highest first. */
export const GRADES = [
  { min: 90, letter: 'A', label: 'excellent' },
  { min: 80, letter: 'B', label: 'good' },
  { min: 70, letter: 'C', label: 'fair' },
  { min: 50, letter: 'D', label: 'needs work' },
  { min: 0, letter: 'F', label: 'failing' },
];

/**
 * Map a percentage to a letter grade.
 *
 * @param {number} percent 0..100
 * @returns {{letter: string, label: string}}
 */
export function gradeFor(percent) {
  const value = Number.isFinite(percent) ? percent : 0;
  const match = GRADES.find((boundary) => value >= boundary.min) ?? GRADES[GRADES.length - 1];
  return { letter: match.letter, label: match.label };
}

/**
 * Enrich an audit report with a percentage, a letter grade and the list of
 * checks that still need work.
 *
 * @param {{results: Array<{id: string, title: string, weight: number, ok: boolean}>}} report
 * @returns {object} a new report object
 */
export function summarize(report) {
  const percent = report.total > 0 ? (report.score / report.total) * 100 : 0;
  const missing = report.results
    .filter((result) => !result.ok)
    .map((result) => ({ id: result.id, title: result.title, points: result.weight }));

  return {
    ...report,
    percent: Math.round(percent * 10) / 10,
    grade: gradeFor(percent),
    missing,
  };
}

/**
 * Check whether a report meets a minimum score.
 *
 * @param {{percent: number}} report a summarized report
 * @param {number} minScore required percentage (0..100)
 * @returns {boolean}
 */
export function meetsThreshold(report, minScore) {
  return report.percent >= minScore;
}
