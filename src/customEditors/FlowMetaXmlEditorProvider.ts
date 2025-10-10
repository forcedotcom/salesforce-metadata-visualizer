import * as vscode from 'vscode';
import { BaseReadonlyCustomEditorProvider } from './base/BaseReadonlyCustomEditorProvider';
import { FlowParser, SalesforceFlow } from '../parser/FlowParser';
import { FlowDiagramGenerator } from '../preview/FlowDiagramGenerator';
import * as path from 'path';

/**
 * Custom editor provider for Salesforce Flow metadata files (*.flow-meta.xml).
 * 
 * This editor replaces the default text editor with an interactive Flow diagram
 * visualization when opening flow metadata files. Users can toggle back to XML view
 * using the "Open as XML" toolbar button.
 * 
 * Features:
 * - Auto-opens Flow diagram visualization for *.flow-meta.xml files
 * - Watches workspace for changes to the flow file and auto-refreshes
 * - Interactive flow diagram with element details
 * - Shows flow structure, decisions, screens, and record operations
 */
export class FlowMetaXmlEditorProvider extends BaseReadonlyCustomEditorProvider<SalesforceFlow> {
  
  /**
   * Unique identifier for this custom editor.
   * Must match the viewType in package.json customEditors contribution.
   */
  public static readonly viewType = 'salesforce.flowMetaXml';
  public readonly viewType = FlowMetaXmlEditorProvider.viewType;

  /**
   * Glob pattern to watch all flow metadata files in the workspace.
   */
  public readonly filenameGlob = '**/*.flow-meta.xml';

  private readonly flowParser: FlowParser;
  private readonly flowDiagramGenerator: FlowDiagramGenerator;

  constructor(context: vscode.ExtensionContext) {
    super(context);
    this.flowParser = new FlowParser();
    this.flowDiagramGenerator = new FlowDiagramGenerator();
  }

  /**
   * Parse a flow metadata file into a SalesforceFlow model.
   * @param uri The URI of the flow file to parse
   * @returns The parsed SalesforceFlow or null if parsing fails
   */
  protected async parse(uri: vscode.Uri): Promise<SalesforceFlow | null> {
    try {
      return await this.flowParser.parseFlowFile(uri.fsPath);
    } catch (error) {
      console.error(`Failed to parse flow file ${uri.fsPath}:`, error);
      return null;
    }
  }

  /**
   * Render the Flow diagram visualization for the given flow.
   * This method:
   * - Parses the current flow
   * - Generates an interactive flow diagram
   * - Shows flow elements, connectors, and metadata
   * 
   * @param model The parsed SalesforceFlow (or null if parsing failed)
   * @param webview The webview instance
   * @returns HTML string containing the Flow diagram visualization
   */
  protected render(model: SalesforceFlow | null, webview: vscode.Webview): string {
    if (!model) {
      return this.renderEmpty();
    }

    try {
      // Extract just the filename from the full path for display
      const fileName = path.basename(model.metadata.label || 'Untitled Flow');
      
      // Generate Flow diagram HTML
      return this.flowDiagramGenerator.generateHTML(model, fileName);
      
    } catch (error) {
      console.error('Error rendering Flow diagram:', error);
      return this.renderError('Failed to generate Flow diagram visualization', error);
    }
  }

  /**
   * Render an empty state when no flow could be parsed.
   */
  private renderEmpty(): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>No Flow Data</title>
        <style>
          body {
            font-family: var(--vscode-font-family);
            color: var(--vscode-foreground);
            background-color: var(--vscode-editor-background);
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100vh;
            margin: 0;
            padding: 20px;
          }
          .empty-state {
            text-align: center;
            max-width: 500px;
          }
          .empty-state h1 {
            color: var(--vscode-descriptionForeground);
            font-size: 24px;
            margin-bottom: 16px;
          }
          .empty-state p {
            color: var(--vscode-descriptionForeground);
            line-height: 1.6;
          }
          .icon {
            font-size: 64px;
            margin-bottom: 16px;
            opacity: 0.5;
          }
        </style>
      </head>
      <body>
        <div class="empty-state">
          <div class="icon">⚡</div>
          <h1>Unable to Display Flow</h1>
          <p>
            The flow metadata file could not be parsed or does not contain valid Flow data.
          </p>
          <p>
            Please ensure the file is a valid <code>*.flow-meta.xml</code> file.
          </p>
        </div>
      </body>
      </html>
    `;
  }
}

