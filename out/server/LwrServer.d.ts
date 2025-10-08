/**
 * Official LWR server manager
 * Manages LWR server lifecycle and component syncing
 */
export declare class LwrServer {
    private lwrProcess;
    private port;
    private isRunning;
    private lwrProjectPath;
    private lwrModulesPath;
    private extensionPath;
    private workspaceStoragePath;
    constructor(extensionPath: string, workspaceStoragePath: string);
    /**
     * Ensure LWR project exists in workspace storage
     * Copies template from extension on first use
     */
    private ensureLwrProjectExists;
    /**
     * Recursively copy directory
     */
    private copyDirectoryRecursive;
    /**
     * Start the LWR server
     */
    start(): Promise<number>;
    /**
     * Stop the LWR server
     */
    stop(): Promise<void>;
    /**
     * Get the server port
     */
    getPort(): number;
    /**
     * Check if server is running
     */
    isServerRunning(): boolean;
    /**
     * Sync component from SFDX to LWR modules
     */
    syncComponent(namespace: string, componentName: string): Promise<boolean>;
    /**
     * Create a preview wrapper component that imports and renders the target component
     */
    private createPreviewWrapper;
    /**
     * Find component in SFDX project structure
     */
    private findComponentInSfdx;
    /**
     * Get preview URL for a component
     */
    getPreviewUrl(namespace: string, componentName: string): string;
}
//# sourceMappingURL=LwrServer.d.ts.map