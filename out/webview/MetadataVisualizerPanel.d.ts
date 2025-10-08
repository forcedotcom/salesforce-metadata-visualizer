import * as vscode from 'vscode';
import { SalesforceObject } from '../parser/ObjectParser';
import { PermissionSet } from '../parser/PermissionSetParser';
/**
 * Main panel for visualizing Salesforce metadata
 * Supports multiple visualization types (ERD, flows, validation rules, etc.)
 */
export declare class MetadataVisualizerPanel {
    static currentPanel: MetadataVisualizerPanel | undefined;
    private static readonly PANEL_VIEW_TYPE;
    private readonly _panel;
    private readonly _erdPanel;
    private readonly _permissionSetPanel;
    private _disposables;
    private constructor();
    /**
     * Create or show the metadata visualizer panel
     * Always opens in ViewColumn.Two (right side) as a separate section
     */
    static createOrShow(extensionUri: vscode.Uri): MetadataVisualizerPanel;
    /**
     * Show ERD diagram for Salesforce objects
     */
    showERD(objects: SalesforceObject[], highlightedObject?: string): void;
    /**
     * Show loading state
     */
    showLoading(): void;
    /**
     * Show error message
     */
    showError(message: string): void;
    /**
     * Show empty state (no objects found)
     */
    showEmpty(): void;
    /**
     * Show unsupported file type message
     */
    showUnsupported(): void;
    /**
     * Show flow diagram
     */
    showFlowDiagram(flowHTML: string): void;
    /**
     * Show FlexiPage preview
     */
    showFlexipage(flexiHTML: string): void;
    /**
     * Show LWC interactive preview
     */
    showLwcPreview(previewUrl: string, componentName: string): void;
    /**
     * Show custom app preview
     */
    showApp(appHTML: string): void;
    /**
     * Show Permission Set visualization
     */
    showPermissionSet(permSet: PermissionSet, filePath?: string): void;
    /**
     * Handle saving permission set changes
     */
    private handleSavePermissionSet;
    private getLoadingHTML;
    private getErrorHTML;
    private getEmptyHTML;
    private getUnsupportedHTML;
    private getLwcPreviewHTML;
    dispose(): void;
}
//# sourceMappingURL=MetadataVisualizerPanel.d.ts.map