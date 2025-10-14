import * as vscode from 'vscode';
import { IMetadataService } from '../../sdk/services/IMetadataService';
import { CacheMetadataService } from './CacheMetadataService';
import { CoreExtensionMetadataService } from './CoreExtensionMetadataService';
import { CompositeMetadataService } from './CompositeMetadataService';
import { NoOpMetadataService } from './NoOpMetadataService';
import { Logger } from '../../sdk/utils/logger';

/**
 * Factory for creating the appropriate metadata service
 * Automatically selects best available backend(s)
 */
export class MetadataServiceFactory {
  private static instance: IMetadataService | null = null;
  private static logger: Logger = new Logger('MetadataServiceFactory');

  /**
   * Create metadata service instance
   * Call once during extension activation
   */
  static async create(context: vscode.ExtensionContext): Promise<IMetadataService> {
    if (this.instance) {
      return this.instance;
    }

    this.logger.info('Initializing metadata service...');

    // Check what's available
    const hasCacheDir = await this.checkCacheDirectory();
    const hasCoreExtension = await this.checkCoreExtension();

    this.logger.info('Environment check:', {
      cache: hasCacheDir,
      coreExtension: hasCoreExtension
    });

    // Create appropriate service based on what's available
    let service: IMetadataService;

    if (hasCacheDir && hasCoreExtension) {
      // Best case: Both cache and org access
      const cache = new CacheMetadataService(context);
      const coreExt = await this.createCoreExtensionService(context);
      service = new CompositeMetadataService(cache, coreExt);
      this.logger.success('Using: Composite (cache + core extension)');
    } else if (hasCacheDir) {
      // Cache only (offline mode)
      service = new CacheMetadataService(context);
      this.logger.success('Using: Cache only (offline mode)');
    } else if (hasCoreExtension) {
      // Org only (no cache)
      service = await this.createCoreExtensionService(context);
      this.logger.success('Using: Core extension only');
    } else {
      // Graceful degradation
      service = new NoOpMetadataService();
      this.logger.warn('Using: NoOp (no metadata service available)');
      
      // Helpful message to user
      vscode.window.showInformationMessage(
        'Install Salesforce Extension Pack to enable metadata features',
        'Learn More'
      ).then(selection => {
        if (selection === 'Learn More') {
          vscode.env.openExternal(
            vscode.Uri.parse('https://marketplace.visualstudio.com/items?itemName=salesforce.salesforcedx-vscode')
          );
        }
      });
    }

    this.instance = service;
    return this.instance;
  }

  /**
   * Check if cache directory exists
   */
  private static async checkCacheDirectory(): Promise<boolean> {
    if (!vscode.workspace.workspaceFolders?.[0]) {
      return false;
    }

    try {
      const workspaceRoot = vscode.workspace.workspaceFolders[0].uri;
      const cacheDir = vscode.Uri.joinPath(workspaceRoot, '.sfdx', 'tools', 'soqlMetadata');
      
      // Check if directory exists
      await vscode.workspace.fs.stat(cacheDir);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Check if core extension is available
   */
  private static async checkCoreExtension(): Promise<boolean> {
    const coreExt = vscode.extensions.getExtension('salesforce.salesforcedx-vscode-core');
    
    if (!coreExt) {
      return false;
    }
    
    // Activate if not already active
    if (!coreExt.isActive) {
      try {
        await coreExt.activate();
      } catch (error) {
        this.logger.warn('Failed to activate core extension:', error);
        return false;
      }
    }
    
    return coreExt.isActive;
  }

  /**
   * Create core extension service
   */
  private static async createCoreExtensionService(
    context: vscode.ExtensionContext
  ): Promise<CoreExtensionMetadataService> {
    const coreExt = vscode.extensions.getExtension('salesforce.salesforcedx-vscode-core');
    
    if (!coreExt || !coreExt.isActive) {
      throw new Error('Core extension not available');
    }
    
    return new CoreExtensionMetadataService(coreExt.exports, context);
  }

  /**
   * Reset instance (for testing/reload)
   */
  static reset() {
    this.instance = null;
  }

  /**
   * Get current instance (if initialized)
   */
  static getInstance(): IMetadataService | null {
    return this.instance;
  }
}

