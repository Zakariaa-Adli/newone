/**
 * repo-health public API.
 *
 * An audit runs a list of checks against a repository root and returns a
 * plain, serialisable report. Checks are plain objects:
 *
 *   { id: string, title: string, weight: number, run(ctx): { ok, detail } }
 *
 * The context passed to every check is `{ root }`, where `root` is the
 * absolute path of the repository being audited.
 */

import { summarize } from './score.js';

/** Package version, kept in sync with package.json by the release workflow. */
export const VERSION = '0.1.0';

/**
 * Run an audit against a repository.
 *
 * @param {string} root Absolute path of the repository root.
 * @param {{ checks?: Array<object> }} [options]
 * @returns {{root: string, results: Array<object>, score: number, total: number, passed: number, failed: number}}
 */
export function audit(root, options = {}) {
  if (typeof root !== 'string' || root.length === 0) {
    throw new TypeError('audit() requires a non-empty root path');
  }

  const checks = options.checks ?? [];

  const results = checks.map((check) => {
    let outcome;
    try {
      outcome = check.run({ root });
    } catch (error) {
      outcome = { ok: false, detail: `check crashed: ${error.message}` };
    }

    const ok = Boolean(outcome?.ok);
    return {
      id: check.id,
      title: check.title,
      weight: check.weight,
      ok,
      detail: String(outcome?.detail ?? ''),
      points: ok ? check.weight : 0,
    };
  });

  const score = results.reduce((sum, result) => sum + result.points, 0);
  const total = results.reduce((sum, result) => sum + result.weight, 0);

  return summarize({
    root,
    results,
    score,
    total,
    passed: results.filter((result) => result.ok).length,
    failed: results.filter((result) => !result.ok).length,
  });
}

export { CHECKS } from './checks.js';
export { GRADES, gradeFor, summarize, meetsThreshold } from './score.js';

