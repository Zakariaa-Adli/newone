import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { audit } from '../src/index.js';
import { CHECKS, TOTAL_WEIGHT } from '../src/checks.js';

const README = `# demo-project

A short description of the project that explains what problem it solves and
who it is for, written so that a first-time visitor understands it in one
read-through without having to dig through the source code.

## Installation

\`\`\`sh
npm install demo-project
\`\`\`

## Usage

\`\`\`js
import { demo } from 'demo-project';
demo();
\`\`\`
`;

const LICENSE = `MIT License

Copyright (c) 2026 Example Author

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
`;

const CONTRIBUTING = `# Contributing

Thanks for your interest in improving this project.

## Getting started

1. Fork the repository and create a branch from \`main\`.
2. Install dependencies with \`npm install\`.
3. Make your change with tests covering the new behaviour.
4. Run \`npm test\` and make sure the whole suite passes.
5. Open a pull request describing the problem and the solution.

## Style

Keep pull requests small and focused. Explain *why* a change is needed, not
only *what* changed, and update the documentation when behaviour changes.
`;

const CODE_OF_CONDUCT = `# Code of Conduct

## Our pledge

We pledge to make participation in this project a harassment-free experience
for everyone, regardless of age, body size, visible or invisible disability,
ethnicity, sex characteristics, gender identity and expression, level of
experience, education, socio-economic status, nationality, personal
appearance, race, caste, color, religion, or sexual identity and orientation.

## Our standards

Examples of behavior that contributes to a positive environment:

* Being respectful of differing opinions and viewpoints
* Gracefully accepting constructive criticism
* Focusing on what is best for the community

Examples of unacceptable behavior include:

* The use of sexualized language or imagery
* Trolling, insulting or derogatory comments
* Public or private harassment

## Enforcement

Instances of abusive, harassing, or otherwise unacceptable behavior may be
reported to the project maintainers. All complaints will be reviewed and
investigated promptly and fairly.
`;

const SECURITY = `# Security policy

## Supported versions

Only the latest release on \`main\` receives security fixes.

## Reporting a vulnerability

Please do not report security vulnerabilities through public issues. Instead
email the maintainers with a description of the issue, the steps required to
reproduce it, and any known impact. We will acknowledge receipt within three
working days and keep you informed until a fix is released.
`;

const CHANGELOG = `# Changelog

All notable changes to this project are documented in this file.

## [0.1.0] - 2026-12-16

### Added

- Initial \`audit()\` API that runs community-health checks against a repository.
- README, license, contributing, conduct, security, changelog, CI, template,
  ignore-file, manifest and test checks with a weighted score.
`;

const PACKAGE_JSON = JSON.stringify({ name: 'demo-project', version: '1.0.0' }, null, 2);

/** Every file a fully healthy repository needs. */
function completeRepositoryFiles() {
  return {
    'README.md': README,
    'LICENSE': LICENSE,
    'CONTRIBUTING.md': CONTRIBUTING,
    'CODE_OF_CONDUCT.md': CODE_OF_CONDUCT,
    'SECURITY.md': SECURITY,
    'CHANGELOG.md': CHANGELOG,
    'package.json': PACKAGE_JSON,
    '.gitignore': 'node_modules/\ncoverage/\n.env\n*.log\n',
    '.github/workflows/ci.yml': 'name: ci\non: [push]\njobs: test:\n  runs-on: ubuntu-latest\n  steps:\n    - uses: actions/checkout@v4\n',
    '.github/ISSUE_TEMPLATE/bug_report.md': '# Bug report\n\nWhat happened?\n',
    '.github/ISSUE_TEMPLATE/feature_request.md': '# Feature request\n\nWhat would you like?\n',
    '.github/PULL_REQUEST_TEMPLATE.md': '## Why\n\n## What\n',
    'test/example.test.js': "import test from 'node:test';\ntest('works', () => {});\n",
  };
}

function withFixture(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-health-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [rel, content] of Object.entries(files)) {
    const target = path.join(dir, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  return dir;
}

test('checks are unique, weighted and add up to 100', () => {
  const ids = CHECKS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, 'check ids must be unique');
  assert.equal(TOTAL_WEIGHT, 100);
  for (const item of CHECKS) {
    assert.equal(typeof item.title, 'string');
    assert.ok(item.weight > 0, `${item.id} needs a positive weight`);
  }
});

test('an empty repository scores 0', (t) => {
  const dir = withFixture(t, {});
  const report = audit(dir, { checks: CHECKS });

  assert.equal(report.score, 0);
  assert.equal(report.passed, 0);
  assert.equal(report.failed, CHECKS.length);
  assert.match(report.results.find((r) => r.id === 'readme').detail, /no README/);
});

test('a complete repository scores 100', (t) => {
  const dir = withFixture(t, completeRepositoryFiles());
  const report = audit(dir, { checks: CHECKS });

  const failures = report.results.filter((result) => !result.ok);
  assert.deepEqual(failures, [], `expected no failures, got ${JSON.stringify(failures)}`);
  assert.equal(report.score, 100);
});

test('a thin README fails the readme check', (t) => {
  const files = completeRepositoryFiles();
  files['README.md'] = '# demo\n';
  const dir = withFixture(t, files);

  const report = audit(dir, { checks: CHECKS });
  const readme = report.results.find((result) => result.id === 'readme');

  assert.equal(readme.ok, false);
  assert.match(readme.detail, /characters/);
  assert.equal(report.score, 80);
});

test('missing CI workflows fail the ci check', (t) => {
  const files = completeRepositoryFiles();
  delete files['.github/workflows/ci.yml'];
  const dir = withFixture(t, files);

  const report = audit(dir, { checks: CHECKS });
  const ci = report.results.find((result) => result.id === 'ci');

  assert.equal(ci.ok, false);
  assert.match(ci.detail, /\.github\/workflows/);
});

test('a single issue template is not enough', (t) => {
  const files = completeRepositoryFiles();
  delete files['.github/ISSUE_TEMPLATE/feature_request.md'];
  const dir = withFixture(t, files);

  const report = audit(dir, { checks: CHECKS });
  const templates = report.results.find((result) => result.id === 'issue_templates');

  assert.equal(templates.ok, false);
  assert.match(templates.detail, /needs 2/);
});

test('a broken package.json fails the manifest check', (t) => {
  const files = completeRepositoryFiles();
  files['package.json'] = '{ "name": "demo", ';
  const dir = withFixture(t, files);

  const report = audit(dir, { checks: CHECKS });
  const manifest = report.results.find((result) => result.id === 'manifest');

  assert.equal(manifest.ok, false);
  assert.match(manifest.detail, /invalid JSON/);
});

test('tests are discovered in subfolders but not inside node_modules', (t) => {
  const files = completeRepositoryFiles();
  files['src/deep/nested.test.js'] = "test('nested', () => {});\n";
  files['node_modules/dependency/test/dependency.test.js'] = "test('ignored', () => {});\n";
  const dir = withFixture(t, files);

  const report = audit(dir, { checks: CHECKS });
  const tests = report.results.find((result) => result.id === 'tests');

  assert.equal(tests.ok, true);
  assert.match(tests.detail, /2 test file/);
});
