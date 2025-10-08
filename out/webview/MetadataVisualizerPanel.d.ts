import * as vscode from 'vscode';
import { SalesforceObject } from '../parser/ObjectParser';
interface IPreviewManager {
    handleWebviewMessage(message: any): Promise<void>;
}
/**
 * Main panel for visualizing Salesforce metadata
 * Supports multiple visualization types (ERD, flows, validation rules, etc.)
 */
export declare class MetadataVisualizerPanel {
    static currentPanel: MetadataVisualizerPanel | undefined;
    private readonly _panel;
    private readonly _erdPanel;
    private _disposables;
    private _previewManager?;
    private constructor();
    /**
     * Create or show the metadata visualizer panel
     * Always opens in ViewColumn.Two (right side) as a separate section
     */
    static createOrShow(extensionUri: vscode.Uri, previewManager?: IPreviewManager): MetadataVisualizerPanel;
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
    private getLoadingHTML;
    private getErrorHTML;
    private getEmptyHTML;
    private getUnsupportedHTML;
    private getLwcPreviewHTML;
    /**
     * Post a message to the webview
     */
    postMessage(message: any): void;
    dispose(): void;
}
export {};
//# sourceMappingURL=MetadataVisualizerPanel.d.ts.map