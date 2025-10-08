import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { ObjectParser, SalesforceObject } from '../parser/ObjectParser';
import { FlowParser, SalesforceFlow } from '../parser/FlowParser';
import { FlowDiagramGenerator } from './FlowDiagramGenerator';
import { FlexipageParser } from '../parser/FlexipageParser';
import { FlexipagePreviewGenerator } from './FlexipagePreviewGenerator';
import { MetadataVisualizerPanel } from '../webview/MetadataVisualizerPanel';
import { LwrServer } from '../server/LwrServer';
import { EditorRegistry } from '../editing/core/EditorRegistry';
import { ObjectEditor } from '../editing/object/ObjectEditor';
import { MetadataMutation } from '../editing/core/mutations';

export class PreviewManager {
  private objectParser: ObjectParser;
  private flowParser: FlowParser;
  private flowDiagramGenerator: FlowDiagramGenerator;
  private flexipageParser: FlexipageParser;
  private flexipagePreviewGenerator: FlexipagePreviewGenerator;
  private allObjects: SalesforceObject[] = [];
  private currentHighlightedObject?: string;
  private lwrServer?: LwrServer;
  private lwrServerPort: number = 3333;
  private context: vscode.ExtensionContext;
  private editorRegistry: EditorRegistry;
  private currentDocumentUri?: vscode.Uri;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.objectParser = new ObjectParser();
    this.flowParser = new FlowParser();
    this.flowDiagramGenerator = new FlowDiagramGenerator();
    this.flexipageParser = new FlexipageParser();
    this.flexipagePreviewGenerator = new FlexipagePreviewGenerator();
    
    // Initialize editor registry
    this.editorRegistry = new EditorRegistry();
    this.editorRegistry.register(new ObjectEditor());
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
   * Show preview for a specific file (object, flow, flexipage, or LWC)
   */
  public async showPreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri
  ): Promise<void> {
    const filePath = documentUri.fsPath;
    console.log('🔍 showPreview called for:', filePath);
    
    // Store current document URI for editing operations
    this.currentDocumentUri = documentUri;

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

    // Otherwise, handle as object file
    console.log('✅ Detected as Object file');
    // Create or show the panel with message handler
    const panel = MetadataVisualizerPanel.createOrShow(extensionUri, this);
    panel.showLoading();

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
    const panel = MetadataVisualizerPanel.createOrShow(extensionUri, this);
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
   * Check if a document is a Salesforce object file
   */
  public isSalesforceObjectFile(document: vscode.TextDocument): boolean {
    return document.fileName.endsWith('.object-meta.xml');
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
      filePath.endsWith('.object-meta.xml')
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
   * Handle opening a file in the editor
   */
  private async handleOpenFile(filePath: string, objectName: string): Promise<void> {
    try {
      console.log('📂 Opening file for object:', objectName, '→', filePath);
      
      const fileUri = vscode.Uri.file(filePath);
      
      // Open the document
      const document = await vscode.workspace.openTextDocument(fileUri);
      
      // Show it in the editor (in the first column, not preview mode)
      // preserveFocus: true keeps webview focused so details panel stays open
      await vscode.window.showTextDocument(document, {
        viewColumn: vscode.ViewColumn.One,
        preserveFocus: true, // Keep focus on webview so details panel stays open
        preview: false // Don't open in preview mode
      });
      
      // Update the current document URI for editing operations
      this.currentDocumentUri = fileUri;
      this.currentHighlightedObject = objectName;
      
      // Send message to webview to update highlighting without regenerating HTML
      const panel = MetadataVisualizerPanel.currentPanel;
      if (panel) {
        console.log('🎨 Updating highlighting for object:', objectName);
        panel.postMessage({
          type: 'updateHighlighting',
          objectName: objectName
        });
      }
      
      console.log('✅ File opened successfully');
    } catch (error) {
      console.error('❌ Error opening file:', error);
      vscode.window.showErrorMessage(`Failed to open file: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Handle messages from webview
   */
  public async handleWebviewMessage(message: any): Promise<void> {
    const panel = MetadataVisualizerPanel.currentPanel;
    if (!panel) {
      return;
    }

    try {
      switch (message.type) {
        case 'object.openFile':
          await this.handleOpenFile(message.filePath, message.objectName);
          break;

        case 'edit.open':
          await this.handleEditOpen(message.payload, panel);
          break;
        
        case 'field.add':
        case 'field.update':
        case 'field.delete':
          await this.handleFieldMutation(message.type, message.payload, panel);
          break;

        case 'field.confirmDelete':
          await this.handleDeleteConfirmation(message.payload, panel);
          break;

        case 'edit.getSchema':
          await this.handleGetSchema(message.payload, panel);
          break;

        default:
          console.warn('Unknown message type:', message.type);
      }
    } catch (error) {
      console.error('Error handling webview message:', error);
      panel.postMessage({
        type: 'error',
        payload: {
          message: error instanceof Error ? error.message : String(error)
        }
      });
    }
  }

  /**
   * Handle edit open request
   */
  private async handleEditOpen(payload: any, panel: MetadataVisualizerPanel): Promise<void> {
    const { artifactType, objectName } = payload;

    if (!this.currentDocumentUri) {
      throw new Error('No document URI available');
    }

    // Check if it's a standard object (cannot edit)
    const obj = this.allObjects.find(o => o.name === objectName);
    if (obj && !obj.name.endsWith('__c')) {
      panel.postMessage({
        type: 'edit.blocked',
        payload: {
          reason: 'Standard objects cannot be edited',
          objectName
        }
      });
      return;
    }

    // Get the editor
    const editor = this.editorRegistry.getEditorByType(artifactType);
    if (!editor) {
      throw new Error(`No editor found for artifact type: ${artifactType}`);
    }

    // Get form schema
    const schema = editor.getFormSchema({
      operation: 'add',
      artifactType,
      metadata: obj
    });

    // Send schema to webview
    panel.postMessage({
      type: 'edit.schema',
      payload: {
        schema,
        objectName,
        artifactType
      }
    });
  }

  /**
   * Handle field mutation (add/update)
   */
  private async handleFieldMutation(type: string, payload: any, panel: MetadataVisualizerPanel): Promise<void> {
    if (!this.currentDocumentUri) {
      throw new Error('No document URI available');
    }

    const mutation: MetadataMutation = {
      type,
      artifactType: 'object',
      ...payload
    };

    // Apply the mutation
    const result = await this.editorRegistry.applyMutation(this.currentDocumentUri, mutation);

    if (result.success) {
      // Refresh the preview
      await this.scanWorkspace();
      
      if (this.allObjects.length > 0) {
        panel.showERD(this.allObjects, this.currentHighlightedObject);
      }

      // Send success message
      panel.postMessage({
        type: 'edit.applyResult',
        payload: {
          success: true,
          message: result.message
        }
      });

      // Show VS Code notification
      vscode.window.showInformationMessage(result.message || 'Field saved successfully');
    } else {
      // Send error message
      panel.postMessage({
        type: 'edit.applyResult',
        payload: {
          success: false,
          error: result.error
        }
      });
    }
  }

  /**
   * Handle delete confirmation request
   */
  private async handleDeleteConfirmation(payload: any, panel: MetadataVisualizerPanel): Promise<void> {
    const { objectName, fieldName } = payload;

    // Find the complete field object from parsed objects
    const objectData = this.allObjects.find(o => o.name === objectName);
    if (!objectData) {
      vscode.window.showErrorMessage(`Object not found: ${objectName}`);
      return;
    }

    const field = objectData.fields.find(f => f.fullName === fieldName);
    if (!field) {
      vscode.window.showErrorMessage(`Field not found: ${fieldName}`);
      return;
    }

    // Show VS Code confirmation dialog
    const confirmMessage = `Are you sure you want to delete the field "${fieldName}"?\n\nThis action cannot be undone and will:\n• Delete the field XML file\n• Remove the field from ${objectName}\n• Affect all records that use this field`;
    
    const choice = await vscode.window.showWarningMessage(
      confirmMessage,
      { modal: true },
      'Delete',
      'Cancel'
    );

    if (choice === 'Delete') {
      // User confirmed, proceed with deletion using complete field object
      await this.handleFieldMutation('field.delete', {
        objectName: objectName,
        field: field // Pass complete field object for validation
      }, panel);
    }
    // If cancelled, do nothing
  }

  /**
   * Handle get schema request
   */
  private async handleGetSchema(payload: any, panel: MetadataVisualizerPanel): Promise<void> {
    const { artifactType, operation, objectName } = payload;

    const editor = this.editorRegistry.getEditorByType(artifactType);
    if (!editor) {
      throw new Error(`No editor found for artifact type: ${artifactType}`);
    }

    const schema = editor.getFormSchema({
      operation,
      artifactType,
      metadata: this.allObjects.find(o => o.name === objectName)
    });

    panel.postMessage({
      type: 'edit.schema',
      payload: {
        schema,
        objectName,
        artifactType,
        operation
      }
    });
  }

  /**
   * Dispose resources (cleanup)
   */
  public dispose(): void {
    if (this.lwrServer) {
      this.lwrServer.stop();
      this.lwrServer = undefined;
    }
    this.editorRegistry.dispose();
  }
}

