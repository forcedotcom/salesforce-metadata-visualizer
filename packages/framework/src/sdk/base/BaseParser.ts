/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as fs from 'fs';
import { IMetadataParser, ValidationResult } from '../contracts/IMetadataParser';
import { SalesforceXMLParser } from '../utils/xmlParser';
import { Logger } from '../utils/logger';

/**
 * Base class for metadata parsers
 * Provides common functionality for parsing XML files
 */
export abstract class BaseParser<TData> implements IMetadataParser<TData> {
  protected xmlParser: SalesforceXMLParser;
  protected logger: Logger;

  constructor(loggerPrefix: string) {
    this.xmlParser = new SalesforceXMLParser();
    this.logger = new Logger(loggerPrefix);
  }

  /**
   * Parse a single metadata file
   * Implement this method in your parser
   */
  abstract parse(filePath: string): Promise<TData>;

  /**
   * Parse multiple files
   * Default implementation parses each file individually
   */
  async parseMultiple(filePaths: string[]): Promise<TData[]> {
    const results: TData[] = [];
    for (const filePath of filePaths) {
      try {
        const data = await this.parse(filePath);
        results.push(data);
      } catch (error) {
        this.logger.error(`Failed to parse ${filePath}:`, error);
      }
    }
    return results;
  }

  /**
   * Validate parsed data
   * Override this method to add validation logic
   */
  validate(_data: TData): ValidationResult {
    return { valid: true };
  }

  /**
   * Read file content
   */
  protected readFile(filePath: string): string {
    return fs.readFileSync(filePath, 'utf-8');
  }

  /**
   * Check if file exists
   */
  protected fileExists(filePath: string): boolean {
    return fs.existsSync(filePath);
  }
}
