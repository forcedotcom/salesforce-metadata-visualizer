/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

/**
 * Platform types supported by the framework
 */
export enum PlatformType {
  VSCode = 'vscode',
  Node = 'node',
  Browser = 'browser',
  CLI = 'cli',
}

/**
 * Common result type for async operations
 */
export interface Result<T, E = Error> {
  success: boolean;
  data?: T;
  error?: E;
}

/**
 * File metadata
 */
export interface FileMetadata {
  path: string;
  fileName: string;
  extension: string;
  size: number;
  lastModified: Date;
}

/**
 * Configuration value types
 */
export type ConfigValue = string | number | boolean | string[] | Record<string, unknown>;
