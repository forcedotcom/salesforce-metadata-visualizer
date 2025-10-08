import * as vscode from 'vscode';
export declare class PreviewManager {
    private objectParser;
    private flowParser;
    private flowDiagramGenerator;
    private flexipageParser;
    private flexipagePreviewGenerator;
    private appParser;
    private appPreviewGenerator;
    private permissionSetParser;
    private allObjects;
    private currentHighlightedObject?;
    private lwrServer?;
    private lwrServerPort;
    private context;
    constructor(context: vscode.ExtensionContext);
    /**
     * Initialize LWR server for LWC preview
     * @param extensionUri - VS Code extension URI
     */
    private initializeLwrServer;
    /**
     * Scan workspace for all .object-meta.xml files
     */
    scanWorkspace(): Promise<void>;
    /**
     * Get the object name from a file path
     */
    private getObjectNameFromPath;
    /**
     * Show preview for a specific file (object, flow, flexipage, app, or LWC)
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
     * Show preview for a Custom Application file
     */
    showAppPreview(documentUri: vscode.Uri, extensionUri: vscode.Uri): Promise<void>;
    /**
     * Show preview for a Permission Set file
     */
    showPermissionSetPreview(documentUri: vscode.Uri, extensionUri: vscode.Uri): Promise<void>;
    /**
     * Show preview for an Object file
     */
    showObjectPreview(documentUri: vscode.Uri, extensionUri: vscode.Uri): Promise<void>;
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
     * Check if a file is a Salesforce object file
     */
    isSalesforceObjectFile(filePath: string): boolean;
    /**
     * Check if a file is a Salesforce flow file
     */
    isSalesforceFlowFile(filePath: string): boolean;
    /**
     * Check if a file is a Salesforce FlexiPage file
     */
    isSalesforceFlexipageFile(filePath: string): boolean;
    /**
     * Check if a file is a Salesforce Custom Application file
     */
    isSalesforceAppFile(filePath: string): boolean;
    /**
     * Check if a file is a Permission Set file
     */
    isPermissionSetFile(filePath: string): boolean;
    /**
     * Check if a file is an LWC file
     */
    isLwcFile(filePath: string): boolean;
    /**
     * Check if a file is any supported Salesforce metadata file
     */
    isSupportedFile(filePath: string): boolean;
    /**
     * Show interactive preview for an LWC component
     */
    showLwcPreview(documentUri: vscode.Uri, extensionUri: vscode.Uri): Promise<void>;
    /**
     * Extract LWC component info from file path
     */
    private getLwcComponentInfoFromPath;
    /**
     * Dispose resources (cleanup)
     */
    dispose(): void;
}
//# sourceMappingURL=PreviewManager.d.ts.map