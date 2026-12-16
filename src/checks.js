/**
 * The community-health checks performed by `repo-health`.
 *
 * Every check is `{ id, title, weight, run({ root }) -> { ok, detail } }`.
 * The weights add up to 100, so the audit score is a percentage.
 */

import { findFile, findFileIn, listDir, listFilesRecursive, meaningfulLines, readText } from './fsutil.js';

const README_RE = /^readme(\.(md|markdown|rst|txt))?$/i;
const LICENSE_RE = /^licen[cs]e(\.(md|markdown|txt|rst))?$/i;
const CHANGELOG_RE = /^(changelog|changes|history)(\.(md|markdown|txt|rst))?$/i;
const CONTRIBUTING_RE = /^contributing(\.(md|markdown|txt|rst))?$/i;
const COC_RE = /^code_of_conduct(\.(md|markdown|txt|rst))?$/i;
const SECURITY_RE = /^security(\.(md|markdown|txt|rst))?$/i;
const GITIGNORE_RE = /^\.gitignore$/i;
const PR_TEMPLATE_RE = /^pull_request_template(\.(md|markdown|txt))?$/i;
const TEST_FILE_RE = /\.(test|spec)\.[cm]?js$/i;

const TEMPLATE_DIRS = ['.', 'docs', '.github'];

function check(id, title, weight, run) {
  return { id, title, weight, run };
}

/** Read the first file matching `pattern` in any of the usual locations. */
function readAny(root, pattern, dirs = TEMPLATE_DIRS) {
  const file = findFileIn(root, pattern, dirs);
  return file ? { file, text: readText(root, file) ?? '' } : null;
}

/** Collect the reasons a piece of documentation is too thin. */
function documentProblems(text, { minLength, sections = 0 }) {
  const problems = [];
  if (text.length < minLength) {
    problems.push(`${text.length} characters (needs ${minLength}+)`);
  }
  if (sections > 0 && !/^##\s+\S/m.test(text)) {
    problems.push('no `##` sections');
  }
  return problems;
}

export const CHECKS = [
  check('readme', 'README documents the project', 20, ({ root }) => {
    const file = findFile(root, README_RE);
    if (!file) return { ok: false, detail: 'no README file at the repository root' };

    const text = readText(root, file) ?? '';
    const problems = documentProblems(text, { minLength: 300, sections: 1 });
    if (!/^#\s+\S/m.test(text)) problems.push('no top-level `#` heading');

    return problems.length > 0
      ? { ok: false, detail: `${file}: ${problems.join('; ')}` }
      : { ok: true, detail: `${file}: ${text.length} characters with headings` };
  }),

  check('license', 'Repository has an open source license', 10, ({ root }) => {
    const found = readAny(root, LICENSE_RE, ['.']);
    if (!found) return { ok: false, detail: 'no LICENSE file at the repository root' };
    if (found.text.length < 300) {
      return { ok: false, detail: `${found.file}: only ${found.text.length} characters (needs 300+)` };
    }
    return { ok: true, detail: `${found.file}: ${found.text.length} characters` };
  }),

  check('contributing', 'CONTRIBUTING guide explains how to help', 8, ({ root }) => {
    const found = readAny(root, CONTRIBUTING_RE);
    if (!found) return { ok: false, detail: 'no CONTRIBUTING file' };
    const problems = documentProblems(found.text, { minLength: 300, sections: 1 });
    return problems.length > 0
      ? { ok: false, detail: `${found.file}: ${problems.join('; ')}` }
      : { ok: true, detail: `${found.file}: ${found.text.length} characters` };
  }),

  check('code_of_conduct', 'Code of conduct sets expectations', 6, ({ root }) => {
    const found = readAny(root, COC_RE);
    if (!found) return { ok: false, detail: 'no CODE_OF_CONDUCT file' };
    if (found.text.length < 500) {
      return { ok: false, detail: `${found.file}: only ${found.text.length} characters (needs 500+)` };
    }
    return { ok: true, detail: `${found.file}: ${found.text.length} characters` };
  }),

  check('security', 'SECURITY.md tells people how to report issues', 6, ({ root }) => {
    const found = readAny(root, SECURITY_RE);
    if (!found) return { ok: false, detail: 'no SECURITY file' };
    if (found.text.length < 200) {
      return { ok: false, detail: `${found.file}: only ${found.text.length} characters (needs 200+)` };
    }
    return { ok: true, detail: `${found.file}: ${found.text.length} characters` };
  }),

  check('ci', 'Continuous integration runs on every change', 12, ({ root }) => {
    const workflows = listDir(root, '.github/workflows').filter(
      (entry) => entry.isFile() && /\.ya?ml$/i.test(entry.name),
    );
    if (workflows.length === 0) {
      return { ok: false, detail: 'no workflow files in .github/workflows' };
    }
    return { ok: true, detail: `${workflows.length} workflow file(s): ${workflows.map((w) => w.name).join(', ')}` };
  }),

  check('issue_templates', 'Issue templates guide good bug reports', 8, ({ root }) => {
    const templates = listDir(root, '.github/ISSUE_TEMPLATE').filter(
      (entry) => entry.isFile() && !/^config\.ya?ml$/i.test(entry.name),
    );
    if (templates.length < 2) {
      return { ok: false, detail: `${templates.length} issue template(s) in .github/ISSUE_TEMPLATE (needs 2+)` };
    }
    return { ok: true, detail: `${templates.length} issue templates` };
  }),

  check('pr_template', 'Pull request template asks for context', 6, ({ root }) => {
    const file = findFileIn(root, PR_TEMPLATE_RE, TEMPLATE_DIRS);
    return file
      ? { ok: true, detail: file }
      : { ok: false, detail: 'no pull request template in the repository, docs/ or .github/' };
  }),

  check('gitignore', '.gitignore keeps local noise out of commits', 4, ({ root }) => {
    const file = findFile(root, GITIGNORE_RE);
    if (!file) return { ok: false, detail: 'no .gitignore file' };
    const text = readText(root, file) ?? '';
    const lines = meaningfulLines(text);
    if (lines < 3) return { ok: false, detail: `${file}: only ${lines} entries (needs 3+)` };
    return { ok: true, detail: `${file}: ${lines} entries` };
  }),

  check('changelog', 'CHANGELOG records what changed and when', 6, ({ root }) => {
    const found = readAny(root, CHANGELOG_RE, ['.']);
    if (!found) return { ok: false, detail: 'no CHANGELOG file at the repository root' };
    const problems = documentProblems(found.text, { minLength: 300, sections: 1 });
    return problems.length > 0
      ? { ok: false, detail: `${found.file}: ${problems.join('; ')}` }
      : { ok: true, detail: `${found.file}: ${found.text.length} characters` };
  }),

  check('manifest', 'package.json is valid and versioned', 6, ({ root }) => {
    const file = findFile(root, /^package\.json$/);
    if (!file) return { ok: false, detail: 'no package.json at the repository root' };

    const text = readText(root, file);
    let manifest;
    try {
      manifest = JSON.parse(text);
    } catch (error) {
      return { ok: false, detail: `${file}: invalid JSON (${error.message})` };
    }

    const missing = ['name', 'version'].filter((key) => typeof manifest[key] !== 'string');
    if (missing.length > 0) {
      return { ok: false, detail: `${file}: missing ${missing.join(', ')}` };
    }
    return { ok: true, detail: `${file}: ${manifest.name}@${manifest.version}` };
  }),

  check('tests', 'Automated tests exist', 8, ({ root }) => {
    const tests = listFilesRecursive(root, '.').filter((file) => TEST_FILE_RE.test(file));
    if (tests.length === 0) return { ok: false, detail: 'no *.test.js or *.spec.js files found' };
    return { ok: true, detail: `${tests.length} test file(s)` };
  }),
];

/** Total weight of every check (always 100). */
export const TOTAL_WEIGHT = CHECKS.reduce((sum, item) => sum + item.weight, 0);
