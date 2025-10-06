import * as vscode from 'vscode';
export declare class PreviewManager {
    private objectParser;
    private flowParser;
    private flowDiagramGenerator;
    private flexipageParser;
    private flexipagePreviewGenerator;
    private allObjects;
    private currentHighlightedObject?;
    constructor();
    /**
     * Scan workspace for all .object-meta.xml files
     */
    scanWorkspace(): Promise<void>;
    /**
     * Get the object name from a file path
     */
    private getObjectNameFromPath;
    /**
     * Show preview for a specific file (object or flow)
     */
    showPreview(documentUri: vscode.Uri, extensionUri: vscode.Uri): Promise<void>;
    /**
     * Show preview for a flow file
     */
    showFlowPreview(documentUri: vscode.Uri, extensionUri: vscode.Uri): Promise<void>;
    /**
     * Show preview for a FlexiPage file
     */
    showFlexipagePreview(documentUri: vscode.Uri, extensionUri: vscode.Uri): Promise<void>;
    /**
     * Refresh the preview (rescan workspace)
     */
    refreshPreview(extensionUri: vscode.Uri): Promise<void>;
    /**
     * Update preview when switching to a different object file
     */
    updateHighlight(documentUri: vscode.Uri, extensionUri: vscode.Uri): Promise<void>;
    /**
     * Show unsupported file type message
     */
    showUnsupported(): void;
    /**
     * Check if a document is a Salesforce object file
     */
    isSalesforceObjectFile(document: vscode.TextDocument): boolean;
    /**
     * Check if a file is a Salesforce flow file
     */
    isSalesforceFlowFile(filePath: string): boolean;
    /**
     * Check if a file is a Salesforce FlexiPage file
     */
    isSalesforceFlexipageFile(filePath: string): boolean;
    /**
     * Check if a file is any supported Salesforce metadata file
     */
    isSupportedFile(filePath: string): boolean;
}
//# sourceMappingURL=PreviewManager.d.ts.map