/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Architecture test helpers for enforcing import and dependency boundaries.
 *
 * Used by architecture.test.ts to:
 * - Scan source files under a package root
 * - Detect banned package imports (static, require, dynamic import)
 * - Detect banned string patterns in lines (e.g. relative cross-plugin paths)
 * - Apply glob-style exclude patterns and explicit file exclusions
 * - Report violations with file, line, and suggested fix
 *
 * Glob patterns supported: ** (any path), * (one segment), {a,b} (alternatives).
 * Paths are normalized to forward slashes before matching.
 */

import * as fs from 'fs';
import * as path from 'path';
import { glob } from 'glob';

/**
 * Configuration for a single architecture rule (one "suite" in the test).
 */
export interface SuiteConfig {
  /** Human-readable description shown in violation messages */
  description: string;
  /** Package names that must not appear in import/require (e.g. 'fs', '@salesforce/foo') */
  bannedPackages?: string[];
  /** String patterns that must not appear in a line (e.g. '../object' for cross-plugin imports) */
  bannedPatterns?: string[];
  /** Glob patterns for paths to skip entirely (e.g. patterns for __tests__ or scripts dirs) */
  excludePatterns: string[];
  /** Exact path substrings for files to skip (temporary allowlist; prefer fixing the code) */
  excludeFiles: string[];
  /** Optional message shown after the violation list (e.g. how to fix) */
  errorMessage?: string;
}

/**
 * Full architecture config: a map of suite name -> SuiteConfig.
 * Each suite is run independently and reported separately.
 */
export interface ArchitectureConfig {
  suites: Record<string, SuiteConfig>;
}

/**
 * A single violation: one line in one file that broke a rule.
 */
export interface Violation {
  /** Path relative to package root */
  file: string;
  /** 1-based line number */
  line: number;
  /** Trimmed line content */
  content: string;
  /** Set when violation is from bannedPackages */
  package?: string;
  /** Set when violation is from bannedPatterns */
  pattern?: string;
}

/** Placeholder for ** in glob (non-control char so ESLint no-control-regex is satisfied) */
const GLOBSTAR_PLACEHOLDER = '\u200B';

/**
 * Converts a glob-style pattern into a regex string for matching file paths.
 *
 * Supported syntax:
 * - **  = match zero or more path segments (any characters including /)
 * - *   = match one path segment (any characters except /)
 * - {a,b} = match one of the comma-separated options (e.g. {ts,js} for .ts or .js)
 *
 * Order of replacement matters: ** is stashed first so that * doesn't consume it;
 * then . is escaped; then the placeholder is turned into .* last so that dot isn't escaped.
 *
 * @param pattern - Glob pattern (e.g. double-asterisk slash __tests__ for test dirs, or *.test.{ts,js})
 * @returns Regex source string; caller wraps in start/end anchors for full path match
 */
function globToRegex(pattern: string): string {
  return pattern
    .replace(/\\/g, '/') // normalize backslashes to forward slashes (Windows)
    .replace(/\*\*/g, GLOBSTAR_PLACEHOLDER) // stash ** so next step doesn't turn it into [^/]*
    .replace(/\*/g, '[^/]*') // * = one path segment (no slashes)
    .replace(/\{([^}]+)\}/g, (_, group) => {
      // {ts,js} -> (ts|js); escape dots in each option
      const options = group.split(',').map((s: string) => s.trim());
      return `(${options.map((o: string) => o.replace(/\./g, '\\.')).join('|')})`;
    })
    .replace(/\./g, '\\.') // escape literal dots (e.g. .test .ts)
    .replace(new RegExp(GLOBSTAR_PLACEHOLDER, 'g'), '.*'); // ** = any characters including /
}

/**
 * Returns true if the file path matches the glob pattern (full path match).
 *
 * The path is normalized to forward slashes. The pattern is converted via globToRegex
 * and anchored at both ends (^...$), so the entire path must match.
 *
 * @param filePath - Path to check (relative or absolute; backslashes normalized)
 * @param pattern - Glob pattern (e.g. pattern for __tests__ dir or one segment wildcard)
 * @returns true if the path matches, false otherwise (or if regex construction fails)
 */
export function matchPattern(filePath: string, pattern: string): boolean {
  const normalizedPath = filePath.replace(/\\/g, '/');
  const regexStr = globToRegex(pattern);
  try {
    const regex = new RegExp(`^${regexStr}$`);
    return regex.test(normalizedPath);
  } catch {
    return false;
  }
}

/**
 * Returns true if the file should be excluded from architecture checks.
 *
 * A file is excluded if:
 * 1. Its path matches any of the glob patterns in excludePatterns, or
 * 2. Its path includes any of the strings in excludeFiles (substring match).
 *
 * Use excludePatterns for broad rules (e.g. all __tests__); use excludeFiles for
 * a temporary allowlist of specific files until they are refactored.
 *
 * @param relativePath - File path relative to package root
 * @param excludePatterns - Glob patterns (e.g. patterns that match __tests__ or scripts dirs)
 * @param excludeFiles - Path substrings (e.g. 'core/PluginManager.ts')
 */
export function isExcluded(
  relativePath: string,
  excludePatterns: string[],
  excludeFiles: string[]
): boolean {
  const normalizedPath = relativePath.replace(/\\/g, '/');
  for (const pattern of excludePatterns) {
    if (matchPattern(normalizedPath, pattern)) {
      return true;
    }
  }
  return excludeFiles.some((exclusion) => normalizedPath.includes(exclusion.replace(/\\/g, '/')));
}

/**
 * Detects if a line contains an import/require of one of the banned packages.
 *
 * Checks for (with single or double quotes):
 * - ES static:  import ... from 'pkg'
 * - CommonJS:  require('pkg')
 * - Dynamic:   import('pkg') or import('pkg' + ...)
 *
 * Does not parse the AST; uses string inclusion, so avoid banning substrings
 * that could appear in comments or unrelated strings.
 *
 * @param line - One line of source code (will be trimmed)
 * @param bannedPackages - Package names to forbid (e.g. ['fs', 'node:fs'])
 * @returns The matched package name, or null if none
 */
export function checkForBannedImport(line: string, bannedPackages: string[]): string | null {
  const trimmedLine = line.trim();

  for (const pkg of bannedPackages) {
    const singleQuoted = `'${pkg}'`;
    const doubleQuoted = `"${pkg}"`;

    if (trimmedLine.includes(singleQuoted) || trimmedLine.includes(doubleQuoted)) {
      if (
        trimmedLine.includes(`from ${singleQuoted}`) ||
        trimmedLine.includes(`from ${doubleQuoted}`) ||
        trimmedLine.includes(`require(${singleQuoted})`) ||
        trimmedLine.includes(`require(${doubleQuoted})`) ||
        trimmedLine.includes(`import(${singleQuoted})`) ||
        trimmedLine.includes(`import(${doubleQuoted})`) ||
        trimmedLine.includes(`import(${singleQuoted}.`) ||
        trimmedLine.includes(`import(${doubleQuoted}.`)
      ) {
        return pkg;
      }
    }
  }

  return null;
}

/**
 * Detects if a line contains a banned substring pattern (e.g. relative path to another plugin).
 *
 * The pattern is converted to a regex: . and * are escaped, ** becomes .*.
 * So bannedPatterns like '../object' will match lines containing that substring.
 * Used for rules that are not package names (e.g. no cross-plugin relative imports).
 *
 * @param line - One line of source code (will be trimmed)
 * @param bannedPatterns - Literal patterns to forbid (e.g. ['../object', '../flow'])
 * @returns The matched pattern, or null if none
 */
export function checkForBannedPattern(line: string, bannedPatterns: string[]): string | null {
  const trimmedLine = line.trim();
  for (const pattern of bannedPatterns) {
    const regex = patternToRegex(pattern);
    if (regex && regex.test(trimmedLine)) {
      return pattern;
    }
  }
  return null;
}

/**
 * Converts a simple pattern string into a RegExp for line matching.
 *
 * Used by checkForBannedPattern. Escapes dot and star for regex; double-asterisk becomes .*
 * so we can match substrings in a line (e.g. relative path in an import). The pattern
 * [^'"]* means "any character except quote" for import path segments.
 *
 * @param pattern - Literal pattern (e.g. '../object')
 * @returns RegExp or null if construction fails
 */
function patternToRegex(pattern: string): RegExp | null {
  try {
    const escaped = pattern
      .replace(/\./g, '\\.') // literal dot
      .replace(/\*\*/g, '.*') // ** = any chars
      .replace(/\*/g, '[^\'"]*'); // * = any chars except single/double quote (for import paths)
    return new RegExp(escaped);
  } catch {
    return null;
  }
}

/**
 * Finds all TypeScript/JavaScript source files under packageRoot.
 *
 * Includes .ts, .js, .tsx, .jsx. Excludes node_modules, dist, out, and build.
 * Returns absolute file paths. Used as the input for validateSuite.
 *
 * @param packageRoot - Directory to scan (e.g. path to src)
 * @returns Absolute paths of matching files
 */
export async function scanSourceFiles(packageRoot: string): Promise<string[]> {
  const files = await glob('**/*.{ts,js,tsx,jsx}', {
    cwd: packageRoot,
    ignore: ['**/node_modules/**', '**/dist/**', '**/out/**', '**/build/**'],
    absolute: true,
  });
  return files;
}

/**
 * Runs one suite against the given file list: applies exclusions, then checks
 * each non-excluded file for banned imports and banned patterns.
 *
 * Files in suite.excludePatterns or suite.excludeFiles are skipped. For each
 * remaining file, every line is checked against bannedPackages (if set) and
 * bannedPatterns (if set). Each hit is recorded as a Violation.
 *
 * @param packageRoot - Root used to compute relative paths in violations
 * @param sourceFiles - Absolute paths (e.g. from scanSourceFiles)
 * @param suiteName - Name of the suite (for reference)
 * @param suite - Rule config (banned lists, exclusions)
 * @returns List of violations for this suite
 */
export function validateSuite(
  packageRoot: string,
  sourceFiles: string[],
  suiteName: string,
  suite: SuiteConfig
): Violation[] {
  const violations: Violation[] = [];

  for (const file of sourceFiles) {
    const relativePath = path.relative(packageRoot, file);
    if (isExcluded(relativePath, suite.excludePatterns, suite.excludeFiles)) {
      continue;
    }

    const content = fs.readFileSync(file, 'utf-8');
    const lines = content.split('\n');

    lines.forEach((line, index) => {
      if (suite.bannedPackages?.length) {
        const bannedPackage = checkForBannedImport(line, suite.bannedPackages);
        if (bannedPackage) {
          violations.push({
            file: relativePath,
            line: index + 1,
            content: line.trim(),
            package: bannedPackage,
          });
        }
      }
      if (suite.bannedPatterns?.length) {
        const bannedPattern = checkForBannedPattern(line, suite.bannedPatterns);
        if (bannedPattern) {
          violations.push({
            file: relativePath,
            line: index + 1,
            content: line.trim(),
            pattern: bannedPattern,
          });
        }
      }
    });
  }

  return violations;
}

/**
 * Runs all suites in config: scans packageRoot once, then runs each suite
 * and collects violations per suite name.
 *
 * @param packageRoot - Root directory to scan and relativize paths from
 * @param config - Full architecture config (map of suite name -> SuiteConfig)
 * @returns Map of suite name -> list of violations (empty array if none)
 */
export async function validateArchitecture(
  packageRoot: string,
  config: ArchitectureConfig
): Promise<Record<string, Violation[]>> {
  const sourceFiles = await scanSourceFiles(packageRoot);
  const results: Record<string, Violation[]> = {};

  for (const [suiteName, suite] of Object.entries(config.suites)) {
    results[suiteName] = validateSuite(packageRoot, sourceFiles, suiteName, suite);
  }

  return results;
}

/**
 * Formats a list of violations into a single string suitable for throwing
 * as an Error message or logging. Includes suite description, file:line,
 * line content, and package/pattern that was violated; appends suite.errorMessage
 * and a hint about excludeFiles.
 *
 * @param suiteName - Name of the suite that failed
 * @param suite - Suite config (description, errorMessage)
 * @param violations - List of violations from validateSuite
 * @returns Multi-line string (no trailing newline)
 */
export function reportViolations(
  suiteName: string,
  suite: SuiteConfig,
  violations: Violation[]
): string {
  const lines = [
    `\nArchitecture Violation: ${suite.description}`,
    '',
    `Found ${violations.length} violation(s) in suite '${suiteName}':`,
    '',
    ...violations.map((v) => {
      const detail = v.package ? `Package: ${v.package}` : `Pattern: ${v.pattern}`;
      return `  ${v.file}:${v.line}\n    ${v.content}\n    ${detail}`;
    }),
    '',
  ];
  if (suite.errorMessage) {
    lines.push(`${suite.errorMessage}`);
  }
  lines.push('   Add file to excludeFiles in architecture config if this is temporary.');
  return lines.join('\n');
}
