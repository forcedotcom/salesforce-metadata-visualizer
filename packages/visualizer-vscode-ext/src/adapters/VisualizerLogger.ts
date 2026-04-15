/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { ILogger, LogLevel } from '@salesforce/metadata-core-sdk';

/**
 * VS Code implementation of ILogger using OutputChannel.
 *
 * Uses a static singleton OutputChannel so that only one "Metadata Visualizer"
 * entry appears in the VS Code Output dropdown, regardless of how many logger instances
 * (root or child) are created.
 */
export class VisualizerLogger implements ILogger {
  private static sharedChannel: vscode.OutputChannel | undefined;

  private outputChannel: vscode.OutputChannel;
  private currentLevel: LogLevel = LogLevel.Info;
  private prefix: string = '';

  constructor(debug: boolean = false) {
    if (!VisualizerLogger.sharedChannel) {
      VisualizerLogger.sharedChannel = vscode.window.createOutputChannel('Metadata Visualizer');
    }
    this.outputChannel = VisualizerLogger.sharedChannel;
    this.currentLevel = debug ? LogLevel.Debug : LogLevel.Info;
  }

  debug(message: string, ...args: unknown[]): void {
    if (this.currentLevel <= LogLevel.Debug) {
      this.log(LogLevel.Debug, message, ...args);
    }
  }

  info(message: string, ...args: unknown[]): void {
    if (this.currentLevel <= LogLevel.Info) {
      this.log(LogLevel.Info, message, ...args);
    }
  }

  warn(message: string, ...args: unknown[]): void {
    if (this.currentLevel <= LogLevel.Warn) {
      this.log(LogLevel.Warn, message, ...args);
    }
  }

  error(message: string, ...args: unknown[]): void {
    if (this.currentLevel <= LogLevel.Error) {
      this.log(LogLevel.Error, message, ...args);
    }
  }

  success(message: string, ...args: unknown[]): void {
    if (this.currentLevel <= LogLevel.Info) {
      this.log(LogLevel.Success, message, ...args);
    }
  }

  log(level: LogLevel, message: string, ...args: unknown[]): void {
    const timestamp = new Date().toISOString();
    const prefixStr = this.prefix ? `[${this.prefix}] ` : '';
    const formattedMessage = `[${timestamp}] [${level.toUpperCase()}] ${prefixStr}${message}`;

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
    const child = new VisualizerLogger(this.currentLevel === LogLevel.Debug);
    child.currentLevel = this.currentLevel;
    child.prefix = this.prefix ? `${this.prefix}:${prefix}` : prefix;
    return child;
  }

  /** Reset static state — used during deactivation and test isolation. */
  static reset(): void {
    VisualizerLogger.sharedChannel = undefined;
  }
}
