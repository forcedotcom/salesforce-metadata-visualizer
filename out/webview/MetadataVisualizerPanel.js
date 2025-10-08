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
exports.MetadataVisualizerPanel = void 0;
const vscode = __importStar(require("vscode"));
const ERDPanel_1 = require("./ERDPanel");
/**
 * Main panel for visualizing Salesforce metadata
 * Supports multiple visualization types (ERD, flows, validation rules, etc.)
 */
class MetadataVisualizerPanel {
    constructor(panel) {
        this._disposables = [];
        this._panel = panel;
        this._erdPanel = new ERDPanel_1.ERDPanel();
        // Handle panel disposal
        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);
    }
    /**
     * Create or show the metadata visualizer panel
     * Always opens in ViewColumn.Two (right side) as a separate section
     */
    static createOrShow(extensionUri) {
        // Always use ViewColumn.Two for the visualizer - treats it as a separate section
        const column = vscode.ViewColumn.Two;
        // If we already have a panel, reveal it without stealing focus
        if (MetadataVisualizerPanel.currentPanel) {
            // Use preserveFocus: true to prevent the panel from being selected
            MetadataVisualizerPanel.currentPanel._panel.reveal(column, true);
            return MetadataVisualizerPanel.currentPanel;
        }
        // Create a new panel in ViewColumn.Two (right side)
        // This ensures it's always in a separate section from the main editor (ViewColumn.One)
        const panel = vscode.window.createWebviewPanel('salesforceMetadataVisualizer', '🔷 Metadata Visualizer', { viewColumn: column, preserveFocus: true }, {
            enableScripts: true,
            retainContextWhenHidden: true,
            localResourceRoots: [extensionUri]
        });
        MetadataVisualizerPanel.currentPanel = new MetadataVisualizerPanel(panel);
        return MetadataVisualizerPanel.currentPanel;
    }
    /**
     * Show ERD diagram for Salesforce objects
     */
    showERD(objects, highlightedObject) {
        const html = this._erdPanel.generateERDView(objects, highlightedObject);
        this._panel.webview.html = html;
    }
    /**
     * Show loading state
     */
    showLoading() {
        this._panel.webview.html = this.getLoadingHTML();
    }
    /**
     * Show error message
     */
    showError(message) {
        this._panel.webview.html = this.getErrorHTML(message);
    }
    /**
     * Show empty state (no objects found)
     */
    showEmpty() {
        this._panel.webview.html = this.getEmptyHTML();
    }
    /**
     * Show unsupported file type message
     */
    showUnsupported() {
        this._panel.webview.html = this.getUnsupportedHTML();
    }
    /**
     * Show flow diagram
     */
    showFlowDiagram(flowHTML) {
        this._panel.webview.html = flowHTML;
    }
    /**
     * Show FlexiPage preview
     */
    showFlexipage(flexiHTML) {
        this._panel.webview.html = flexiHTML;
    }
    getLoadingHTML() {
        return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Loading...</title>
        <style>
          body {
            margin: 0;
            padding: 0;
            background-color: #1e1e1e;
            color: #d4d4d4;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
          }
          .loading {
            text-align: center;
          }
          .spinner {
            border: 4px solid #333;
            border-top: 4px solid #4fc3f7;
            border-radius: 50%;
            width: 50px;
            height: 50px;
            animation: spin 1s linear infinite;
            margin: 0 auto 20px;
          }
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        </style>
      </head>
      <body>
        <div class="loading">
          <div class="spinner"></div>
          <p>Loading Salesforce Metadata...</p>
        </div>
      </body>
      </html>
    `;
    }
    getErrorHTML(message) {
        return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Error</title>
        <style>
          body {
            margin: 0;
            padding: 20px;
            background-color: #1e1e1e;
            color: #d4d4d4;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          }
          .error {
            background-color: #5c2d2d;
            border-left: 4px solid #f44336;
            padding: 20px;
            border-radius: 4px;
            margin: 20px;
          }
          .error h2 {
            margin-top: 0;
            color: #f44336;
          }
        </style>
      </head>
      <body>
        <div class="error">
          <h2>❌ Error</h2>
          <p>${message}</p>
        </div>
      </body>
      </html>
    `;
    }
    getEmptyHTML() {
        return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>No Objects Found</title>
        <style>
          body {
            margin: 0;
            padding: 0;
            background-color: #1e1e1e;
            color: #d4d4d4;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
          }
          .empty {
            text-align: center;
            max-width: 500px;
            padding: 20px;
          }
          .empty h2 {
            color: #9e9e9e;
            margin-bottom: 10px;
          }
          .empty p {
            color: #757575;
            line-height: 1.6;
          }
          .icon {
            font-size: 64px;
            margin-bottom: 20px;
          }
        </style>
      </head>
      <body>
        <div class="empty">
          <div class="icon">📊</div>
          <h2>No Salesforce Objects Found</h2>
          <p>No <code>.object-meta.xml</code> files were found in your workspace.</p>
          <p>Make sure you have Salesforce custom object files in your project.</p>
        </div>
      </body>
      </html>
    `;
    }
    getUnsupportedHTML() {
        return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Preview Not Supported</title>
        <style>
          body {
            margin: 0;
            padding: 0;
            background-color: #1e1e1e;
            color: #d4d4d4;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
          }
          .unsupported {
            text-align: center;
            max-width: 500px;
            padding: 20px;
          }
          .unsupported h2 {
            color: #ffb74d;
            margin-bottom: 15px;
          }
          .unsupported p {
            color: #9e9e9e;
            line-height: 1.6;
            margin-bottom: 10px;
          }
          .unsupported code {
            background-color: #2d2d2d;
            padding: 2px 6px;
            border-radius: 3px;
            color: #4fc3f7;
          }
          .icon {
            font-size: 64px;
            margin-bottom: 20px;
          }
        </style>
      </head>
      <body>
        <div class="unsupported">
          <div class="icon">⚠️</div>
          <h2>Preview is not supported yet</h2>
          <p>The Salesforce Metadata Visualizer does not support this metadata.</p>
        </div>
      </body>
      </html>
    `;
    }
    dispose() {
        MetadataVisualizerPanel.currentPanel = undefined;
        // Clean up resources
        this._panel.dispose();
        while (this._disposables.length) {
            const disposable = this._disposables.pop();
            if (disposable) {
                disposable.dispose();
            }
        }
    }
}
exports.MetadataVisualizerPanel = MetadataVisualizerPanel;
//# sourceMappingURL=MetadataVisualizerPanel.js.map