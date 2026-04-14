/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IMetadataParser } from './IMetadataParser.js';
import { IPlatformContext } from '../../abstractions/core/IPlatformContext.js';

/**
 * Extended parser contract for parsers that require platform context
 *
 * Use this when a parser needs access to file system, logger, or telemetry
 * beyond what's provided through parse() parameters.
 *
 * @example
 * ```typescript
 * class MyParser implements IContextAwareParser<MyData> {
 *   private context?: IPlatformContext;
 *
 *   setPlatformContext(context: IPlatformContext): void {
 *     this.context = context;
 *   }
 *
 *   async parse(filePath: string, versionInfo: VersionInfo): Promise<MyData> {
 *     // Can now access this.context.logger, this.context.fileSystem, etc.
 *   }
 * }
 * ```
 */
export interface IContextAwareParser<TData> extends IMetadataParser<TData> {
  /**
   * Set platform context for the parser
   *
   * Called by the framework during plugin initialization to provide
   * access to platform services (logger, file system, telemetry).
   *
   * @param context - Platform context providing file system, logger, etc.
   */
  setPlatformContext(context: IPlatformContext): void;
}
