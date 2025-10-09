import * as vscode from 'vscode';
import { BaseReadonlyCustomEditorProvider } from './base/BaseReadonlyCustomEditorProvider';
import { SalesforceObject } from '../parser/ObjectParser';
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
export declare class ObjectMetaXmlEditorProvider extends BaseReadonlyCustomEditorProvider<SalesforceObject> {
    /**
     * Unique identifier for this custom editor.
     * Must match the viewType in package.json customEditors contribution.
     */
    static readonly viewType = "salesforce.objectMetaXml";
    readonly viewType = "salesforce.objectMetaXml";
    /**
     * Glob pattern to watch all object metadata files in the workspace.
     */
    readonly filenameGlob = "**/*.object-meta.xml";
    private readonly objectParser;
    private readonly erdPanel;
    constructor(context: vscode.ExtensionContext);
    /**
     * Parse an object metadata file into a SalesforceObject model.
     * @param uri The URI of the object file to parse
     * @returns The parsed SalesforceObject or null if parsing fails
     */
    protected parse(uri: vscode.Uri): Promise<SalesforceObject | null>;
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
    protected render(model: SalesforceObject | null, webview: vscode.Webview): string;
    /**
     * Find and parse all object metadata files in the workspace.
     * This is called during rendering to build the complete ERD.
     *
     * @returns Array of all parsed SalesforceObject instances
     */
    private findAndParseAllObjects;
    /**
     * Render a single object when no workspace context is available.
     */
    private renderSingleObject;
    /**
     * Render an empty state when no object could be parsed.
     */
    private renderEmpty;
}
//# sourceMappingURL=ObjectMetaXmlEditorProvider.d.ts.map