import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { ObjectParser, SalesforceObject } from '../parser/ObjectParser';
import { FlowParser, SalesforceFlow } from '../parser/FlowParser';
import { FlowDiagramGenerator } from './FlowDiagramGenerator';
import { FlexipageParser } from '../parser/FlexipageParser';
import { FlexipagePreviewGenerator } from './FlexipagePreviewGenerator';
import { CustomApplicationParser } from '../parser/CustomApplicationParser';
import { AppPreviewGenerator } from './AppPreviewGenerator';
import { PermissionSetParser } from '../parser/PermissionSetParser';
import { MetadataVisualizerPanel } from '../webview/MetadataVisualizerPanel';
import { LwrServer } from '../server/LwrServer';

export class PreviewManager {
  private objectParser: ObjectParser;
  private flowParser: FlowParser;
  private flowDiagramGenerator: FlowDiagramGenerator;
  private flexipageParser: FlexipageParser;
  private flexipagePreviewGenerator: FlexipagePreviewGenerator;
  private appParser: CustomApplicationParser;
  private appPreviewGenerator: AppPreviewGenerator;
  private permissionSetParser: PermissionSetParser;
  private allObjects: SalesforceObject[] = [];
  private currentHighlightedObject?: string;
  private lwrServer?: LwrServer;
  private lwrServerPort: number = 3333;
  private context: vscode.ExtensionContext;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.objectParser = new ObjectParser();
    this.flowParser = new FlowParser();
    this.flowDiagramGenerator = new FlowDiagramGenerator();
    this.flexipageParser = new FlexipageParser();
    this.flexipagePreviewGenerator = new FlexipagePreviewGenerator();
    this.appParser = new CustomApplicationParser();
    this.appPreviewGenerator = new AppPreviewGenerator();
    this.permissionSetParser = new PermissionSetParser();
  }

  /**
   * Initialize LWR server for LWC preview
   * @param extensionUri - VS Code extension URI
   */
  private async initializeLwrServer(extensionUri?: vscode.Uri): Promise<void> {
    console.log('🔍 initializeLwrServer called');
    console.log('🔍 Current lwrServer state:', this.lwrServer ? 'EXISTS' : 'NULL');
    
    if (!this.lwrServer) {
      console.log('🔍 Creating new LWR server...');
      const workspaceFolders = vscode.workspace.workspaceFolders;
      if (!workspaceFolders || workspaceFolders.length === 0) {
        console.error('❌ No workspace folder found');
        throw new Error('No workspace folder found');
      }

      console.log('🔍 Workspace folder:', workspaceFolders[0].uri.fsPath);
      
      // Get extension path (read-only)
      let extensionPath: string;
      if (extensionUri) {
        extensionPath = extensionUri.fsPath;
        console.log('🔍 Using extension URI:', extensionPath);
      } else {
        // Fallback to relative path
        extensionPath = path.join(__dirname, '..', '..');
        console.log('🔍 Using relative path:', extensionPath);
      }

      // Get workspace storage path (writable!)
      const workspaceStoragePath = this.context.storageUri?.fsPath || this.context.globalStorageUri.fsPath;
      
      // Ensure storage directory exists
      if (!fs.existsSync(workspaceStoragePath)) {
        fs.mkdirSync(workspaceStoragePath, { recursive: true });
      }

      console.log('📁 Extension Path (read-only):', extensionPath);
      console.log('📁 Workspace Storage (writable):', workspaceStoragePath);
      
      // Create LWR server with both paths
      this.lwrServer = new LwrServer(extensionPath, workspaceStoragePath);
      console.log('🔍 LWR server instance created');
      
      try {
        console.log('🔍 Starting LWR server...');
        this.lwrServerPort = await this.lwrServer.start();
        console.log(`🚀 LWR Server started on port ${this.lwrServerPort}`);
      } catch (error) {
        console.error('❌ Failed to start LWR server:', error);
        throw error;
      }
    } else {
      console.log('✅ LWR server already running on port', this.lwrServerPort);
    }
  }

  /**
   * Scan workspace for all .object-meta.xml files
   */
  public async scanWorkspace(): Promise<void> {
    const objectFiles = await vscode.workspace.findFiles(
      '**/*.object-meta.xml',
      '**/node_modules/**'
    );

    if (objectFiles.length === 0) {
      console.log('No .object-meta.xml files found in workspace');
      this.allObjects = [];
      return;
    }

    console.log(`Found ${objectFiles.length} object files`);

    // Parse all object files
    const filePaths = objectFiles.map((uri: vscode.Uri) => uri.fsPath);
    this.allObjects = this.objectParser.parseObjects(filePaths);

    console.log(`Successfully parsed ${this.allObjects.length} objects`);
  }

  /**
   * Get the object name from a file path
   */
  private getObjectNameFromPath(filePath: string): string {
    const fileName = path.basename(filePath);
    return fileName.replace('.object-meta.xml', '');
  }

  /**
   * Show preview for a specific file (object, flow, flexipage, app, or LWC)
   */
  public async showPreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri
  ): Promise<void> {
    const filePath = documentUri.fsPath;
    console.log('🔍 showPreview called for:', filePath);

    // Check if it's an LWC file
    const isLwc = this.isLwcFile(filePath);
    console.log('🔍 isLwcFile check:', isLwc);
    if (isLwc) {
      console.log('✅ Detected as LWC file, calling showLwcPreview...');
      await this.showLwcPreview(documentUri, extensionUri);
      return;
    }

    // Check if it's a flow file
    if (this.isSalesforceFlowFile(filePath)) {
      console.log('✅ Detected as Flow file');
      await this.showFlowPreview(documentUri, extensionUri);
      return;
    }

    // Check if it's a FlexiPage file
    if (this.isSalesforceFlexipageFile(filePath)) {
      console.log('✅ Detected as FlexiPage file');
      await this.showFlexipagePreview(documentUri, extensionUri);
      return;
    }

    // Check if it's a custom app file
    if (this.isSalesforceAppFile(filePath)) {
      console.log('✅ Detected as Custom App file');
      await this.showAppPreview(documentUri, extensionUri);
      return;
    }

    // Check if it's a Permission Set file
    if (this.isPermissionSetFile(filePath)) {
      console.log('✅ Detected as Permission Set file');
      await this.showPermissionSetPreview(documentUri, extensionUri);
      return;
    }

    // Check if it's an Object file
    if (this.isSalesforceObjectFile(filePath)) {
      console.log('✅ Detected as Object file');
      await this.showObjectPreview(documentUri, extensionUri);
      return;
    }

    // If we get here, it's an unsupported file type
    console.log('❌ Unsupported file type');
    const panel = MetadataVisualizerPanel.currentPanel;
    if (panel) {
      panel.showUnsupported();
    }
  }

  /**
   * Show preview for a flow file
   */
  public async showFlowPreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri
  ): Promise<void> {
    const panel = MetadataVisualizerPanel.createOrShow(extensionUri);
    panel.showLoading();

    try {
      // Parse the flow file
      const flow = await this.flowParser.parseFlowFile(documentUri.fsPath);
      
      // Generate flow diagram HTML
      const flowFileName = path.basename(documentUri.fsPath);
      const flowHTML = this.flowDiagramGenerator.generateHTML(flow, flowFileName);
      
      // Show in panel
      panel.showFlowDiagram(flowHTML);
      
    } catch (error) {
      console.error('Error parsing flow file:', error);
      vscode.window.showErrorMessage(`Failed to parse flow file: ${error}`);
      panel.showUnsupported();
    }
  }

  /**
   * Show preview for a FlexiPage file
   */
  public async showFlexipagePreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri
  ): Promise<void> {
    const panel = MetadataVisualizerPanel.createOrShow(extensionUri);
    panel.showLoading();

    try {
      const flexi = await this.flexipageParser.parseFlexipageFile(documentUri.fsPath);
      const fileName = path.basename(documentUri.fsPath);
      const html = this.flexipagePreviewGenerator.generateHTML(flexi, fileName);
      panel.showFlexipage(html);
    } catch (error) {
      console.error('Error parsing FlexiPage file:', error);
      vscode.window.showErrorMessage(`Failed to parse FlexiPage file: ${error}`);
      panel.showUnsupported();
    }
  }

  /**
   * Show preview for a Custom Application file
   */
  public async showAppPreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri
  ): Promise<void> {
    const panel = MetadataVisualizerPanel.createOrShow(extensionUri);
    panel.showLoading();

    try {
      const app = await this.appParser.parseApplicationFile(documentUri.fsPath);
      if (!app) {
        throw new Error('Failed to parse application file');
      }
      
      const fileName = path.basename(documentUri.fsPath);
      const html = this.appPreviewGenerator.generateHTML(app, fileName);
      panel.showApp(html);
    } catch (error) {
      console.error('Error parsing Custom App file:', error);
      vscode.window.showErrorMessage(`Failed to parse Custom App file: ${error}`);
      panel.showUnsupported();
    }
  }

  /**
   * Show preview for a Permission Set file
   */
  public async showPermissionSetPreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri
  ): Promise<void> {
    const panel = MetadataVisualizerPanel.createOrShow(extensionUri);
    panel.showLoading();

    try {
      const permSet = this.permissionSetParser.parsePermissionSetFile(documentUri.fsPath);
      
      if (!permSet) {
        throw new Error('Failed to parse permission set file');
      }

      // Pass file path to enable editing
      panel.showPermissionSet(permSet, documentUri.fsPath);
    } catch (error) {
      console.error('Error parsing Permission Set file:', error);
      vscode.window.showErrorMessage(`Failed to parse Permission Set file: ${error}`);
      panel.showUnsupported();
    }
  }

  /**
   * Show preview for an Object file
   */
  public async showObjectPreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri
  ): Promise<void> {
    const panel = MetadataVisualizerPanel.createOrShow(extensionUri);
    panel.showLoading();

    try {
      // Scan workspace for all objects
      await this.scanWorkspace();

      // Determine which object to highlight
      const objectName = this.getObjectNameFromPath(documentUri.fsPath);
      this.currentHighlightedObject = objectName;

      // Update the diagram
      if (this.allObjects.length === 0) {
        panel.showEmpty();
      } else {
        panel.showERD(this.allObjects, this.currentHighlightedObject);
      }
    } catch (error) {
      console.error('Error showing Object preview:', error);
      vscode.window.showErrorMessage(`Failed to show Object preview: ${error}`);
      panel.showUnsupported();
    }
  }

  /**
   * Refresh the preview (rescan workspace)
   */
  public async refreshPreview(extensionUri: vscode.Uri): Promise<void> {
    const panel = MetadataVisualizerPanel.currentPanel;
    if (!panel) {
      return;
    }

    panel.showLoading();
    await this.scanWorkspace();

    if (this.allObjects.length === 0) {
      panel.showEmpty();
    } else {
      panel.showERD(this.allObjects, this.currentHighlightedObject);
    }
  }

  /**
   * Update preview when switching to a different object file
   */
  public async updateHighlight(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri
  ): Promise<void> {
    const panel = MetadataVisualizerPanel.currentPanel;
    if (!panel) {
      // If no panel exists, create one
      await this.showPreview(documentUri, extensionUri);
      return;
    }

    // Update the highlighted object
    const objectName = this.getObjectNameFromPath(documentUri.fsPath);
    this.currentHighlightedObject = objectName;

    // Update the diagram with new highlight
    if (this.allObjects.length > 0) {
      panel.showERD(this.allObjects, this.currentHighlightedObject);
    }
  }

  /**
   * Show unsupported file type message
   */
  public showUnsupported(): void {
    const panel = MetadataVisualizerPanel.currentPanel;
    if (panel) {
      panel.showUnsupported();
    }
  }

  /**
   * Check if a file is a Salesforce object file
   */
  public isSalesforceObjectFile(filePath: string): boolean {
    return filePath.endsWith('.object-meta.xml');
  }

  /**
   * Check if a file is a Salesforce flow file
   */
  public isSalesforceFlowFile(filePath: string): boolean {
    return filePath.endsWith('.flow-meta.xml');
  }

  /**
   * Check if a file is a Salesforce FlexiPage file
   */
  public isSalesforceFlexipageFile(filePath: string): boolean {
    return filePath.endsWith('.flexipage-meta.xml');
  }

  /**
   * Check if a file is a Salesforce Custom Application file
   */
  public isSalesforceAppFile(filePath: string): boolean {
    return filePath.endsWith('.app-meta.xml');
  }

  /**
   * Check if a file is a Permission Set file
   */
  public isPermissionSetFile(filePath: string): boolean {
    return filePath.endsWith('.permissionset-meta.xml');
  }

  /**
   * Check if a file is an LWC file
   */
  public isLwcFile(filePath: string): boolean {
    // LWC files are .js, .html, .css files inside lwc/ or force-app/main/default/lwc/ directories
    const normalizedPath = filePath.replace(/\\/g, '/');
    return (
      (normalizedPath.includes('/lwc/') || normalizedPath.includes('/force-app/main/default/lwc/')) &&
      (filePath.endsWith('.js') || filePath.endsWith('.html') || filePath.endsWith('.css'))
    );
  }

  /**
   * Check if a file is any supported Salesforce metadata file
   */
  public isSupportedFile(filePath: string): boolean {
    return (
      this.isLwcFile(filePath) ||
      this.isSalesforceFlowFile(filePath) ||
      this.isSalesforceFlexipageFile(filePath) ||
      this.isSalesforceAppFile(filePath) ||
      this.isPermissionSetFile(filePath) ||
      this.isSalesforceObjectFile(filePath)
    );
  }

  /**
   * Show interactive preview for an LWC component
   */
  public async showLwcPreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri
  ): Promise<void> {
    const filePath = documentUri.fsPath;
    console.log('🔍 showLwcPreview called for:', filePath);

    try {
      // Initialize LWR server if not already running
      console.log('🔍 Initializing LWR server...');
      await this.initializeLwrServer(extensionUri);
      console.log('🔍 LWR server initialization complete');

      // Get component info from file path
      console.log('🔍 Extracting component info from path...');
      const componentInfo = this.getLwcComponentInfoFromPath(filePath);
      if (!componentInfo) {
        console.error('❌ Could not determine LWC component from file path:', filePath);
        vscode.window.showErrorMessage('Could not determine LWC component from file path');
        return;
      }

      const { namespace, componentName } = componentInfo;
      console.log(`🔍 Component info: ${namespace}/${componentName}`);

      // Create or show the panel
      console.log('🔍 Creating/showing panel...');
      const panel = MetadataVisualizerPanel.createOrShow(extensionUri);
      panel.showLoading();

      // Sync component to LWR modules
      console.log(`🔄 Syncing component to LWR modules...`);
      const synced = await this.lwrServer!.syncComponent(namespace, componentName);
      if (!synced) {
        console.error(`❌ Failed to sync component`);
        vscode.window.showErrorMessage(`Failed to sync component ${componentName}`);
        return;
      }

      // Generate preview URL
      const previewUrl = this.lwrServer!.getPreviewUrl(namespace, componentName);
      console.log('🔍 Preview URL:', previewUrl);

      // Show LWC preview in panel
      panel.showLwcPreview(previewUrl, componentName);

      console.log(`✅ Showing LWC preview for ${namespace}/${componentName}`);
    } catch (error) {
      console.error('❌ Failed to show LWC preview:', error);
      vscode.window.showErrorMessage(
        `Failed to show LWC preview: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Extract LWC component info from file path
   */
  private getLwcComponentInfoFromPath(filePath: string): { namespace: string; componentName: string } | null {
    console.log('🔍 getLwcComponentInfoFromPath - input:', filePath);
    
    // Normalize path separators
    const normalizedPath = filePath.replace(/\\/g, '/');
    console.log('🔍 Normalized path:', normalizedPath);

    // Match pattern: .../lwc/componentName/componentName.js
    // This should match: force-app/main/default/lwc/myButton/myButton.html
    // Or: test-lwc/myButton/myButton.html
    // Or: lwc/myButton/myButton.html
    const lwcMatch = normalizedPath.match(/\/lwc\/([^/]+)\//);
    console.log('🔍 LWC match result:', lwcMatch);
    
    if (lwcMatch) {
      const componentName = lwcMatch[1];
      console.log('✅ Extracted component name:', componentName);
      return {
        namespace: 'c', // Default namespace for custom components
        componentName
      };
    }

    console.log('❌ No match found in path');
    return null;
  }

  /**
   * Dispose resources (cleanup)
   */
  public dispose(): void {
    if (this.lwrServer) {
      this.lwrServer.stop();
      this.lwrServer = undefined;
    }
  }
}

