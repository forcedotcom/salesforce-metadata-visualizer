import * as vscode from 'vscode';
import { BaseReadonlyCustomEditorProvider } from './base/BaseReadonlyCustomEditorProvider';
import { SalesforceFlow } from '../parser/FlowParser';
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
export declare class FlowMetaXmlEditorProvider extends BaseReadonlyCustomEditorProvider<SalesforceFlow> {
    /**
     * Unique identifier for this custom editor.
     * Must match the viewType in package.json customEditors contribution.
     */
    static readonly viewType = "salesforce.flowMetaXml";
    readonly viewType = "salesforce.flowMetaXml";
    /**
     * Glob pattern to watch all flow metadata files in the workspace.
     */
    readonly filenameGlob = "**/*.flow-meta.xml";
    private readonly flowParser;
    private readonly flowDiagramGenerator;
    constructor(context: vscode.ExtensionContext);
    /**
     * Parse a flow metadata file into a SalesforceFlow model.
     * @param uri The URI of the flow file to parse
     * @returns The parsed SalesforceFlow or null if parsing fails
     */
    protected parse(uri: vscode.Uri): Promise<SalesforceFlow | null>;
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
    protected render(model: SalesforceFlow | null, webview: vscode.Webview): string;
    /**
     * Render an empty state when no flow could be parsed.
     */
    private renderEmpty;
}
//# sourceMappingURL=FlowMetaXmlEditorProvider.d.ts.map