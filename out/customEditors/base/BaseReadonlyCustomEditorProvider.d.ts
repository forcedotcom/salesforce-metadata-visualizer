import * as vscode from 'vscode';
/**
 * Base class for custom readonly editors for Salesforce metadata types.
 *
 * This abstract class provides common functionality for custom editors:
 * - Document lifecycle management (open/close)
 * - File system watching and auto-refresh
 * - Webview rendering pipeline
 *
 * Subclasses need only implement:
 * - viewType: unique identifier for the editor
 * - filenameGlob: pattern to match files (e.g., "**\/*.object-meta.xml")
 * - parse(uri): convert file to typed model
 * - render(model, webview): generate HTML from model
 *
 * @template TModel The type of the parsed metadata model
 */
export declare abstract class BaseReadonlyCustomEditorProvider<TModel> implements vscode.CustomReadonlyEditorProvider<vscode.CustomDocument> {
    protected readonly context: vscode.ExtensionContext;
    /**
     * Unique identifier for this custom editor type.
     * Must match the viewType in package.json contributions.
     */
    abstract readonly viewType: string;
    /**
     * Glob pattern to watch for file changes.
     * Example: "**\/*.object-meta.xml"
     */
    abstract readonly filenameGlob: string;
    /**
     * Parse a metadata file into a typed model.
     * @param uri The URI of the file to parse
     * @returns Promise resolving to the parsed model, or null if parsing fails
     */
    protected abstract parse(uri: vscode.Uri): Promise<TModel | null>;
    /**
     * Render the model as HTML for the webview.
     * @param model The parsed model to render
     * @param webview The webview instance (for resource URIs, CSP, etc.)
     * @returns HTML string to display in the webview
     */
    protected abstract render(model: TModel | null, webview: vscode.Webview): string;
    constructor(context: vscode.ExtensionContext);
    /**
     * Called when a custom document is opened.
     * For readonly editors, this is minimal - just track the URI.
     */
    openCustomDocument(uri: vscode.Uri): Promise<vscode.CustomDocument>;
    /**
     * Called to set up the webview for the custom editor.
     * This method:
     * - Configures webview options (scripts, etc.)
     * - Performs initial render
     * - Sets up file watchers for auto-refresh
     * - Handles cleanup on dispose
     */
    resolveCustomEditor(document: vscode.CustomDocument, webviewPanel: vscode.WebviewPanel): Promise<void>;
    /**
     * Handle messages received from the webview.
     * Subclasses can override to handle custom messages.
     *
     * @param message The message received from the webview
     * @param document The custom document
     * @param webviewPanel The webview panel
     */
    protected handleMessage(message: any, document: vscode.CustomDocument, webviewPanel: vscode.WebviewPanel): Promise<void>;
    /**
     * Handle opening a file in the editor.
     * This is called when the user clicks on an object in the visualization.
     *
     * @param filePath Path to the object file
     * @param objectName Name of the object
     * @param currentDocument The current document being viewed
     * @param webviewPanel The current webview panel
     */
    private handleOpenFile;
    /**
     * Generate error HTML when rendering fails.
     * Subclasses can override to provide custom error UI.
     */
    protected renderError(message: string, error: unknown): string;
    /**
     * Escape HTML to prevent XSS
     */
    protected escapeHtml(unsafe: string): string;
}
//# sourceMappingURL=BaseReadonlyCustomEditorProvider.d.ts.map