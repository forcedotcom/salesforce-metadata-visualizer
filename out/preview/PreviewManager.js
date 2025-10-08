"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.PreviewManager = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const ObjectParser_1 = require("../parser/ObjectParser");
const FlowParser_1 = require("../parser/FlowParser");
const FlowDiagramGenerator_1 = require("./FlowDiagramGenerator");
const FlexipageParser_1 = require("../parser/FlexipageParser");
const FlexipagePreviewGenerator_1 = require("./FlexipagePreviewGenerator");
const MetadataVisualizerPanel_1 = require("../webview/MetadataVisualizerPanel");
class PreviewManager {
    constructor() {
        this.allObjects = [];
        this.objectParser = new ObjectParser_1.ObjectParser();
        this.flowParser = new FlowParser_1.FlowParser();
        this.flowDiagramGenerator = new FlowDiagramGenerator_1.FlowDiagramGenerator();
        this.flexipageParser = new FlexipageParser_1.FlexipageParser();
        this.flexipagePreviewGenerator = new FlexipagePreviewGenerator_1.FlexipagePreviewGenerator();
    }
    /**
     * Scan workspace for all .object-meta.xml files
     */
    async scanWorkspace() {
        const objectFiles = await vscode.workspace.findFiles('**/*.object-meta.xml', '**/node_modules/**');
        if (objectFiles.length === 0) {
            console.log('No .object-meta.xml files found in workspace');
            this.allObjects = [];
            return;
        }
        console.log(`Found ${objectFiles.length} object files`);
        // Parse all object files
        const filePaths = objectFiles.map((uri) => uri.fsPath);
        this.allObjects = this.objectParser.parseObjects(filePaths);
        console.log(`Successfully parsed ${this.allObjects.length} objects`);
    }
    /**
     * Get the object name from a file path
     */
    getObjectNameFromPath(filePath) {
        const fileName = path.basename(filePath);
        return fileName.replace('.object-meta.xml', '');
    }
    /**
     * Show preview for a specific file (object or flow)
     */
    async showPreview(documentUri, extensionUri) {
        const filePath = documentUri.fsPath;
        // Check if it's a flow file
        if (this.isSalesforceFlowFile(filePath)) {
            await this.showFlowPreview(documentUri, extensionUri);
            return;
        }
        // Check if it's a FlexiPage file
        if (this.isSalesforceFlexipageFile(filePath)) {
            await this.showFlexipagePreview(documentUri, extensionUri);
            return;
        }
        // Otherwise, handle as object file
        // Create or show the panel
        const panel = MetadataVisualizerPanel_1.MetadataVisualizerPanel.createOrShow(extensionUri);
        panel.showLoading();
        // Scan workspace for all objects
        await this.scanWorkspace();
        // Determine which object to highlight
        const objectName = this.getObjectNameFromPath(documentUri.fsPath);
        this.currentHighlightedObject = objectName;
        // Update the diagram
        if (this.allObjects.length === 0) {
            panel.showEmpty();
        }
        else {
            panel.showERD(this.allObjects, this.currentHighlightedObject);
        }
    }
    /**
     * Show preview for a flow file
     */
    async showFlowPreview(documentUri, extensionUri) {
        const panel = MetadataVisualizerPanel_1.MetadataVisualizerPanel.createOrShow(extensionUri);
        panel.showLoading();
        try {
            // Parse the flow file
            const flow = await this.flowParser.parseFlowFile(documentUri.fsPath);
            // Generate flow diagram HTML
            const flowFileName = path.basename(documentUri.fsPath);
            const flowHTML = this.flowDiagramGenerator.generateHTML(flow, flowFileName);
            // Show in panel
            panel.showFlowDiagram(flowHTML);
        }
        catch (error) {
            console.error('Error parsing flow file:', error);
            vscode.window.showErrorMessage(`Failed to parse flow file: ${error}`);
            panel.showUnsupported();
        }
    }
    /**
     * Show preview for a FlexiPage file
     */
    async showFlexipagePreview(documentUri, extensionUri) {
        const panel = MetadataVisualizerPanel_1.MetadataVisualizerPanel.createOrShow(extensionUri);
        panel.showLoading();
        try {
            const flexi = await this.flexipageParser.parseFlexipageFile(documentUri.fsPath);
            const fileName = path.basename(documentUri.fsPath);
            const html = this.flexipagePreviewGenerator.generateHTML(flexi, fileName);
            panel.showFlexipage(html);
        }
        catch (error) {
            console.error('Error parsing FlexiPage file:', error);
            vscode.window.showErrorMessage(`Failed to parse FlexiPage file: ${error}`);
            panel.showUnsupported();
        }
    }
    /**
     * Refresh the preview (rescan workspace)
     */
    async refreshPreview(extensionUri) {
        const panel = MetadataVisualizerPanel_1.MetadataVisualizerPanel.currentPanel;
        if (!panel) {
            return;
        }
        panel.showLoading();
        await this.scanWorkspace();
        if (this.allObjects.length === 0) {
            panel.showEmpty();
        }
        else {
            panel.showERD(this.allObjects, this.currentHighlightedObject);
        }
    }
    /**
     * Update preview when switching to a different object file
     */
    async updateHighlight(documentUri, extensionUri) {
        const panel = MetadataVisualizerPanel_1.MetadataVisualizerPanel.currentPanel;
        if (!panel) {
            // If no panel exists, create one
            await this.showPreview(documentUri, extensionUri);
            return;
        }
        // Update the highlighted object
        const objectName = this.getObjectNameFromPath(documentUri.fsPath);
        this.currentHighlightedObject = objectName;
        // Update the diagram with new highlight
        if (this.allObjects.length > 0) {
            panel.showERD(this.allObjects, this.currentHighlightedObject);
        }
    }
    /**
     * Show unsupported file type message
     */
    showUnsupported() {
        const panel = MetadataVisualizerPanel_1.MetadataVisualizerPanel.currentPanel;
        if (panel) {
            panel.showUnsupported();
        }
    }
    /**
     * Check if a document is a Salesforce object file
     */
    isSalesforceObjectFile(document) {
        return document.fileName.endsWith('.object-meta.xml');
    }
    /**
     * Check if a file is a Salesforce flow file
     */
    isSalesforceFlowFile(filePath) {
        return filePath.endsWith('.flow-meta.xml');
    }
    /**
     * Check if a file is a Salesforce FlexiPage file
     */
    isSalesforceFlexipageFile(filePath) {
        return filePath.endsWith('.flexipage-meta.xml');
    }
    /**
     * Check if a file is any supported Salesforce metadata file
     */
    isSupportedFile(filePath) {
        return this.isSalesforceFlowFile(filePath) || this.isSalesforceFlexipageFile(filePath) || filePath.endsWith('.object-meta.xml');
    }
}
exports.PreviewManager = PreviewManager;
//# sourceMappingURL=PreviewManager.js.map