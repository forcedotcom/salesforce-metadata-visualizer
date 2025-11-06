/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { ILogger, LogLevel } from 'salesforce-metadata-visualizer-core';

/**
 * VS Code implementation of ILogger using OutputChannel for previewer
 */
export class PreviewerLogger implements ILogger {
  private outputChannel: vscode.OutputChannel;
  private currentLevel: LogLevel = LogLevel.Info;
  private prefix: string = '';

  constructor(debug: boolean = false) {
    this.outputChannel = vscode.window.createOutputChannel('Salesforce Metadata Previewer');
    this.currentLevel = debug ? LogLevel.Debug : LogLevel.Info;
  }

  debug(message: string, ...args: any[]): void {
    if (this.currentLevel <= LogLevel.Debug) {
      this.log('DEBUG', message, ...args);
    }
  }

  info(message: string, ...args: any[]): void {
    if (this.currentLevel <= LogLevel.Info) {
      this.log('INFO', message, ...args);
    }
  }

  warn(message: string, ...args: any[]): void {
    if (this.currentLevel <= LogLevel.Warn) {
      this.log('WARN', message, ...args);
    }
  }

  error(message: string, ...args: any[]): void {
    if (this.currentLevel <= LogLevel.Error) {
      this.log('ERROR', message, ...args);
    }
  }

  success(message: string, ...args: any[]): void {
    if (this.currentLevel <= LogLevel.Info) {
      this.log('SUCCESS', message, ...args);
    }
  }

  log(level: string, message: string, ...args: any[]): void {
    const timestamp = new Date().toISOString();
    const prefixStr = this.prefix ? `[${this.prefix}] ` : '';
    const formattedMessage = `[${timestamp}] [${level}] ${prefixStr}${message}`;

    this.outputChannel.appendLine(formattedMessage);

    if (args.length > 0) {
      args.forEach((arg) => {
        if (typeof arg === 'object') {
          this.outputChannel.appendLine(JSON.stringify(arg, null, 2));
        } else {
          this.outputChannel.appendLine(String(arg));
        }
      });
    }
  }

  setLevel(level: LogLevel): void {
    this.currentLevel = level;
  }

  getLevel(): LogLevel {
    return this.currentLevel;
  }

  createChild(prefix: string): ILogger {
    const child = new PreviewerLogger(this.currentLevel === LogLevel.Debug);
    child.outputChannel = this.outputChannel;
    child.currentLevel = this.currentLevel;
    child.prefix = this.prefix ? `${this.prefix}:${prefix}` : prefix;
    return child;
  }
}
