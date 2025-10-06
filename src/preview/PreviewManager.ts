import * as vscode from 'vscode';
import * as path from 'path';
import { ObjectParser, SalesforceObject } from '../parser/ObjectParser';
import { FlowParser, SalesforceFlow } from '../parser/FlowParser';
import { FlowDiagramGenerator } from './FlowDiagramGenerator';
import { FlexipageParser } from '../parser/FlexipageParser';
import { FlexipagePreviewGenerator } from './FlexipagePreviewGenerator';
import { MetadataVisualizerPanel } from '../webview/MetadataVisualizerPanel';

export class PreviewManager {
  private objectParser: ObjectParser;
  private flowParser: FlowParser;
  private flowDiagramGenerator: FlowDiagramGenerator;
  private flexipageParser: FlexipageParser;
  private flexipagePreviewGenerator: FlexipagePreviewGenerator;
  private allObjects: SalesforceObject[] = [];
  private currentHighlightedObject?: string;

  constructor() {
    this.objectParser = new ObjectParser();
    this.flowParser = new FlowParser();
    this.flowDiagramGenerator = new FlowDiagramGenerator();
    this.flexipageParser = new FlexipageParser();
    this.flexipagePreviewGenerator = new FlexipagePreviewGenerator();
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
   * Show preview for a specific file (object or flow)
   */
  public async showPreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri
  ): Promise<void> {
    const filePath = documentUri.fsPath;

    // Check if it's a flow file
    if (this.isSalesforceFlowFile(filePath)) {
      await this.showFlowPreview(documentUri, extensionUri);
      return;
    }

    // Check if it's a FlexiPage file
    if (this.isSalesforceFlexipageFile(filePath)) {
      await this.showFlexipagePreview(documentUri, extensionUri);
      return;
    }

    // Otherwise, handle as object file
    // Create or show the panel
    const panel = MetadataVisualizerPanel.createOrShow(extensionUri);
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
   * Check if a file is any supported Salesforce metadata file
   */
  public isSupportedFile(filePath: string): boolean {
    return this.isSalesforceFlowFile(filePath) || this.isSalesforceFlexipageFile(filePath) || filePath.endsWith('.object-meta.xml');
  }
}

