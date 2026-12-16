/**
 * Command line interface for `repo-health`.
 *
 * `run()` never throws for user errors: it prints the problem, returns an
 * exit code and lets the caller decide what to do with it.
 *
 * Exit codes:
 *   0 - the audit ran (and met --min-score, when one was given)
 *   1 - the audit ran but scored below --min-score
 *   2 - the command line was invalid
 */

import path from 'node:path';

import { audit, CHECKS, VERSION, meetsThreshold } from './index.js';
import { renderJson, renderText } from './report.js';

export const USAGE = `Usage: repo-health [options]

Audit a repository's community health files and print a weighted score.

Options:
  -p, --path <dir>      repository to audit (default: current directory)
  -f, --format <fmt>    output format: text or json (default: text)
  -m, --min-score <n>   exit 1 when the score is below n (0-100)
  -h, --help            show this help and exit
  -V, --version         show the version and exit`;

/** Raised for invalid command lines. */
export class UsageError extends Error {}

const FORMATS = ['text', 'json'];

/**
 * Parse command line arguments.
 *
 * @param {string[]} argv arguments after the program name
 * @param {{cwd?: string}} [io]
 * @returns {{path: string, format: string, minScore: number|null, help: boolean, version: boolean}}
 * @throws {UsageError} when the arguments are not valid
 */
export function parseArgs(argv, io = {}) {
  const cwd = io.cwd ?? process.cwd();
  const options = { path: cwd, format: 'text', minScore: null, help: false, version: false };

  const valueFor = (flag, index) => {
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('-')) {
      throw new UsageError(`${flag} requires a value`);
    }
    return value;
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    switch (arg) {
      case '-h':
      case '--help':
        options.help = true;
        break;
      case '-V':
      case '--version':
        options.version = true;
        break;
      case '-p':
      case '--path':
        options.path = valueFor(arg, index);
        index += 1;
        break;
      case '-f':
      case '--format':
        options.format = valueFor(arg, index);
        index += 1;
        break;
      case '-m':
      case '--min-score': {
        const raw = valueFor(arg, index);
        index += 1;
        if (!/^\d+(\.\d+)?$/.test(raw)) {
          throw new UsageError(`${arg} must be a number between 0 and 100, got "${raw}"`);
        }
        options.minScore = Number(raw);
        if (options.minScore > 100) {
          throw new UsageError(`${arg} must be between 0 and 100, got "${raw}"`);
        }
        break;
      }
      default:
        throw new UsageError(`unknown option: ${arg}`);
    }
  }

  if (!FORMATS.includes(options.format)) {
    throw new UsageError(`unknown format: "${options.format}" (expected ${FORMATS.join(' or ')})`);
  }

  return options;
}

/**
 * Run the CLI.
 *
 * @param {string[]} argv arguments after the program name
 * @param {{stdout?: {write(s: string): void}, stderr?: {write(s: string): void}, cwd?: string}} [io]
 * @returns {number} process exit code
 */
export function run(argv, io = {}) {
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;
  const cwd = io.cwd ?? process.cwd();

  let options;
  try {
    options = parseArgs(argv, { cwd });
  } catch (error) {
    if (error instanceof UsageError) {
      stderr.write(`${error.message}\n\n${USAGE}\n`);
      return 2;
    }
    throw error;
  }

  if (options.help) {
    stdout.write(`${USAGE}\n`);
    return 0;
  }

  if (options.version) {
    stdout.write(`${VERSION}\n`);
    return 0;
  }

  const report = audit(path.resolve(cwd, options.path), { checks: CHECKS });
  const output = options.format === 'json' ? renderJson(report) : renderText(report);
  stdout.write(`${output}\n`);

  if (options.minScore !== null && !meetsThreshold(report, options.minScore)) {
    return 1;
  }

  return 0;
}
