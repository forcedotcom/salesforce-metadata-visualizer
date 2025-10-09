import * as vscode from 'vscode';
import { BaseReadonlyCustomEditorProvider } from './base/BaseReadonlyCustomEditorProvider';
import { ObjectParser, SalesforceObject } from '../parser/ObjectParser';
import { ERDPanel } from '../webview/ERDPanel';

/**
 * Custom editor provider for Salesforce Object metadata files (*.object-meta.xml).
 * 
 * This editor replaces the default text editor with an Entity-Relationship Diagram (ERD)
 * visualization when opening object metadata files. Users can toggle back to XML view
 * using the "Open as XML" toolbar button.
 * 
 * Features:
 * - Auto-opens ERD visualization for *.object-meta.xml files
 * - Watches workspace for changes to all object files and auto-refreshes
 * - Highlights the currently open object in the diagram
 * - Shows relationships between objects
 * - Displays field details, types, and constraints
 */
export class ObjectMetaXmlEditorProvider extends BaseReadonlyCustomEditorProvider<SalesforceObject> {
  
  /**
   * Unique identifier for this custom editor.
   * Must match the viewType in package.json customEditors contribution.
   */
  public static readonly viewType = 'salesforce.objectMetaXml';
  public readonly viewType = ObjectMetaXmlEditorProvider.viewType;

  /**
   * Glob pattern to watch all object metadata files in the workspace.
   */
  public readonly filenameGlob = '**/*.object-meta.xml';

  private readonly objectParser: ObjectParser;
  private readonly erdPanel: ERDPanel;

  constructor(context: vscode.ExtensionContext) {
    super(context);
    this.objectParser = new ObjectParser();
    this.erdPanel = new ERDPanel();
  }

  /**
   * Parse an object metadata file into a SalesforceObject model.
   * @param uri The URI of the object file to parse
   * @returns The parsed SalesforceObject or null if parsing fails
   */
  protected async parse(uri: vscode.Uri): Promise<SalesforceObject | null> {
    try {
      return this.objectParser.parseObjectFile(uri.fsPath);
    } catch (error) {
      console.error(`Failed to parse object file ${uri.fsPath}:`, error);
      return null;
    }
  }

  /**
   * Render the ERD visualization for the given object.
   * This method:
   * - Parses the current object
   * - Discovers all other objects in the workspace
   * - Generates an ERD showing all objects with the current one highlighted
   * 
   * @param model The parsed SalesforceObject (or null if parsing failed)
   * @param webview The webview instance
   * @returns HTML string containing the ERD visualization
   */
  protected render(model: SalesforceObject | null, webview: vscode.Webview): string {
    if (!model) {
      return this.renderEmpty();
    }

    try {
      // Find all object files in the workspace
      // Note: This is synchronous for initial render; file watcher handles updates
      const workspaceFolders = vscode.workspace.workspaceFolders;
      if (!workspaceFolders || workspaceFolders.length === 0) {
        return this.renderSingleObject(model);
      }

      // Use findFiles to discover all object metadata files
      // This returns a Promise, but we'll handle it synchronously for the initial render
      // The file watcher will trigger re-renders when files change
      const allObjects = this.findAndParseAllObjects();
      
      // Generate ERD HTML with the current object highlighted
      return this.erdPanel.generateERDView(allObjects, model.name);
      
    } catch (error) {
      console.error('Error rendering ERD:', error);
      return this.renderError('Failed to generate ERD visualization', error);
    }
  }

  /**
   * Find and parse all object metadata files in the workspace.
   * This is called during rendering to build the complete ERD.
   * 
   * @returns Array of all parsed SalesforceObject instances
   */
  private findAndParseAllObjects(): SalesforceObject[] {
    try {
      const workspaceFolders = vscode.workspace.workspaceFolders;
      if (!workspaceFolders) {
        return [];
      }

      const allObjects: SalesforceObject[] = [];

      // Synchronously find all object files
      // We use a simple file system approach here since we're in a render context
      const fs = require('fs');
      const path = require('path');

      const findObjectFilesRecursive = (dir: string): string[] => {
        const results: string[] = [];
        
        try {
          const items = fs.readdirSync(dir, { withFileTypes: true });
          
          for (const item of items) {
            const fullPath = path.join(dir, item.name);
            
            // Skip node_modules and hidden directories
            if (item.isDirectory() && !item.name.startsWith('.') && item.name !== 'node_modules') {
              results.push(...findObjectFilesRecursive(fullPath));
            } else if (item.isFile() && item.name.endsWith('.object-meta.xml')) {
              results.push(fullPath);
            }
          }
        } catch (error) {
          // Ignore permission errors, etc.
          console.warn(`Cannot read directory ${dir}:`, error);
        }
        
        return results;
      };

      // Search all workspace folders
      for (const folder of workspaceFolders) {
        const objectFiles = findObjectFilesRecursive(folder.uri.fsPath);
        const parsedObjects = this.objectParser.parseObjects(objectFiles);
        allObjects.push(...parsedObjects);
      }

      return allObjects;
      
    } catch (error) {
      console.error('Error finding object files:', error);
      return [];
    }
  }

  /**
   * Render a single object when no workspace context is available.
   */
  private renderSingleObject(model: SalesforceObject): string {
    return this.erdPanel.generateERDView([model], model.name);
  }

  /**
   * Render an empty state when no object could be parsed.
   */
  private renderEmpty(): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>No Object Data</title>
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
          <div class="icon">📊</div>
          <h1>Unable to Display Object</h1>
          <p>
            The object metadata file could not be parsed or does not contain valid CustomObject data.
          </p>
          <p>
            Please ensure the file is a valid <code>*.object-meta.xml</code> file.
          </p>
        </div>
      </body>
      </html>
    `;
  }
}

