/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';

export enum InstallationState {
  PENDING = 'pending',
  INSTALLING = 'installing',
  INSTALLED = 'installed',
  FAILED = 'failed',
}

export interface InstallationStatus {
  state: InstallationState;
  attempts: number;
  lastError?: string;
  promise?: Promise<boolean>;
}

/**
 * Centralized installation manager to track and coordinate package installations
 *
 * Features:
 * - Prevents concurrent installations of the same package
 * - Tracks installation state and retry attempts
 * - Provides waiting mechanism for in-progress installations
 * - Implements retry logic with exponential backoff
 */
export class InstallationManager {
  private static instance: InstallationManager;
  private installations = new Map<string, InstallationStatus>();
  private readonly MAX_RETRY_ATTEMPTS = 3;
  private readonly BASE_RETRY_DELAY = 1000; // 1 second

  private constructor() {}

  static getInstance(): InstallationManager {
    if (!InstallationManager.instance) {
      InstallationManager.instance = new InstallationManager();
    }
    return InstallationManager.instance;
  }

  /**
   * Get current installation state for a package
   */
  getInstallationState(packageName: string): InstallationState {
    const status = this.installations.get(packageName);
    return status?.state || InstallationState.PENDING;
  }

  /**
   * Check if a package is currently being installed
   */
  isInstalling(packageName: string): boolean {
    return this.getInstallationState(packageName) === InstallationState.INSTALLING;
  }

  /**
   * Check if a package installation has completed successfully
   */
  isInstalled(packageName: string): boolean {
    return this.getInstallationState(packageName) === InstallationState.INSTALLED;
  }

  /**
   * Check if a package installation has failed after all retries
   */
  hasFailed(packageName: string): boolean {
    const status = this.installations.get(packageName);
    return status?.state === InstallationState.FAILED &&
           (status.attempts >= this.MAX_RETRY_ATTEMPTS);
  }

  /**
   * Wait for an ongoing installation to complete
   * Returns true if installation succeeded, false if failed
   */
  async waitForInstallation(packageName: string): Promise<boolean> {
    const status = this.installations.get(packageName);

    if (!status || status.state === InstallationState.PENDING) {
      return false; // No installation in progress
    }

    if (status.state === InstallationState.INSTALLED) {
      return true; // Already installed
    }

    if (status.state === InstallationState.FAILED) {
      return false; // Failed
    }

    if (status.state === InstallationState.INSTALLING && status.promise) {
      // Wait for ongoing installation
      return await status.promise;
    }

    return false;
  }

  /**
   * Register an installation and get a promise that resolves when complete
   * Returns existing promise if installation already in progress
   */
  async registerInstallation(
    packageName: string,
    installFunction: () => Promise<boolean>
  ): Promise<boolean> {
    const existingStatus = this.installations.get(packageName);

    // If already installed, return success
    if (existingStatus?.state === InstallationState.INSTALLED) {
      return true;
    }

    // If installation is in progress, wait for it
    if (existingStatus?.state === InstallationState.INSTALLING && existingStatus.promise) {
      return await existingStatus.promise;
    }

    // If failed but retries available, allow retry
    const attempts = (existingStatus?.attempts || 0);
    if (existingStatus?.state === InstallationState.FAILED && attempts >= this.MAX_RETRY_ATTEMPTS) {
      vscode.window.showErrorMessage(
        `Installation of ${packageName} failed after ${this.MAX_RETRY_ATTEMPTS} attempts. ${existingStatus.lastError || ''}`
      );
      return false;
    }

    // Start new installation
    const installPromise = this.executeInstallation(packageName, installFunction, attempts);

    this.installations.set(packageName, {
      state: InstallationState.INSTALLING,
      attempts: attempts + 1,
      promise: installPromise,
    });

    return await installPromise;
  }

  /**
   * Execute installation with retry logic and exponential backoff
   */
  private async executeInstallation(
    packageName: string,
    installFunction: () => Promise<boolean>,
    currentAttempt: number
  ): Promise<boolean> {
    try {
      // Apply exponential backoff delay for retries
      if (currentAttempt > 0) {
        const delay = this.BASE_RETRY_DELAY * Math.pow(2, currentAttempt - 1);
        console.log(`⏳ Retrying installation of ${packageName} in ${delay}ms (attempt ${currentAttempt + 1})`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }

      console.log(`📦 Installing ${packageName}${currentAttempt > 0 ? ` (attempt ${currentAttempt + 1})` : ''}...`);

      const success = await installFunction();

      if (success) {
        this.installations.set(packageName, {
          state: InstallationState.INSTALLED,
          attempts: currentAttempt + 1,
        });
        console.log(`✅ Successfully installed ${packageName}`);
        return true;
      } else {
        throw new Error('Installation function returned false');
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const newAttempts = currentAttempt + 1;

      if (newAttempts >= this.MAX_RETRY_ATTEMPTS) {
        this.installations.set(packageName, {
          state: InstallationState.FAILED,
          attempts: newAttempts,
          lastError: errorMessage,
        });
        console.error(`❌ Installation of ${packageName} failed after ${newAttempts} attempts: ${errorMessage}`);
        return false;
      } else {
        // Mark as pending for retry
        this.installations.set(packageName, {
          state: InstallationState.PENDING,
          attempts: newAttempts,
          lastError: errorMessage,
        });
        console.warn(`⚠️ Installation of ${packageName} failed (attempt ${newAttempts}): ${errorMessage}`);

        // Recursively retry
        return await this.executeInstallation(packageName, installFunction, newAttempts);
      }
    }
  }

  /**
   * Mark a package as already installed (for packages installed outside this manager)
   */
  markAsInstalled(packageName: string): void {
    this.installations.set(packageName, {
      state: InstallationState.INSTALLED,
      attempts: 0,
    });
  }

  /**
   * Reset installation state for a package (useful for manual retries)
   */
  resetInstallationState(packageName: string): void {
    this.installations.delete(packageName);
  }

  /**
   * Get installation statistics
   */
  getInstallationStats(): {
    total: number;
    installed: number;
    installing: number;
    failed: number;
    pending: number;
  } {
    let installed = 0, installing = 0, failed = 0, pending = 0;

    for (const status of this.installations.values()) {
      switch (status.state) {
        case InstallationState.INSTALLED:
          installed++;
          break;
        case InstallationState.INSTALLING:
          installing++;
          break;
        case InstallationState.FAILED:
          failed++;
          break;
        case InstallationState.PENDING:
          pending++;
          break;
      }
    }

    return {
      total: this.installations.size,
      installed,
      installing,
      failed,
      pending,
    };
  }
}