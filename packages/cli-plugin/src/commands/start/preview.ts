/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { SfCommand, Flags } from '@salesforce/sf-plugins-core';
import { Messages } from '@salesforce/core';
import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import {
  IComponentRuntime,
  PreviewCliCommand,
} from 'salesforce-metadata-visualizer-core';
// Import from CLI-safe export to avoid webview template loading
import { getAllRuntimesWithCli } from 'salesforce-metadata-plugins-previewer/cli';

Messages.importMessagesDirectoryFromMetaUrl(import.meta.url);
const messages = Messages.loadMessages('@salesforce/plugin-metadata-preview', 'start.preview');

/**
 * Result type for the preview command
 *
 * This structure is returned both for:
 * - Terminal output (human-readable)
 * - --json flag (programmatic use)
 */
export interface PreviewResult {
  success: boolean;
  command: PreviewCliCommand;
  serverUrl: string;
  /**
   * Intended port number (from runtime.defaultPort)
   * Note: Actual port may differ if this port is busy (check server logs for actual port)
   */
  port?: number;
  /**
   * Process ID of spawned server (when --execute is used)
   * Note: This is the wrapper shell PID. The actual dev server runs as a child process.
   */
  pid?: number;
  message?: string;
}

/**
 * Runtime Discovery and Command Registry
 *
 * Dynamically discovers runtimes with CLI support from plugins package.
 * Uses the CLI-safe export (salesforce-metadata-plugins-previewer/cli) to avoid loading webview templates.
 *
 * **Extensibility**: To add new runtime types (Vue, Angular, etc.):
 * 1. Create the runtime in plugins repo (e.g., VueRuntime with cliAdapter)
 * 2. Add `new VueRuntime(logger)` to getAllRuntimesWithCli() in plugins/packages/previewer/src/cli.ts
 * 3. That's it! NO framework code changes needed.
 */
class RuntimeDiscovery {
  private static cachedRuntimes: IComponentRuntime[] | undefined;

  /**
   * Get all runtimes with CLI support
   * Runtimes are discovered from plugins package, cached after first call
   */
  static getRuntimes(): IComponentRuntime[] {
    if (!this.cachedRuntimes) {
      this.cachedRuntimes = getAllRuntimesWithCli();
    }
    // Non-null assertion safe because we initialize above
    return this.cachedRuntimes!;
  }

  /**
   * Find runtime by type ID
   */
  static findRuntime(type: string): IComponentRuntime | undefined {
    return this.getRuntimes().find((r) => r.id.toLowerCase() === type.toLowerCase());
  }

  /**
   * Get supported runtime type IDs
   */
  static getSupportedTypes(): string[] {
    return this.getRuntimes().map((r) => r.id);
  }
}

/**
 * SF Start Preview Command
 *
 * Unified entry point for starting preview servers for different component types.
 * Routes to appropriate runtime commands based on the --type flag.
 *
 * This command provides a consistent CLI interface across different preview types
 * (React, LWC, etc.) by mapping to their underlying development server commands.
 *
 * Usage:
 *   sf start preview --file-path <path> --type <type>
 *
 * Examples:
 *   sf start preview --file-path force-app/main/default/lwc/myComponent/myComponent.js --type lwc --target-org myOrg
 *   sf start preview --file-path src/components/App.tsx --type react --execute
 */
export default class StartPreview extends SfCommand<PreviewResult> {
  public static readonly summary = messages.getMessage('summary');
  public static readonly description = messages.getMessage('description');
  public static readonly examples = messages.getMessages('examples');

  public static readonly flags = {
    'file-path': Flags.string({
      char: 'f',
      summary: messages.getMessage('flags.file-path.summary'),
      required: true,
    }),
    type: Flags.string({
      char: 't',
      summary: messages.getMessage('flags.type.summary'),
      required: true,
    }),
    'target-org': Flags.string({
      char: 'o',
      summary: messages.getMessage('flags.target-org.summary'),
      required: false,
    }),
    port: Flags.integer({
      char: 'p',
      summary: messages.getMessage('flags.port.summary'),
      required: false,
    }),
    execute: Flags.boolean({
      char: 'e',
      summary: 'Execute the preview command (start the server)',
      description:
        'When set, actually starts the dev server and keeps it running until Ctrl+C. Without this flag, only returns the command configuration.',
      required: false,
      default: false,
    }),
  };

  public async run(): Promise<PreviewResult> {
    const { flags } = await this.parse(StartPreview);

    // Extract flags
    const filePath = path.resolve(flags['file-path'] as string);
    const type = flags.type as string;
    const targetOrg = flags['target-org'] as string | undefined;
    const customPort = flags.port as number | undefined;
    const execute = flags.execute as boolean;

    // Validate and find runtime
    this.validateFile(filePath);
    const runtime = this.findAndValidateRuntime(type);
    
    // Build command
    const workspaceRoot = this.findWorkspaceRoot(filePath);
    const command = runtime.cliAdapter!.getCliCommand({
      filePath,
      workspaceRoot,
      targetOrg,
      componentName: path.basename(path.dirname(filePath)),
      port: customPort,
    });

    // Ensure cwd is set
    if (!command.cwd) {
      command.cwd = workspaceRoot;
    }

    const port = customPort || runtime.defaultPort;
    const serverUrl = `http://localhost:${port}`;

    // Display configuration
    this.displayCommandInfo(type, command, serverUrl);

    // Execute if requested
    let processPid: number | undefined;
    if (execute) {
      processPid = await this.executePreviewCommand(command, serverUrl, type);
    }

    return {
      success: true,
      command,
      serverUrl,
      port,
      pid: processPid,
      message: execute 
        ? `Preview server started for ${type}` 
        : `Preview server configuration ready for ${type}`,
    };
  }

  /**
   * Validate that the file exists
   */
  private validateFile(filePath: string): void {
    if (!fs.existsSync(filePath)) {
      throw new Error(messages.getMessage('error.no-file', [filePath]));
    }
  }

  /**
   * Find and validate runtime for the given type
   */
  private findAndValidateRuntime(type: string): IComponentRuntime {
    const supportedTypes = RuntimeDiscovery.getSupportedTypes();
    
    if (!supportedTypes.includes(type.toLowerCase())) {
      throw new Error(messages.getMessage('error.no-provider', [type, supportedTypes.join(', ')]));
    }

    const runtime = RuntimeDiscovery.findRuntime(type);
    if (!runtime || !runtime.cliAdapter) {
      throw new Error(messages.getMessage('error.no-provider', [type, supportedTypes.join(', ')]));
    }

    return runtime;
  }

  /**
   * Display command information to the user
   */
  private displayCommandInfo(type: string, command: PreviewCliCommand, serverUrl: string): void {
    this.log('═══════════════════════════════════════════════════════');
    this.log(`🚀 SF CLI Unified Preview Command`);
    this.log(`   Type: ${type}`);
    this.log(`   Command: ${command.command} ${command.args.join(' ')}`);
    this.log(`   Working Directory: ${command.cwd}`);
    this.log(`   Server URL: ${serverUrl}`);
    this.log('═══════════════════════════════════════════════════════');
  }

  /**
   * Execute the preview command and manage the server process
   * 
   * @returns The PID of the spawned server process
   */
  private async executePreviewCommand(
    command: PreviewCliCommand,
    serverUrl: string,
    type: string
  ): Promise<number | undefined> {
    this.log('');
    this.log(`⚡ Starting ${type} preview server...`);
    this.log('');

    const childProcess = this.spawnServer(command);
    this.setupProcessHandlers(childProcess);
    this.setupGracefulShutdown(childProcess);

    const pid = childProcess.pid;

    // Wait for server to start
    await new Promise((resolve) => setTimeout(resolve, 2000));

    this.log('');
    this.log(`✅ Preview server should be running at: ${serverUrl}`);
    this.log(`   Process ID: ${pid}`);
    this.log('');
    this.log('Press Ctrl+C to stop the server');
    this.log('');

    // Keep process alive until child exits
    await new Promise<void>((resolve) => {
      childProcess.on('exit', () => resolve());
    });

    return pid;
  }

  /**
   * Spawn the server process
   */
  private spawnServer(command: PreviewCliCommand): ChildProcess {
    const userShell = process.env.SHELL || '/bin/bash';
    const fullCommand = `${command.command} ${command.args.join(' ')}`;

    this.log(`Executing: ${fullCommand}`);
    this.log(`Working directory: ${command.cwd}`);
    this.log('');

    return spawn(userShell, ['-l', '-c', fullCommand], {
      cwd: command.cwd,
      stdio: 'inherit',
      env: {
        ...process.env,
        FORCE_COLOR: '1',
      },
    });
  }

  /**
   * Setup process event handlers
   */
  private setupProcessHandlers(childProcess: ChildProcess): void {
    childProcess.on('exit', (code) => {
      if (code !== 0 && code !== null) {
        this.log('');
        this.log(`❌ Preview server exited with code ${code}`);
      }
    });

    childProcess.on('error', (error) => {
      this.error(`Failed to start preview server: ${error.message}`);
    });
  }

  /**
   * Setup graceful shutdown handlers
   */
  private setupGracefulShutdown(childProcess: ChildProcess): void {
    const cleanup = () => {
      this.log('');
      this.log('🛑 Stopping preview server...');
      
      if (childProcess?.pid) {
        try {
          process.kill(-childProcess.pid, 'SIGTERM');
        } catch {
          try {
            childProcess.kill('SIGTERM');
          } catch {
            // Process already dead
          }
        }
      }
      
      this.log('✅ Preview server stopped');
      process.exit(0);
    };

    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);
  }

  /**
   * Find workspace root by looking for package.json or sfdx-project.json
   */
  private findWorkspaceRoot(filePath: string): string {
    let currentDir = path.dirname(filePath);
    const root = path.parse(currentDir).root;

    while (currentDir !== root) {
      // Check for package.json or sfdx-project.json
      if (fs.existsSync(path.join(currentDir, 'package.json')) || fs.existsSync(path.join(currentDir, 'sfdx-project.json'))) {
        return currentDir;
      }
      currentDir = path.dirname(currentDir);
    }

    // If no workspace root found, return current directory
    return process.cwd();
  }
}
