/******/ (() => { // webpackBootstrap
/******/ 	var __webpack_modules__ = ([
/* 0 */,
/* 1 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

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
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.PreviewManager = void 0;
const vscode = __importStar(__webpack_require__(2));
const path = __importStar(__webpack_require__(3));
const fs = __importStar(__webpack_require__(4));
const ObjectParser_1 = __webpack_require__(5);
const FlowParser_1 = __webpack_require__(19);
const FlowDiagramGenerator_1 = __webpack_require__(64);
const FlexipageParser_1 = __webpack_require__(65);
const FlexipagePreviewGenerator_1 = __webpack_require__(66);
const CustomApplicationParser_1 = __webpack_require__(67);
const AppPreviewGenerator_1 = __webpack_require__(68);
const PermissionSetParser_1 = __webpack_require__(69);
const MetadataVisualizerPanel_1 = __webpack_require__(70);
const LwrServer_1 = __webpack_require__(75);
class PreviewManager {
    constructor(context) {
        this.allObjects = [];
        this.lwrServerPort = 3333;
        this.context = context;
        this.objectParser = new ObjectParser_1.ObjectParser();
        this.flowParser = new FlowParser_1.FlowParser();
        this.flowDiagramGenerator = new FlowDiagramGenerator_1.FlowDiagramGenerator();
        this.flexipageParser = new FlexipageParser_1.FlexipageParser();
        this.flexipagePreviewGenerator = new FlexipagePreviewGenerator_1.FlexipagePreviewGenerator();
        this.appParser = new CustomApplicationParser_1.CustomApplicationParser();
        this.appPreviewGenerator = new AppPreviewGenerator_1.AppPreviewGenerator();
        this.permissionSetParser = new PermissionSetParser_1.PermissionSetParser();
    }
    /**
     * Initialize LWR server for LWC preview
     * @param extensionUri - VS Code extension URI
     */
    async initializeLwrServer(extensionUri) {
        console.log('🔍 initializeLwrServer called');
        console.log('🔍 Current lwrServer state:', this.lwrServer ? 'EXISTS' : 'NULL');
        if (!this.lwrServer) {
            console.log('🔍 Creating new LWR server...');
            const workspaceFolders = vscode.workspace.workspaceFolders;
            if (!workspaceFolders || workspaceFolders.length === 0) {
                console.error('❌ No workspace folder found');
                throw new Error('No workspace folder found');
            }
            console.log('🔍 Workspace folder:', workspaceFolders[0].uri.fsPath);
            // Get extension path (read-only)
            let extensionPath;
            if (extensionUri) {
                extensionPath = extensionUri.fsPath;
                console.log('🔍 Using extension URI:', extensionPath);
            }
            else {
                // Fallback to relative path
                extensionPath = path.join(__dirname, '..', '..');
                console.log('🔍 Using relative path:', extensionPath);
            }
            // Get workspace storage path (writable!)
            const workspaceStoragePath = this.context.storageUri?.fsPath || this.context.globalStorageUri.fsPath;
            // Ensure storage directory exists
            if (!fs.existsSync(workspaceStoragePath)) {
                fs.mkdirSync(workspaceStoragePath, { recursive: true });
            }
            console.log('📁 Extension Path (read-only):', extensionPath);
            console.log('📁 Workspace Storage (writable):', workspaceStoragePath);
            // Create LWR server with both paths
            this.lwrServer = new LwrServer_1.LwrServer(extensionPath, workspaceStoragePath);
            console.log('🔍 LWR server instance created');
            try {
                console.log('🔍 Starting LWR server...');
                this.lwrServerPort = await this.lwrServer.start();
                console.log(`🚀 LWR Server started on port ${this.lwrServerPort}`);
            }
            catch (error) {
                console.error('❌ Failed to start LWR server:', error);
                throw error;
            }
        }
        else {
            console.log('✅ LWR server already running on port', this.lwrServerPort);
        }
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
     * Show preview for a specific file (object, flow, flexipage, app, or LWC)
     */
    async showPreview(documentUri, extensionUri) {
        const filePath = documentUri.fsPath;
        console.log('🔍 showPreview called for:', filePath);
        // Check if it's an LWC file
        const isLwc = this.isLwcFile(filePath);
        console.log('🔍 isLwcFile check:', isLwc);
        if (isLwc) {
            console.log('✅ Detected as LWC file, calling showLwcPreview...');
            await this.showLwcPreview(documentUri, extensionUri);
            return;
        }
        // Check if it's a flow file
        if (this.isSalesforceFlowFile(filePath)) {
            console.log('✅ Detected as Flow file');
            await this.showFlowPreview(documentUri, extensionUri);
            return;
        }
        // Check if it's a FlexiPage file
        if (this.isSalesforceFlexipageFile(filePath)) {
            console.log('✅ Detected as FlexiPage file');
            await this.showFlexipagePreview(documentUri, extensionUri);
            return;
        }
        // Check if it's a custom app file
        if (this.isSalesforceAppFile(filePath)) {
            console.log('✅ Detected as Custom App file');
            await this.showAppPreview(documentUri, extensionUri);
            return;
        }
        // Check if it's a Permission Set file
        if (this.isPermissionSetFile(filePath)) {
            console.log('✅ Detected as Permission Set file');
            await this.showPermissionSetPreview(documentUri, extensionUri);
            return;
        }
        // Check if it's an Object file
        if (this.isSalesforceObjectFile(filePath)) {
            console.log('✅ Detected as Object file');
            await this.showObjectPreview(documentUri, extensionUri);
            return;
        }
        // If we get here, it's an unsupported file type
        console.log('❌ Unsupported file type');
        const panel = MetadataVisualizerPanel_1.MetadataVisualizerPanel.currentPanel;
        if (panel) {
            panel.showUnsupported();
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
     * Show preview for a Custom Application file
     */
    async showAppPreview(documentUri, extensionUri) {
        const panel = MetadataVisualizerPanel_1.MetadataVisualizerPanel.createOrShow(extensionUri);
        panel.showLoading();
        try {
            const app = await this.appParser.parseApplicationFile(documentUri.fsPath);
            if (!app) {
                throw new Error('Failed to parse application file');
            }
            const fileName = path.basename(documentUri.fsPath);
            const html = this.appPreviewGenerator.generateHTML(app, fileName);
            panel.showApp(html);
        }
        catch (error) {
            console.error('Error parsing Custom App file:', error);
            vscode.window.showErrorMessage(`Failed to parse Custom App file: ${error}`);
            panel.showUnsupported();
        }
    }
    /**
     * Show preview for a Permission Set file
     */
    async showPermissionSetPreview(documentUri, extensionUri) {
        const panel = MetadataVisualizerPanel_1.MetadataVisualizerPanel.createOrShow(extensionUri);
        panel.showLoading();
        try {
            const permSet = this.permissionSetParser.parsePermissionSetFile(documentUri.fsPath);
            if (!permSet) {
                throw new Error('Failed to parse permission set file');
            }
            // Pass file path to enable editing
            panel.showPermissionSet(permSet, documentUri.fsPath);
        }
        catch (error) {
            console.error('Error parsing Permission Set file:', error);
            vscode.window.showErrorMessage(`Failed to parse Permission Set file: ${error}`);
            panel.showUnsupported();
        }
    }
    /**
     * Show preview for an Object file
     */
    async showObjectPreview(documentUri, extensionUri) {
        const panel = MetadataVisualizerPanel_1.MetadataVisualizerPanel.createOrShow(extensionUri);
        panel.showLoading();
        try {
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
        catch (error) {
            console.error('Error showing Object preview:', error);
            vscode.window.showErrorMessage(`Failed to show Object preview: ${error}`);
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
     * Check if a file is a Salesforce object file
     */
    isSalesforceObjectFile(filePath) {
        return filePath.endsWith('.object-meta.xml');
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
     * Check if a file is a Salesforce Custom Application file
     */
    isSalesforceAppFile(filePath) {
        return filePath.endsWith('.app-meta.xml');
    }
    /**
     * Check if a file is a Permission Set file
     */
    isPermissionSetFile(filePath) {
        return filePath.endsWith('.permissionset-meta.xml');
    }
    /**
     * Check if a file is an LWC file
     */
    isLwcFile(filePath) {
        // LWC files are .js, .html, .css files inside lwc/ or force-app/main/default/lwc/ directories
        const normalizedPath = filePath.replace(/\\/g, '/');
        return ((normalizedPath.includes('/lwc/') || normalizedPath.includes('/force-app/main/default/lwc/')) &&
            (filePath.endsWith('.js') || filePath.endsWith('.html') || filePath.endsWith('.css')));
    }
    /**
     * Check if a file is any supported Salesforce metadata file
     */
    isSupportedFile(filePath) {
        return (this.isLwcFile(filePath) ||
            this.isSalesforceFlowFile(filePath) ||
            this.isSalesforceFlexipageFile(filePath) ||
            this.isSalesforceAppFile(filePath) ||
            this.isPermissionSetFile(filePath) ||
            this.isSalesforceObjectFile(filePath));
    }
    /**
     * Show interactive preview for an LWC component
     */
    async showLwcPreview(documentUri, extensionUri) {
        const filePath = documentUri.fsPath;
        console.log('🔍 showLwcPreview called for:', filePath);
        try {
            // Initialize LWR server if not already running
            console.log('🔍 Initializing LWR server...');
            await this.initializeLwrServer(extensionUri);
            console.log('🔍 LWR server initialization complete');
            // Get component info from file path
            console.log('🔍 Extracting component info from path...');
            const componentInfo = this.getLwcComponentInfoFromPath(filePath);
            if (!componentInfo) {
                console.error('❌ Could not determine LWC component from file path:', filePath);
                vscode.window.showErrorMessage('Could not determine LWC component from file path');
                return;
            }
            const { namespace, componentName } = componentInfo;
            console.log(`🔍 Component info: ${namespace}/${componentName}`);
            // Create or show the panel
            console.log('🔍 Creating/showing panel...');
            const panel = MetadataVisualizerPanel_1.MetadataVisualizerPanel.createOrShow(extensionUri);
            panel.showLoading();
            // Sync component to LWR modules
            console.log(`🔄 Syncing component to LWR modules...`);
            const synced = await this.lwrServer.syncComponent(namespace, componentName);
            if (!synced) {
                console.error(`❌ Failed to sync component`);
                vscode.window.showErrorMessage(`Failed to sync component ${componentName}`);
                return;
            }
            // Generate preview URL
            const previewUrl = this.lwrServer.getPreviewUrl(namespace, componentName);
            console.log('🔍 Preview URL:', previewUrl);
            // Show LWC preview in panel
            panel.showLwcPreview(previewUrl, componentName);
            console.log(`✅ Showing LWC preview for ${namespace}/${componentName}`);
        }
        catch (error) {
            console.error('❌ Failed to show LWC preview:', error);
            vscode.window.showErrorMessage(`Failed to show LWC preview: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    /**
     * Extract LWC component info from file path
     */
    getLwcComponentInfoFromPath(filePath) {
        console.log('🔍 getLwcComponentInfoFromPath - input:', filePath);
        // Normalize path separators
        const normalizedPath = filePath.replace(/\\/g, '/');
        console.log('🔍 Normalized path:', normalizedPath);
        // Match pattern: .../lwc/componentName/componentName.js
        // This should match: force-app/main/default/lwc/myButton/myButton.html
        // Or: test-lwc/myButton/myButton.html
        // Or: lwc/myButton/myButton.html
        const lwcMatch = normalizedPath.match(/\/lwc\/([^/]+)\//);
        console.log('🔍 LWC match result:', lwcMatch);
        if (lwcMatch) {
            const componentName = lwcMatch[1];
            console.log('✅ Extracted component name:', componentName);
            return {
                namespace: 'c', // Default namespace for custom components
                componentName
            };
        }
        console.log('❌ No match found in path');
        return null;
    }
    /**
     * Dispose resources (cleanup)
     */
    dispose() {
        if (this.lwrServer) {
            this.lwrServer.stop();
            this.lwrServer = undefined;
        }
    }
}
exports.PreviewManager = PreviewManager;


/***/ }),
/* 2 */
/***/ ((module) => {

"use strict";
module.exports = require("vscode");

/***/ }),
/* 3 */
/***/ ((module) => {

"use strict";
module.exports = require("path");

/***/ }),
/* 4 */
/***/ ((module) => {

"use strict";
module.exports = require("fs");

/***/ }),
/* 5 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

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
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ObjectParser = void 0;
const fast_xml_parser_1 = __webpack_require__(6);
const fs = __importStar(__webpack_require__(4));
const path = __importStar(__webpack_require__(3));
class ObjectParser {
    constructor() {
        this.parser = new fast_xml_parser_1.XMLParser({
            ignoreAttributes: false,
            attributeNamePrefix: '@_',
            textNodeName: '#text',
            parseTagValue: false,
            trimValues: true
        });
    }
    /**
     * Extract object name from filename
     * e.g., "Application__c.object-meta.xml" -> "Application__c"
     */
    extractObjectName(filePath) {
        const fileName = path.basename(filePath);
        return fileName.replace('.object-meta.xml', '');
    }
    /**
     * Parse a single .object-meta.xml file
     */
    parseObjectFile(filePath) {
        try {
            const content = fs.readFileSync(filePath, 'utf-8');
            const parsed = this.parser.parse(content);
            if (!parsed.CustomObject) {
                console.warn(`No CustomObject found in ${filePath}`);
                return null;
            }
            const customObject = parsed.CustomObject;
            const objectName = this.extractObjectName(filePath);
            const fields = [];
            const relationships = [];
            // Parse fields
            let fieldArray = customObject.fields;
            if (fieldArray) {
                // Normalize to array if single field
                if (!Array.isArray(fieldArray)) {
                    fieldArray = [fieldArray];
                }
                fieldArray.forEach((field) => {
                    const fieldInfo = {
                        fullName: field.fullName || '',
                        label: field.label,
                        type: field.type || '',
                        referenceTo: field.referenceTo,
                        relationshipName: field.relationshipName,
                        relationshipLabel: field.relationshipLabel,
                        required: field.required === 'true' || field.required === true,
                        description: field.description,
                        length: field.length ? parseInt(field.length) : undefined,
                        precision: field.precision ? parseInt(field.precision) : undefined,
                        scale: field.scale ? parseInt(field.scale) : undefined,
                        externalId: field.externalId === 'true' || field.externalId === true,
                        unique: field.unique === 'true' || field.unique === true
                    };
                    fields.push(fieldInfo);
                    // If this field references another object, it's a relationship
                    if (field.referenceTo && (field.type === 'MasterDetail' || field.type === 'Lookup')) {
                        relationships.push({
                            fromObject: objectName,
                            toObject: field.referenceTo,
                            fieldName: field.fullName,
                            type: field.type,
                            relationshipName: field.relationshipName
                        });
                    }
                });
            }
            return {
                name: objectName,
                label: customObject.label,
                pluralLabel: customObject.pluralLabel,
                filePath,
                fields,
                relationships
            };
        }
        catch (error) {
            console.error(`Error parsing ${filePath}:`, error);
            return null;
        }
    }
    /**
     * Parse multiple object files
     */
    parseObjects(filePaths) {
        const objects = [];
        for (const filePath of filePaths) {
            const obj = this.parseObjectFile(filePath);
            if (obj) {
                objects.push(obj);
            }
        }
        return objects;
    }
}
exports.ObjectParser = ObjectParser;


/***/ }),
/* 6 */
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

"use strict";


const validator = __webpack_require__(7);
const XMLParser = __webpack_require__(9);
const XMLBuilder = __webpack_require__(17);

module.exports = {
  XMLParser: XMLParser,
  XMLValidator: validator,
  XMLBuilder: XMLBuilder
}

/***/ }),
/* 7 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {

"use strict";


const util = __webpack_require__(8);

const defaultOptions = {
  allowBooleanAttributes: false, //A tag can have attributes without any value
  unpairedTags: []
};

//const tagsPattern = new RegExp("<\\/?([\\w:\\-_\.]+)\\s*\/?>","g");
exports.validate = function (xmlData, options) {
  options = Object.assign({}, defaultOptions, options);

  //xmlData = xmlData.replace(/(\r\n|\n|\r)/gm,"");//make it single line
  //xmlData = xmlData.replace(/(^\s*<\?xml.*?\?>)/g,"");//Remove XML starting tag
  //xmlData = xmlData.replace(/(<!DOCTYPE[\s\w\"\.\/\-\:]+(\[.*\])*\s*>)/g,"");//Remove DOCTYPE
  const tags = [];
  let tagFound = false;

  //indicates that the root tag has been closed (aka. depth 0 has been reached)
  let reachedRoot = false;

  if (xmlData[0] === '\ufeff') {
    // check for byte order mark (BOM)
    xmlData = xmlData.substr(1);
  }
  
  for (let i = 0; i < xmlData.length; i++) {

    if (xmlData[i] === '<' && xmlData[i+1] === '?') {
      i+=2;
      i = readPI(xmlData,i);
      if (i.err) return i;
    }else if (xmlData[i] === '<') {
      //starting of tag
      //read until you reach to '>' avoiding any '>' in attribute value
      let tagStartPos = i;
      i++;
      
      if (xmlData[i] === '!') {
        i = readCommentAndCDATA(xmlData, i);
        continue;
      } else {
        let closingTag = false;
        if (xmlData[i] === '/') {
          //closing tag
          closingTag = true;
          i++;
        }
        //read tagname
        let tagName = '';
        for (; i < xmlData.length &&
          xmlData[i] !== '>' &&
          xmlData[i] !== ' ' &&
          xmlData[i] !== '\t' &&
          xmlData[i] !== '\n' &&
          xmlData[i] !== '\r'; i++
        ) {
          tagName += xmlData[i];
        }
        tagName = tagName.trim();
        //console.log(tagName);

        if (tagName[tagName.length - 1] === '/') {
          //self closing tag without attributes
          tagName = tagName.substring(0, tagName.length - 1);
          //continue;
          i--;
        }
        if (!validateTagName(tagName)) {
          let msg;
          if (tagName.trim().length === 0) {
            msg = "Invalid space after '<'.";
          } else {
            msg = "Tag '"+tagName+"' is an invalid name.";
          }
          return getErrorObject('InvalidTag', msg, getLineNumberForPosition(xmlData, i));
        }

        const result = readAttributeStr(xmlData, i);
        if (result === false) {
          return getErrorObject('InvalidAttr', "Attributes for '"+tagName+"' have open quote.", getLineNumberForPosition(xmlData, i));
        }
        let attrStr = result.value;
        i = result.index;

        if (attrStr[attrStr.length - 1] === '/') {
          //self closing tag
          const attrStrStart = i - attrStr.length;
          attrStr = attrStr.substring(0, attrStr.length - 1);
          const isValid = validateAttributeString(attrStr, options);
          if (isValid === true) {
            tagFound = true;
            //continue; //text may presents after self closing tag
          } else {
            //the result from the nested function returns the position of the error within the attribute
            //in order to get the 'true' error line, we need to calculate the position where the attribute begins (i - attrStr.length) and then add the position within the attribute
            //this gives us the absolute index in the entire xml, which we can use to find the line at last
            return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, attrStrStart + isValid.err.line));
          }
        } else if (closingTag) {
          if (!result.tagClosed) {
            return getErrorObject('InvalidTag', "Closing tag '"+tagName+"' doesn't have proper closing.", getLineNumberForPosition(xmlData, i));
          } else if (attrStr.trim().length > 0) {
            return getErrorObject('InvalidTag', "Closing tag '"+tagName+"' can't have attributes or invalid starting.", getLineNumberForPosition(xmlData, tagStartPos));
          } else if (tags.length === 0) {
            return getErrorObject('InvalidTag', "Closing tag '"+tagName+"' has not been opened.", getLineNumberForPosition(xmlData, tagStartPos));
          } else {
            const otg = tags.pop();
            if (tagName !== otg.tagName) {
              let openPos = getLineNumberForPosition(xmlData, otg.tagStartPos);
              return getErrorObject('InvalidTag',
                "Expected closing tag '"+otg.tagName+"' (opened in line "+openPos.line+", col "+openPos.col+") instead of closing tag '"+tagName+"'.",
                getLineNumberForPosition(xmlData, tagStartPos));
            }

            //when there are no more tags, we reached the root level.
            if (tags.length == 0) {
              reachedRoot = true;
            }
          }
        } else {
          const isValid = validateAttributeString(attrStr, options);
          if (isValid !== true) {
            //the result from the nested function returns the position of the error within the attribute
            //in order to get the 'true' error line, we need to calculate the position where the attribute begins (i - attrStr.length) and then add the position within the attribute
            //this gives us the absolute index in the entire xml, which we can use to find the line at last
            return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, i - attrStr.length + isValid.err.line));
          }

          //if the root level has been reached before ...
          if (reachedRoot === true) {
            return getErrorObject('InvalidXml', 'Multiple possible root nodes found.', getLineNumberForPosition(xmlData, i));
          } else if(options.unpairedTags.indexOf(tagName) !== -1){
            //don't push into stack
          } else {
            tags.push({tagName, tagStartPos});
          }
          tagFound = true;
        }

        //skip tag text value
        //It may include comments and CDATA value
        for (i++; i < xmlData.length; i++) {
          if (xmlData[i] === '<') {
            if (xmlData[i + 1] === '!') {
              //comment or CADATA
              i++;
              i = readCommentAndCDATA(xmlData, i);
              continue;
            } else if (xmlData[i+1] === '?') {
              i = readPI(xmlData, ++i);
              if (i.err) return i;
            } else{
              break;
            }
          } else if (xmlData[i] === '&') {
            const afterAmp = validateAmpersand(xmlData, i);
            if (afterAmp == -1)
              return getErrorObject('InvalidChar', "char '&' is not expected.", getLineNumberForPosition(xmlData, i));
            i = afterAmp;
          }else{
            if (reachedRoot === true && !isWhiteSpace(xmlData[i])) {
              return getErrorObject('InvalidXml', "Extra text at the end", getLineNumberForPosition(xmlData, i));
            }
          }
        } //end of reading tag text value
        if (xmlData[i] === '<') {
          i--;
        }
      }
    } else {
      if ( isWhiteSpace(xmlData[i])) {
        continue;
      }
      return getErrorObject('InvalidChar', "char '"+xmlData[i]+"' is not expected.", getLineNumberForPosition(xmlData, i));
    }
  }

  if (!tagFound) {
    return getErrorObject('InvalidXml', 'Start tag expected.', 1);
  }else if (tags.length == 1) {
      return getErrorObject('InvalidTag', "Unclosed tag '"+tags[0].tagName+"'.", getLineNumberForPosition(xmlData, tags[0].tagStartPos));
  }else if (tags.length > 0) {
      return getErrorObject('InvalidXml', "Invalid '"+
          JSON.stringify(tags.map(t => t.tagName), null, 4).replace(/\r?\n/g, '')+
          "' found.", {line: 1, col: 1});
  }

  return true;
};

function isWhiteSpace(char){
  return char === ' ' || char === '\t' || char === '\n'  || char === '\r';
}
/**
 * Read Processing insstructions and skip
 * @param {*} xmlData
 * @param {*} i
 */
function readPI(xmlData, i) {
  const start = i;
  for (; i < xmlData.length; i++) {
    if (xmlData[i] == '?' || xmlData[i] == ' ') {
      //tagname
      const tagname = xmlData.substr(start, i - start);
      if (i > 5 && tagname === 'xml') {
        return getErrorObject('InvalidXml', 'XML declaration allowed only at the start of the document.', getLineNumberForPosition(xmlData, i));
      } else if (xmlData[i] == '?' && xmlData[i + 1] == '>') {
        //check if valid attribut string
        i++;
        break;
      } else {
        continue;
      }
    }
  }
  return i;
}

function readCommentAndCDATA(xmlData, i) {
  if (xmlData.length > i + 5 && xmlData[i + 1] === '-' && xmlData[i + 2] === '-') {
    //comment
    for (i += 3; i < xmlData.length; i++) {
      if (xmlData[i] === '-' && xmlData[i + 1] === '-' && xmlData[i + 2] === '>') {
        i += 2;
        break;
      }
    }
  } else if (
    xmlData.length > i + 8 &&
    xmlData[i + 1] === 'D' &&
    xmlData[i + 2] === 'O' &&
    xmlData[i + 3] === 'C' &&
    xmlData[i + 4] === 'T' &&
    xmlData[i + 5] === 'Y' &&
    xmlData[i + 6] === 'P' &&
    xmlData[i + 7] === 'E'
  ) {
    let angleBracketsCount = 1;
    for (i += 8; i < xmlData.length; i++) {
      if (xmlData[i] === '<') {
        angleBracketsCount++;
      } else if (xmlData[i] === '>') {
        angleBracketsCount--;
        if (angleBracketsCount === 0) {
          break;
        }
      }
    }
  } else if (
    xmlData.length > i + 9 &&
    xmlData[i + 1] === '[' &&
    xmlData[i + 2] === 'C' &&
    xmlData[i + 3] === 'D' &&
    xmlData[i + 4] === 'A' &&
    xmlData[i + 5] === 'T' &&
    xmlData[i + 6] === 'A' &&
    xmlData[i + 7] === '['
  ) {
    for (i += 8; i < xmlData.length; i++) {
      if (xmlData[i] === ']' && xmlData[i + 1] === ']' && xmlData[i + 2] === '>') {
        i += 2;
        break;
      }
    }
  }

  return i;
}

const doubleQuote = '"';
const singleQuote = "'";

/**
 * Keep reading xmlData until '<' is found outside the attribute value.
 * @param {string} xmlData
 * @param {number} i
 */
function readAttributeStr(xmlData, i) {
  let attrStr = '';
  let startChar = '';
  let tagClosed = false;
  for (; i < xmlData.length; i++) {
    if (xmlData[i] === doubleQuote || xmlData[i] === singleQuote) {
      if (startChar === '') {
        startChar = xmlData[i];
      } else if (startChar !== xmlData[i]) {
        //if vaue is enclosed with double quote then single quotes are allowed inside the value and vice versa
      } else {
        startChar = '';
      }
    } else if (xmlData[i] === '>') {
      if (startChar === '') {
        tagClosed = true;
        break;
      }
    }
    attrStr += xmlData[i];
  }
  if (startChar !== '') {
    return false;
  }

  return {
    value: attrStr,
    index: i,
    tagClosed: tagClosed
  };
}

/**
 * Select all the attributes whether valid or invalid.
 */
const validAttrStrRegxp = new RegExp('(\\s*)([^\\s=]+)(\\s*=)?(\\s*([\'"])(([\\s\\S])*?)\\5)?', 'g');

//attr, ="sd", a="amit's", a="sd"b="saf", ab  cd=""

function validateAttributeString(attrStr, options) {
  //console.log("start:"+attrStr+":end");

  //if(attrStr.trim().length === 0) return true; //empty string

  const matches = util.getAllMatches(attrStr, validAttrStrRegxp);
  const attrNames = {};

  for (let i = 0; i < matches.length; i++) {
    if (matches[i][1].length === 0) {
      //nospace before attribute name: a="sd"b="saf"
      return getErrorObject('InvalidAttr', "Attribute '"+matches[i][2]+"' has no space in starting.", getPositionFromMatch(matches[i]))
    } else if (matches[i][3] !== undefined && matches[i][4] === undefined) {
      return getErrorObject('InvalidAttr', "Attribute '"+matches[i][2]+"' is without value.", getPositionFromMatch(matches[i]));
    } else if (matches[i][3] === undefined && !options.allowBooleanAttributes) {
      //independent attribute: ab
      return getErrorObject('InvalidAttr', "boolean attribute '"+matches[i][2]+"' is not allowed.", getPositionFromMatch(matches[i]));
    }
    /* else if(matches[i][6] === undefined){//attribute without value: ab=
                    return { err: { code:"InvalidAttr",msg:"attribute " + matches[i][2] + " has no value assigned."}};
                } */
    const attrName = matches[i][2];
    if (!validateAttrName(attrName)) {
      return getErrorObject('InvalidAttr', "Attribute '"+attrName+"' is an invalid name.", getPositionFromMatch(matches[i]));
    }
    if (!attrNames.hasOwnProperty(attrName)) {
      //check for duplicate attribute.
      attrNames[attrName] = 1;
    } else {
      return getErrorObject('InvalidAttr', "Attribute '"+attrName+"' is repeated.", getPositionFromMatch(matches[i]));
    }
  }

  return true;
}

function validateNumberAmpersand(xmlData, i) {
  let re = /\d/;
  if (xmlData[i] === 'x') {
    i++;
    re = /[\da-fA-F]/;
  }
  for (; i < xmlData.length; i++) {
    if (xmlData[i] === ';')
      return i;
    if (!xmlData[i].match(re))
      break;
  }
  return -1;
}

function validateAmpersand(xmlData, i) {
  // https://www.w3.org/TR/xml/#dt-charref
  i++;
  if (xmlData[i] === ';')
    return -1;
  if (xmlData[i] === '#') {
    i++;
    return validateNumberAmpersand(xmlData, i);
  }
  let count = 0;
  for (; i < xmlData.length; i++, count++) {
    if (xmlData[i].match(/\w/) && count < 20)
      continue;
    if (xmlData[i] === ';')
      break;
    return -1;
  }
  return i;
}

function getErrorObject(code, message, lineNumber) {
  return {
    err: {
      code: code,
      msg: message,
      line: lineNumber.line || lineNumber,
      col: lineNumber.col,
    },
  };
}

function validateAttrName(attrName) {
  return util.isName(attrName);
}

// const startsWithXML = /^xml/i;

function validateTagName(tagname) {
  return util.isName(tagname) /* && !tagname.match(startsWithXML) */;
}

//this function returns the line number for the character at the given index
function getLineNumberForPosition(xmlData, index) {
  const lines = xmlData.substring(0, index).split(/\r?\n/);
  return {
    line: lines.length,

    // column number is last line's length + 1, because column numbering starts at 1:
    col: lines[lines.length - 1].length + 1
  };
}

//this function returns the position of the first character of match within attrStr
function getPositionFromMatch(match) {
  return match.startIndex + match[1].length;
}


/***/ }),
/* 8 */
/***/ ((__unused_webpack_module, exports) => {

"use strict";


const nameStartChar = ':A-Za-z_\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD';
const nameChar = nameStartChar + '\\-.\\d\\u00B7\\u0300-\\u036F\\u203F-\\u2040';
const nameRegexp = '[' + nameStartChar + '][' + nameChar + ']*'
const regexName = new RegExp('^' + nameRegexp + '$');

const getAllMatches = function(string, regex) {
  const matches = [];
  let match = regex.exec(string);
  while (match) {
    const allmatches = [];
    allmatches.startIndex = regex.lastIndex - match[0].length;
    const len = match.length;
    for (let index = 0; index < len; index++) {
      allmatches.push(match[index]);
    }
    matches.push(allmatches);
    match = regex.exec(string);
  }
  return matches;
};

const isName = function(string) {
  const match = regexName.exec(string);
  return !(match === null || typeof match === 'undefined');
};

exports.isExist = function(v) {
  return typeof v !== 'undefined';
};

exports.isEmptyObject = function(obj) {
  return Object.keys(obj).length === 0;
};

/**
 * Copy all the properties of a into b.
 * @param {*} target
 * @param {*} a
 */
exports.merge = function(target, a, arrayMode) {
  if (a) {
    const keys = Object.keys(a); // will return an array of own properties
    const len = keys.length; //don't make it inline
    for (let i = 0; i < len; i++) {
      if (arrayMode === 'strict') {
        target[keys[i]] = [ a[keys[i]] ];
      } else {
        target[keys[i]] = a[keys[i]];
      }
    }
  }
};
/* exports.merge =function (b,a){
  return Object.assign(b,a);
} */

exports.getValue = function(v) {
  if (exports.isExist(v)) {
    return v;
  } else {
    return '';
  }
};

// const fakeCall = function(a) {return a;};
// const fakeCallNoReturn = function() {};

exports.isName = isName;
exports.getAllMatches = getAllMatches;
exports.nameRegexp = nameRegexp;


/***/ }),
/* 9 */
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const { buildOptions} = __webpack_require__(10);
const OrderedObjParser = __webpack_require__(11);
const { prettify} = __webpack_require__(16);
const validator = __webpack_require__(7);

class XMLParser{
    
    constructor(options){
        this.externalEntities = {};
        this.options = buildOptions(options);
        
    }
    /**
     * Parse XML dats to JS object 
     * @param {string|Buffer} xmlData 
     * @param {boolean|Object} validationOption 
     */
    parse(xmlData,validationOption){
        if(typeof xmlData === "string"){
        }else if( xmlData.toString){
            xmlData = xmlData.toString();
        }else{
            throw new Error("XML data is accepted in String or Bytes[] form.")
        }
        if( validationOption){
            if(validationOption === true) validationOption = {}; //validate with default options
            
            const result = validator.validate(xmlData, validationOption);
            if (result !== true) {
              throw Error( `${result.err.msg}:${result.err.line}:${result.err.col}` )
            }
          }
        const orderedObjParser = new OrderedObjParser(this.options);
        orderedObjParser.addExternalEntities(this.externalEntities);
        const orderedResult = orderedObjParser.parseXml(xmlData);
        if(this.options.preserveOrder || orderedResult === undefined) return orderedResult;
        else return prettify(orderedResult, this.options);
    }

    /**
     * Add Entity which is not by default supported by this library
     * @param {string} key 
     * @param {string} value 
     */
    addEntity(key, value){
        if(value.indexOf("&") !== -1){
            throw new Error("Entity value can't have '&'")
        }else if(key.indexOf("&") !== -1 || key.indexOf(";") !== -1){
            throw new Error("An entity must be set without '&' and ';'. Eg. use '#xD' for '&#xD;'")
        }else if(value === "&"){
            throw new Error("An entity with value '&' is not permitted");
        }else{
            this.externalEntities[key] = value;
        }
    }
}

module.exports = XMLParser;

/***/ }),
/* 10 */
/***/ ((__unused_webpack_module, exports) => {


const defaultOptions = {
    preserveOrder: false,
    attributeNamePrefix: '@_',
    attributesGroupName: false,
    textNodeName: '#text',
    ignoreAttributes: true,
    removeNSPrefix: false, // remove NS from tag name or attribute name if true
    allowBooleanAttributes: false, //a tag can have attributes without any value
    //ignoreRootElement : false,
    parseTagValue: true,
    parseAttributeValue: false,
    trimValues: true, //Trim string values of tag and attributes
    cdataPropName: false,
    numberParseOptions: {
      hex: true,
      leadingZeros: true,
      eNotation: true
    },
    tagValueProcessor: function(tagName, val) {
      return val;
    },
    attributeValueProcessor: function(attrName, val) {
      return val;
    },
    stopNodes: [], //nested tags will not be parsed even for errors
    alwaysCreateTextNode: false,
    isArray: () => false,
    commentPropName: false,
    unpairedTags: [],
    processEntities: true,
    htmlEntities: false,
    ignoreDeclaration: false,
    ignorePiTags: false,
    transformTagName: false,
    transformAttributeName: false,
    updateTag: function(tagName, jPath, attrs){
      return tagName
    },
    // skipEmptyListItem: false
};
   
const buildOptions = function(options) {
    return Object.assign({}, defaultOptions, options);
};

exports.buildOptions = buildOptions;
exports.defaultOptions = defaultOptions;

/***/ }),
/* 11 */
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

"use strict";

///@ts-check

const util = __webpack_require__(8);
const xmlNode = __webpack_require__(12);
const readDocType = __webpack_require__(13);
const toNumber = __webpack_require__(14);
const getIgnoreAttributesFn = __webpack_require__(15)

// const regx =
//   '<((!\\[CDATA\\[([\\s\\S]*?)(]]>))|((NAME:)?(NAME))([^>]*)>|((\\/)(NAME)\\s*>))([^<]*)'
//   .replace(/NAME/g, util.nameRegexp);

//const tagsRegx = new RegExp("<(\\/?[\\w:\\-\._]+)([^>]*)>(\\s*"+cdataRegx+")*([^<]+)?","g");
//const tagsRegx = new RegExp("<(\\/?)((\\w*:)?([\\w:\\-\._]+))([^>]*)>([^<]*)("+cdataRegx+"([^<]*))*([^<]+)?","g");

class OrderedObjParser{
  constructor(options){
    this.options = options;
    this.currentNode = null;
    this.tagsNodeStack = [];
    this.docTypeEntities = {};
    this.lastEntities = {
      "apos" : { regex: /&(apos|#39|#x27);/g, val : "'"},
      "gt" : { regex: /&(gt|#62|#x3E);/g, val : ">"},
      "lt" : { regex: /&(lt|#60|#x3C);/g, val : "<"},
      "quot" : { regex: /&(quot|#34|#x22);/g, val : "\""},
    };
    this.ampEntity = { regex: /&(amp|#38|#x26);/g, val : "&"};
    this.htmlEntities = {
      "space": { regex: /&(nbsp|#160);/g, val: " " },
      // "lt" : { regex: /&(lt|#60);/g, val: "<" },
      // "gt" : { regex: /&(gt|#62);/g, val: ">" },
      // "amp" : { regex: /&(amp|#38);/g, val: "&" },
      // "quot" : { regex: /&(quot|#34);/g, val: "\"" },
      // "apos" : { regex: /&(apos|#39);/g, val: "'" },
      "cent" : { regex: /&(cent|#162);/g, val: "¢" },
      "pound" : { regex: /&(pound|#163);/g, val: "£" },
      "yen" : { regex: /&(yen|#165);/g, val: "¥" },
      "euro" : { regex: /&(euro|#8364);/g, val: "€" },
      "copyright" : { regex: /&(copy|#169);/g, val: "©" },
      "reg" : { regex: /&(reg|#174);/g, val: "®" },
      "inr" : { regex: /&(inr|#8377);/g, val: "₹" },
      "num_dec": { regex: /&#([0-9]{1,7});/g, val : (_, str) => String.fromCharCode(Number.parseInt(str, 10)) },
      "num_hex": { regex: /&#x([0-9a-fA-F]{1,6});/g, val : (_, str) => String.fromCharCode(Number.parseInt(str, 16)) },
    };
    this.addExternalEntities = addExternalEntities;
    this.parseXml = parseXml;
    this.parseTextData = parseTextData;
    this.resolveNameSpace = resolveNameSpace;
    this.buildAttributesMap = buildAttributesMap;
    this.isItStopNode = isItStopNode;
    this.replaceEntitiesValue = replaceEntitiesValue;
    this.readStopNodeData = readStopNodeData;
    this.saveTextToParentTag = saveTextToParentTag;
    this.addChild = addChild;
    this.ignoreAttributesFn = getIgnoreAttributesFn(this.options.ignoreAttributes)
  }

}

function addExternalEntities(externalEntities){
  const entKeys = Object.keys(externalEntities);
  for (let i = 0; i < entKeys.length; i++) {
    const ent = entKeys[i];
    this.lastEntities[ent] = {
       regex: new RegExp("&"+ent+";","g"),
       val : externalEntities[ent]
    }
  }
}

/**
 * @param {string} val
 * @param {string} tagName
 * @param {string} jPath
 * @param {boolean} dontTrim
 * @param {boolean} hasAttributes
 * @param {boolean} isLeafNode
 * @param {boolean} escapeEntities
 */
function parseTextData(val, tagName, jPath, dontTrim, hasAttributes, isLeafNode, escapeEntities) {
  if (val !== undefined) {
    if (this.options.trimValues && !dontTrim) {
      val = val.trim();
    }
    if(val.length > 0){
      if(!escapeEntities) val = this.replaceEntitiesValue(val);
      
      const newval = this.options.tagValueProcessor(tagName, val, jPath, hasAttributes, isLeafNode);
      if(newval === null || newval === undefined){
        //don't parse
        return val;
      }else if(typeof newval !== typeof val || newval !== val){
        //overwrite
        return newval;
      }else if(this.options.trimValues){
        return parseValue(val, this.options.parseTagValue, this.options.numberParseOptions);
      }else{
        const trimmedVal = val.trim();
        if(trimmedVal === val){
          return parseValue(val, this.options.parseTagValue, this.options.numberParseOptions);
        }else{
          return val;
        }
      }
    }
  }
}

function resolveNameSpace(tagname) {
  if (this.options.removeNSPrefix) {
    const tags = tagname.split(':');
    const prefix = tagname.charAt(0) === '/' ? '/' : '';
    if (tags[0] === 'xmlns') {
      return '';
    }
    if (tags.length === 2) {
      tagname = prefix + tags[1];
    }
  }
  return tagname;
}

//TODO: change regex to capture NS
//const attrsRegx = new RegExp("([\\w\\-\\.\\:]+)\\s*=\\s*(['\"])((.|\n)*?)\\2","gm");
const attrsRegx = new RegExp('([^\\s=]+)\\s*(=\\s*([\'"])([\\s\\S]*?)\\3)?', 'gm');

function buildAttributesMap(attrStr, jPath, tagName) {
  if (this.options.ignoreAttributes !== true && typeof attrStr === 'string') {
    // attrStr = attrStr.replace(/\r?\n/g, ' ');
    //attrStr = attrStr || attrStr.trim();

    const matches = util.getAllMatches(attrStr, attrsRegx);
    const len = matches.length; //don't make it inline
    const attrs = {};
    for (let i = 0; i < len; i++) {
      const attrName = this.resolveNameSpace(matches[i][1]);
      if (this.ignoreAttributesFn(attrName, jPath)) {
        continue
      }
      let oldVal = matches[i][4];
      let aName = this.options.attributeNamePrefix + attrName;
      if (attrName.length) {
        if (this.options.transformAttributeName) {
          aName = this.options.transformAttributeName(aName);
        }
        if(aName === "__proto__") aName  = "#__proto__";
        if (oldVal !== undefined) {
          if (this.options.trimValues) {
            oldVal = oldVal.trim();
          }
          oldVal = this.replaceEntitiesValue(oldVal);
          const newVal = this.options.attributeValueProcessor(attrName, oldVal, jPath);
          if(newVal === null || newVal === undefined){
            //don't parse
            attrs[aName] = oldVal;
          }else if(typeof newVal !== typeof oldVal || newVal !== oldVal){
            //overwrite
            attrs[aName] = newVal;
          }else{
            //parse
            attrs[aName] = parseValue(
              oldVal,
              this.options.parseAttributeValue,
              this.options.numberParseOptions
            );
          }
        } else if (this.options.allowBooleanAttributes) {
          attrs[aName] = true;
        }
      }
    }
    if (!Object.keys(attrs).length) {
      return;
    }
    if (this.options.attributesGroupName) {
      const attrCollection = {};
      attrCollection[this.options.attributesGroupName] = attrs;
      return attrCollection;
    }
    return attrs
  }
}

const parseXml = function(xmlData) {
  xmlData = xmlData.replace(/\r\n?/g, "\n"); //TODO: remove this line
  const xmlObj = new xmlNode('!xml');
  let currentNode = xmlObj;
  let textData = "";
  let jPath = "";
  for(let i=0; i< xmlData.length; i++){//for each char in XML data
    const ch = xmlData[i];
    if(ch === '<'){
      // const nextIndex = i+1;
      // const _2ndChar = xmlData[nextIndex];
      if( xmlData[i+1] === '/') {//Closing Tag
        const closeIndex = findClosingIndex(xmlData, ">", i, "Closing Tag is not closed.")
        let tagName = xmlData.substring(i+2,closeIndex).trim();

        if(this.options.removeNSPrefix){
          const colonIndex = tagName.indexOf(":");
          if(colonIndex !== -1){
            tagName = tagName.substr(colonIndex+1);
          }
        }

        if(this.options.transformTagName) {
          tagName = this.options.transformTagName(tagName);
        }

        if(currentNode){
          textData = this.saveTextToParentTag(textData, currentNode, jPath);
        }

        //check if last tag of nested tag was unpaired tag
        const lastTagName = jPath.substring(jPath.lastIndexOf(".")+1);
        if(tagName && this.options.unpairedTags.indexOf(tagName) !== -1 ){
          throw new Error(`Unpaired tag can not be used as closing tag: </${tagName}>`);
        }
        let propIndex = 0
        if(lastTagName && this.options.unpairedTags.indexOf(lastTagName) !== -1 ){
          propIndex = jPath.lastIndexOf('.', jPath.lastIndexOf('.')-1)
          this.tagsNodeStack.pop();
        }else{
          propIndex = jPath.lastIndexOf(".");
        }
        jPath = jPath.substring(0, propIndex);

        currentNode = this.tagsNodeStack.pop();//avoid recursion, set the parent tag scope
        textData = "";
        i = closeIndex;
      } else if( xmlData[i+1] === '?') {

        let tagData = readTagExp(xmlData,i, false, "?>");
        if(!tagData) throw new Error("Pi Tag is not closed.");

        textData = this.saveTextToParentTag(textData, currentNode, jPath);
        if( (this.options.ignoreDeclaration && tagData.tagName === "?xml") || this.options.ignorePiTags){

        }else{
  
          const childNode = new xmlNode(tagData.tagName);
          childNode.add(this.options.textNodeName, "");
          
          if(tagData.tagName !== tagData.tagExp && tagData.attrExpPresent){
            childNode[":@"] = this.buildAttributesMap(tagData.tagExp, jPath, tagData.tagName);
          }
          this.addChild(currentNode, childNode, jPath)

        }


        i = tagData.closeIndex + 1;
      } else if(xmlData.substr(i + 1, 3) === '!--') {
        const endIndex = findClosingIndex(xmlData, "-->", i+4, "Comment is not closed.")
        if(this.options.commentPropName){
          const comment = xmlData.substring(i + 4, endIndex - 2);

          textData = this.saveTextToParentTag(textData, currentNode, jPath);

          currentNode.add(this.options.commentPropName, [ { [this.options.textNodeName] : comment } ]);
        }
        i = endIndex;
      } else if( xmlData.substr(i + 1, 2) === '!D') {
        const result = readDocType(xmlData, i);
        this.docTypeEntities = result.entities;
        i = result.i;
      }else if(xmlData.substr(i + 1, 2) === '![') {
        const closeIndex = findClosingIndex(xmlData, "]]>", i, "CDATA is not closed.") - 2;
        const tagExp = xmlData.substring(i + 9,closeIndex);

        textData = this.saveTextToParentTag(textData, currentNode, jPath);

        let val = this.parseTextData(tagExp, currentNode.tagname, jPath, true, false, true, true);
        if(val == undefined) val = "";

        //cdata should be set even if it is 0 length string
        if(this.options.cdataPropName){
          currentNode.add(this.options.cdataPropName, [ { [this.options.textNodeName] : tagExp } ]);
        }else{
          currentNode.add(this.options.textNodeName, val);
        }
        
        i = closeIndex + 2;
      }else {//Opening tag
        let result = readTagExp(xmlData,i, this.options.removeNSPrefix);
        let tagName= result.tagName;
        const rawTagName = result.rawTagName;
        let tagExp = result.tagExp;
        let attrExpPresent = result.attrExpPresent;
        let closeIndex = result.closeIndex;

        if (this.options.transformTagName) {
          tagName = this.options.transformTagName(tagName);
        }
        
        //save text as child node
        if (currentNode && textData) {
          if(currentNode.tagname !== '!xml'){
            //when nested tag is found
            textData = this.saveTextToParentTag(textData, currentNode, jPath, false);
          }
        }

        //check if last tag was unpaired tag
        const lastTag = currentNode;
        if(lastTag && this.options.unpairedTags.indexOf(lastTag.tagname) !== -1 ){
          currentNode = this.tagsNodeStack.pop();
          jPath = jPath.substring(0, jPath.lastIndexOf("."));
        }
        if(tagName !== xmlObj.tagname){
          jPath += jPath ? "." + tagName : tagName;
        }
        if (this.isItStopNode(this.options.stopNodes, jPath, tagName)) {
          let tagContent = "";
          //self-closing tag
          if(tagExp.length > 0 && tagExp.lastIndexOf("/") === tagExp.length - 1){
            if(tagName[tagName.length - 1] === "/"){ //remove trailing '/'
              tagName = tagName.substr(0, tagName.length - 1);
              jPath = jPath.substr(0, jPath.length - 1);
              tagExp = tagName;
            }else{
              tagExp = tagExp.substr(0, tagExp.length - 1);
            }
            i = result.closeIndex;
          }
          //unpaired tag
          else if(this.options.unpairedTags.indexOf(tagName) !== -1){
            
            i = result.closeIndex;
          }
          //normal tag
          else{
            //read until closing tag is found
            const result = this.readStopNodeData(xmlData, rawTagName, closeIndex + 1);
            if(!result) throw new Error(`Unexpected end of ${rawTagName}`);
            i = result.i;
            tagContent = result.tagContent;
          }

          const childNode = new xmlNode(tagName);
          if(tagName !== tagExp && attrExpPresent){
            childNode[":@"] = this.buildAttributesMap(tagExp, jPath, tagName);
          }
          if(tagContent) {
            tagContent = this.parseTextData(tagContent, tagName, jPath, true, attrExpPresent, true, true);
          }
          
          jPath = jPath.substr(0, jPath.lastIndexOf("."));
          childNode.add(this.options.textNodeName, tagContent);
          
          this.addChild(currentNode, childNode, jPath)
        }else{
  //selfClosing tag
          if(tagExp.length > 0 && tagExp.lastIndexOf("/") === tagExp.length - 1){
            if(tagName[tagName.length - 1] === "/"){ //remove trailing '/'
              tagName = tagName.substr(0, tagName.length - 1);
              jPath = jPath.substr(0, jPath.length - 1);
              tagExp = tagName;
            }else{
              tagExp = tagExp.substr(0, tagExp.length - 1);
            }
            
            if(this.options.transformTagName) {
              tagName = this.options.transformTagName(tagName);
            }

            const childNode = new xmlNode(tagName);
            if(tagName !== tagExp && attrExpPresent){
              childNode[":@"] = this.buildAttributesMap(tagExp, jPath, tagName);
            }
            this.addChild(currentNode, childNode, jPath)
            jPath = jPath.substr(0, jPath.lastIndexOf("."));
          }
    //opening tag
          else{
            const childNode = new xmlNode( tagName);
            this.tagsNodeStack.push(currentNode);
            
            if(tagName !== tagExp && attrExpPresent){
              childNode[":@"] = this.buildAttributesMap(tagExp, jPath, tagName);
            }
            this.addChild(currentNode, childNode, jPath)
            currentNode = childNode;
          }
          textData = "";
          i = closeIndex;
        }
      }
    }else{
      textData += xmlData[i];
    }
  }
  return xmlObj.child;
}

function addChild(currentNode, childNode, jPath){
  const result = this.options.updateTag(childNode.tagname, jPath, childNode[":@"])
  if(result === false){
  }else if(typeof result === "string"){
    childNode.tagname = result
    currentNode.addChild(childNode);
  }else{
    currentNode.addChild(childNode);
  }
}

const replaceEntitiesValue = function(val){

  if(this.options.processEntities){
    for(let entityName in this.docTypeEntities){
      const entity = this.docTypeEntities[entityName];
      val = val.replace( entity.regx, entity.val);
    }
    for(let entityName in this.lastEntities){
      const entity = this.lastEntities[entityName];
      val = val.replace( entity.regex, entity.val);
    }
    if(this.options.htmlEntities){
      for(let entityName in this.htmlEntities){
        const entity = this.htmlEntities[entityName];
        val = val.replace( entity.regex, entity.val);
      }
    }
    val = val.replace( this.ampEntity.regex, this.ampEntity.val);
  }
  return val;
}
function saveTextToParentTag(textData, currentNode, jPath, isLeafNode) {
  if (textData) { //store previously collected data as textNode
    if(isLeafNode === undefined) isLeafNode = currentNode.child.length === 0
    
    textData = this.parseTextData(textData,
      currentNode.tagname,
      jPath,
      false,
      currentNode[":@"] ? Object.keys(currentNode[":@"]).length !== 0 : false,
      isLeafNode);

    if (textData !== undefined && textData !== "")
      currentNode.add(this.options.textNodeName, textData);
    textData = "";
  }
  return textData;
}

//TODO: use jPath to simplify the logic
/**
 * 
 * @param {string[]} stopNodes 
 * @param {string} jPath
 * @param {string} currentTagName 
 */
function isItStopNode(stopNodes, jPath, currentTagName){
  const allNodesExp = "*." + currentTagName;
  for (const stopNodePath in stopNodes) {
    const stopNodeExp = stopNodes[stopNodePath];
    if( allNodesExp === stopNodeExp || jPath === stopNodeExp  ) return true;
  }
  return false;
}

/**
 * Returns the tag Expression and where it is ending handling single-double quotes situation
 * @param {string} xmlData 
 * @param {number} i starting index
 * @returns 
 */
function tagExpWithClosingIndex(xmlData, i, closingChar = ">"){
  let attrBoundary;
  let tagExp = "";
  for (let index = i; index < xmlData.length; index++) {
    let ch = xmlData[index];
    if (attrBoundary) {
        if (ch === attrBoundary) attrBoundary = "";//reset
    } else if (ch === '"' || ch === "'") {
        attrBoundary = ch;
    } else if (ch === closingChar[0]) {
      if(closingChar[1]){
        if(xmlData[index + 1] === closingChar[1]){
          return {
            data: tagExp,
            index: index
          }
        }
      }else{
        return {
          data: tagExp,
          index: index
        }
      }
    } else if (ch === '\t') {
      ch = " "
    }
    tagExp += ch;
  }
}

function findClosingIndex(xmlData, str, i, errMsg){
  const closingIndex = xmlData.indexOf(str, i);
  if(closingIndex === -1){
    throw new Error(errMsg)
  }else{
    return closingIndex + str.length - 1;
  }
}

function readTagExp(xmlData,i, removeNSPrefix, closingChar = ">"){
  const result = tagExpWithClosingIndex(xmlData, i+1, closingChar);
  if(!result) return;
  let tagExp = result.data;
  const closeIndex = result.index;
  const separatorIndex = tagExp.search(/\s/);
  let tagName = tagExp;
  let attrExpPresent = true;
  if(separatorIndex !== -1){//separate tag name and attributes expression
    tagName = tagExp.substring(0, separatorIndex);
    tagExp = tagExp.substring(separatorIndex + 1).trimStart();
  }

  const rawTagName = tagName;
  if(removeNSPrefix){
    const colonIndex = tagName.indexOf(":");
    if(colonIndex !== -1){
      tagName = tagName.substr(colonIndex+1);
      attrExpPresent = tagName !== result.data.substr(colonIndex + 1);
    }
  }

  return {
    tagName: tagName,
    tagExp: tagExp,
    closeIndex: closeIndex,
    attrExpPresent: attrExpPresent,
    rawTagName: rawTagName,
  }
}
/**
 * find paired tag for a stop node
 * @param {string} xmlData 
 * @param {string} tagName 
 * @param {number} i 
 */
function readStopNodeData(xmlData, tagName, i){
  const startIndex = i;
  // Starting at 1 since we already have an open tag
  let openTagCount = 1;

  for (; i < xmlData.length; i++) {
    if( xmlData[i] === "<"){ 
      if (xmlData[i+1] === "/") {//close tag
          const closeIndex = findClosingIndex(xmlData, ">", i, `${tagName} is not closed`);
          let closeTagName = xmlData.substring(i+2,closeIndex).trim();
          if(closeTagName === tagName){
            openTagCount--;
            if (openTagCount === 0) {
              return {
                tagContent: xmlData.substring(startIndex, i),
                i : closeIndex
              }
            }
          }
          i=closeIndex;
        } else if(xmlData[i+1] === '?') { 
          const closeIndex = findClosingIndex(xmlData, "?>", i+1, "StopNode is not closed.")
          i=closeIndex;
        } else if(xmlData.substr(i + 1, 3) === '!--') { 
          const closeIndex = findClosingIndex(xmlData, "-->", i+3, "StopNode is not closed.")
          i=closeIndex;
        } else if(xmlData.substr(i + 1, 2) === '![') { 
          const closeIndex = findClosingIndex(xmlData, "]]>", i, "StopNode is not closed.") - 2;
          i=closeIndex;
        } else {
          const tagData = readTagExp(xmlData, i, '>')

          if (tagData) {
            const openTagName = tagData && tagData.tagName;
            if (openTagName === tagName && tagData.tagExp[tagData.tagExp.length-1] !== "/") {
              openTagCount++;
            }
            i=tagData.closeIndex;
          }
        }
      }
  }//end for loop
}

function parseValue(val, shouldParse, options) {
  if (shouldParse && typeof val === 'string') {
    //console.log(options)
    const newval = val.trim();
    if(newval === 'true' ) return true;
    else if(newval === 'false' ) return false;
    else return toNumber(val, options);
  } else {
    if (util.isExist(val)) {
      return val;
    } else {
      return '';
    }
  }
}


module.exports = OrderedObjParser;


/***/ }),
/* 12 */
/***/ ((module) => {

"use strict";


class XmlNode{
  constructor(tagname) {
    this.tagname = tagname;
    this.child = []; //nested tags, text, cdata, comments in order
    this[":@"] = {}; //attributes map
  }
  add(key,val){
    // this.child.push( {name : key, val: val, isCdata: isCdata });
    if(key === "__proto__") key = "#__proto__";
    this.child.push( {[key]: val });
  }
  addChild(node) {
    if(node.tagname === "__proto__") node.tagname = "#__proto__";
    if(node[":@"] && Object.keys(node[":@"]).length > 0){
      this.child.push( { [node.tagname]: node.child, [":@"]: node[":@"] });
    }else{
      this.child.push( { [node.tagname]: node.child });
    }
  };
};


module.exports = XmlNode;

/***/ }),
/* 13 */
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

const util = __webpack_require__(8);

//TODO: handle comments
function readDocType(xmlData, i){
    
    const entities = {};
    if( xmlData[i + 3] === 'O' &&
         xmlData[i + 4] === 'C' &&
         xmlData[i + 5] === 'T' &&
         xmlData[i + 6] === 'Y' &&
         xmlData[i + 7] === 'P' &&
         xmlData[i + 8] === 'E')
    {    
        i = i+9;
        let angleBracketsCount = 1;
        let hasBody = false, comment = false;
        let exp = "";
        for(;i<xmlData.length;i++){
            if (xmlData[i] === '<' && !comment) { //Determine the tag type
                if( hasBody && isEntity(xmlData, i)){
                    i += 7; 
                    let entityName, val;
                    [entityName, val,i] = readEntityExp(xmlData,i+1);
                    if(val.indexOf("&") === -1) //Parameter entities are not supported
                        entities[ validateEntityName(entityName) ] = {
                            regx : RegExp( `&${entityName};`,"g"),
                            val: val
                        };
                }
                else if( hasBody && isElement(xmlData, i))  i += 8;//Not supported
                else if( hasBody && isAttlist(xmlData, i))  i += 8;//Not supported
                else if( hasBody && isNotation(xmlData, i)) i += 9;//Not supported
                else if( isComment)                         comment = true;
                else                                        throw new Error("Invalid DOCTYPE");

                angleBracketsCount++;
                exp = "";
            } else if (xmlData[i] === '>') { //Read tag content
                if(comment){
                    if( xmlData[i - 1] === "-" && xmlData[i - 2] === "-"){
                        comment = false;
                        angleBracketsCount--;
                    }
                }else{
                    angleBracketsCount--;
                }
                if (angleBracketsCount === 0) {
                  break;
                }
            }else if( xmlData[i] === '['){
                hasBody = true;
            }else{
                exp += xmlData[i];
            }
        }
        if(angleBracketsCount !== 0){
            throw new Error(`Unclosed DOCTYPE`);
        }
    }else{
        throw new Error(`Invalid Tag instead of DOCTYPE`);
    }
    return {entities, i};
}

function readEntityExp(xmlData,i){
    //External entities are not supported
    //    <!ENTITY ext SYSTEM "http://normal-website.com" >

    //Parameter entities are not supported
    //    <!ENTITY entityname "&anotherElement;">

    //Internal entities are supported
    //    <!ENTITY entityname "replacement text">
    
    //read EntityName
    let entityName = "";
    for (; i < xmlData.length && (xmlData[i] !== "'" && xmlData[i] !== '"' ); i++) {
        // if(xmlData[i] === " ") continue;
        // else 
        entityName += xmlData[i];
    }
    entityName = entityName.trim();
    if(entityName.indexOf(" ") !== -1) throw new Error("External entites are not supported");

    //read Entity Value
    const startChar = xmlData[i++];
    let val = ""
    for (; i < xmlData.length && xmlData[i] !== startChar ; i++) {
        val += xmlData[i];
    }
    return [entityName, val, i];
}

function isComment(xmlData, i){
    if(xmlData[i+1] === '!' &&
    xmlData[i+2] === '-' &&
    xmlData[i+3] === '-') return true
    return false
}
function isEntity(xmlData, i){
    if(xmlData[i+1] === '!' &&
    xmlData[i+2] === 'E' &&
    xmlData[i+3] === 'N' &&
    xmlData[i+4] === 'T' &&
    xmlData[i+5] === 'I' &&
    xmlData[i+6] === 'T' &&
    xmlData[i+7] === 'Y') return true
    return false
}
function isElement(xmlData, i){
    if(xmlData[i+1] === '!' &&
    xmlData[i+2] === 'E' &&
    xmlData[i+3] === 'L' &&
    xmlData[i+4] === 'E' &&
    xmlData[i+5] === 'M' &&
    xmlData[i+6] === 'E' &&
    xmlData[i+7] === 'N' &&
    xmlData[i+8] === 'T') return true
    return false
}

function isAttlist(xmlData, i){
    if(xmlData[i+1] === '!' &&
    xmlData[i+2] === 'A' &&
    xmlData[i+3] === 'T' &&
    xmlData[i+4] === 'T' &&
    xmlData[i+5] === 'L' &&
    xmlData[i+6] === 'I' &&
    xmlData[i+7] === 'S' &&
    xmlData[i+8] === 'T') return true
    return false
}
function isNotation(xmlData, i){
    if(xmlData[i+1] === '!' &&
    xmlData[i+2] === 'N' &&
    xmlData[i+3] === 'O' &&
    xmlData[i+4] === 'T' &&
    xmlData[i+5] === 'A' &&
    xmlData[i+6] === 'T' &&
    xmlData[i+7] === 'I' &&
    xmlData[i+8] === 'O' &&
    xmlData[i+9] === 'N') return true
    return false
}

function validateEntityName(name){
    if (util.isName(name))
	return name;
    else
        throw new Error(`Invalid entity name ${name}`);
}

module.exports = readDocType;


/***/ }),
/* 14 */
/***/ ((module) => {

const hexRegex = /^[-+]?0x[a-fA-F0-9]+$/;
const numRegex = /^([\-\+])?(0*)([0-9]*(\.[0-9]*)?)$/;
// const octRegex = /^0x[a-z0-9]+/;
// const binRegex = /0x[a-z0-9]+/;

 
const consider = {
    hex :  true,
    // oct: false,
    leadingZeros: true,
    decimalPoint: "\.",
    eNotation: true,
    //skipLike: /regex/
};

function toNumber(str, options = {}){
    options = Object.assign({}, consider, options );
    if(!str || typeof str !== "string" ) return str;
    
    let trimmedStr  = str.trim();
    
    if(options.skipLike !== undefined && options.skipLike.test(trimmedStr)) return str;
    else if(str==="0") return 0;
    else if (options.hex && hexRegex.test(trimmedStr)) {
        return parse_int(trimmedStr, 16);
    // }else if (options.oct && octRegex.test(str)) {
    //     return Number.parseInt(val, 8);
    }else if (trimmedStr.search(/[eE]/)!== -1) { //eNotation
        const notation = trimmedStr.match(/^([-\+])?(0*)([0-9]*(\.[0-9]*)?[eE][-\+]?[0-9]+)$/); 
        // +00.123 => [ , '+', '00', '.123', ..
        if(notation){
            // console.log(notation)
            if(options.leadingZeros){ //accept with leading zeros
                trimmedStr = (notation[1] || "") + notation[3];
            }else{
                if(notation[2] === "0" && notation[3][0]=== "."){ //valid number
                }else{
                    return str;
                }
            }
            return options.eNotation ? Number(trimmedStr) : str;
        }else{
            return str;
        }
    // }else if (options.parseBin && binRegex.test(str)) {
    //     return Number.parseInt(val, 2);
    }else{
        //separate negative sign, leading zeros, and rest number
        const match = numRegex.exec(trimmedStr);
        // +00.123 => [ , '+', '00', '.123', ..
        if(match){
            const sign = match[1];
            const leadingZeros = match[2];
            let numTrimmedByZeros = trimZeros(match[3]); //complete num without leading zeros
            //trim ending zeros for floating number
            
            if(!options.leadingZeros && leadingZeros.length > 0 && sign && trimmedStr[2] !== ".") return str; //-0123
            else if(!options.leadingZeros && leadingZeros.length > 0 && !sign && trimmedStr[1] !== ".") return str; //0123
            else if(options.leadingZeros && leadingZeros===str) return 0; //00
            
            else{//no leading zeros or leading zeros are allowed
                const num = Number(trimmedStr);
                const numStr = "" + num;

                if(numStr.search(/[eE]/) !== -1){ //given number is long and parsed to eNotation
                    if(options.eNotation) return num;
                    else return str;
                }else if(trimmedStr.indexOf(".") !== -1){ //floating number
                    if(numStr === "0" && (numTrimmedByZeros === "") ) return num; //0.0
                    else if(numStr === numTrimmedByZeros) return num; //0.456. 0.79000
                    else if( sign && numStr === "-"+numTrimmedByZeros) return num;
                    else return str;
                }
                
                if(leadingZeros){
                    return (numTrimmedByZeros === numStr) || (sign+numTrimmedByZeros === numStr) ? num : str
                }else  {
                    return (trimmedStr === numStr) || (trimmedStr === sign+numStr) ? num : str
                }
            }
        }else{ //non-numeric string
            return str;
        }
    }
}

/**
 * 
 * @param {string} numStr without leading zeros
 * @returns 
 */
function trimZeros(numStr){
    if(numStr && numStr.indexOf(".") !== -1){//float
        numStr = numStr.replace(/0+$/, ""); //remove ending zeros
        if(numStr === ".")  numStr = "0";
        else if(numStr[0] === ".")  numStr = "0"+numStr;
        else if(numStr[numStr.length-1] === ".")  numStr = numStr.substr(0,numStr.length-1);
        return numStr;
    }
    return numStr;
}

function parse_int(numStr, base){
    //polyfill
    if(parseInt) return parseInt(numStr, base);
    else if(Number.parseInt) return Number.parseInt(numStr, base);
    else if(window && window.parseInt) return window.parseInt(numStr, base);
    else throw new Error("parseInt, Number.parseInt, window.parseInt are not supported")
}

module.exports = toNumber;

/***/ }),
/* 15 */
/***/ ((module) => {

function getIgnoreAttributesFn(ignoreAttributes) {
    if (typeof ignoreAttributes === 'function') {
        return ignoreAttributes
    }
    if (Array.isArray(ignoreAttributes)) {
        return (attrName) => {
            for (const pattern of ignoreAttributes) {
                if (typeof pattern === 'string' && attrName === pattern) {
                    return true
                }
                if (pattern instanceof RegExp && pattern.test(attrName)) {
                    return true
                }
            }
        }
    }
    return () => false
}

module.exports = getIgnoreAttributesFn

/***/ }),
/* 16 */
/***/ ((__unused_webpack_module, exports) => {

"use strict";


/**
 * 
 * @param {array} node 
 * @param {any} options 
 * @returns 
 */
function prettify(node, options){
  return compress( node, options);
}

/**
 * 
 * @param {array} arr 
 * @param {object} options 
 * @param {string} jPath 
 * @returns object
 */
function compress(arr, options, jPath){
  let text;
  const compressedObj = {};
  for (let i = 0; i < arr.length; i++) {
    const tagObj = arr[i];
    const property = propName(tagObj);
    let newJpath = "";
    if(jPath === undefined) newJpath = property;
    else newJpath = jPath + "." + property;

    if(property === options.textNodeName){
      if(text === undefined) text = tagObj[property];
      else text += "" + tagObj[property];
    }else if(property === undefined){
      continue;
    }else if(tagObj[property]){
      
      let val = compress(tagObj[property], options, newJpath);
      const isLeaf = isLeafTag(val, options);

      if(tagObj[":@"]){
        assignAttributes( val, tagObj[":@"], newJpath, options);
      }else if(Object.keys(val).length === 1 && val[options.textNodeName] !== undefined && !options.alwaysCreateTextNode){
        val = val[options.textNodeName];
      }else if(Object.keys(val).length === 0){
        if(options.alwaysCreateTextNode) val[options.textNodeName] = "";
        else val = "";
      }

      if(compressedObj[property] !== undefined && compressedObj.hasOwnProperty(property)) {
        if(!Array.isArray(compressedObj[property])) {
            compressedObj[property] = [ compressedObj[property] ];
        }
        compressedObj[property].push(val);
      }else{
        //TODO: if a node is not an array, then check if it should be an array
        //also determine if it is a leaf node
        if (options.isArray(property, newJpath, isLeaf )) {
          compressedObj[property] = [val];
        }else{
          compressedObj[property] = val;
        }
      }
    }
    
  }
  // if(text && text.length > 0) compressedObj[options.textNodeName] = text;
  if(typeof text === "string"){
    if(text.length > 0) compressedObj[options.textNodeName] = text;
  }else if(text !== undefined) compressedObj[options.textNodeName] = text;
  return compressedObj;
}

function propName(obj){
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if(key !== ":@") return key;
  }
}

function assignAttributes(obj, attrMap, jpath, options){
  if (attrMap) {
    const keys = Object.keys(attrMap);
    const len = keys.length; //don't make it inline
    for (let i = 0; i < len; i++) {
      const atrrName = keys[i];
      if (options.isArray(atrrName, jpath + "." + atrrName, true, true)) {
        obj[atrrName] = [ attrMap[atrrName] ];
      } else {
        obj[atrrName] = attrMap[atrrName];
      }
    }
  }
}

function isLeafTag(obj, options){
  const { textNodeName } = options;
  const propCount = Object.keys(obj).length;
  
  if (propCount === 0) {
    return true;
  }

  if (
    propCount === 1 &&
    (obj[textNodeName] || typeof obj[textNodeName] === "boolean" || obj[textNodeName] === 0)
  ) {
    return true;
  }

  return false;
}
exports.prettify = prettify;


/***/ }),
/* 17 */
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

"use strict";

//parse Empty Node as self closing node
const buildFromOrderedJs = __webpack_require__(18);
const getIgnoreAttributesFn = __webpack_require__(15)

const defaultOptions = {
  attributeNamePrefix: '@_',
  attributesGroupName: false,
  textNodeName: '#text',
  ignoreAttributes: true,
  cdataPropName: false,
  format: false,
  indentBy: '  ',
  suppressEmptyNode: false,
  suppressUnpairedNode: true,
  suppressBooleanAttributes: true,
  tagValueProcessor: function(key, a) {
    return a;
  },
  attributeValueProcessor: function(attrName, a) {
    return a;
  },
  preserveOrder: false,
  commentPropName: false,
  unpairedTags: [],
  entities: [
    { regex: new RegExp("&", "g"), val: "&amp;" },//it must be on top
    { regex: new RegExp(">", "g"), val: "&gt;" },
    { regex: new RegExp("<", "g"), val: "&lt;" },
    { regex: new RegExp("\'", "g"), val: "&apos;" },
    { regex: new RegExp("\"", "g"), val: "&quot;" }
  ],
  processEntities: true,
  stopNodes: [],
  // transformTagName: false,
  // transformAttributeName: false,
  oneListGroup: false
};

function Builder(options) {
  this.options = Object.assign({}, defaultOptions, options);
  if (this.options.ignoreAttributes === true || this.options.attributesGroupName) {
    this.isAttribute = function(/*a*/) {
      return false;
    };
  } else {
    this.ignoreAttributesFn = getIgnoreAttributesFn(this.options.ignoreAttributes)
    this.attrPrefixLen = this.options.attributeNamePrefix.length;
    this.isAttribute = isAttribute;
  }

  this.processTextOrObjNode = processTextOrObjNode

  if (this.options.format) {
    this.indentate = indentate;
    this.tagEndChar = '>\n';
    this.newLine = '\n';
  } else {
    this.indentate = function() {
      return '';
    };
    this.tagEndChar = '>';
    this.newLine = '';
  }
}

Builder.prototype.build = function(jObj) {
  if(this.options.preserveOrder){
    return buildFromOrderedJs(jObj, this.options);
  }else {
    if(Array.isArray(jObj) && this.options.arrayNodeName && this.options.arrayNodeName.length > 1){
      jObj = {
        [this.options.arrayNodeName] : jObj
      }
    }
    return this.j2x(jObj, 0, []).val;
  }
};

Builder.prototype.j2x = function(jObj, level, ajPath) {
  let attrStr = '';
  let val = '';
  const jPath = ajPath.join('.')
  for (let key in jObj) {
    if(!Object.prototype.hasOwnProperty.call(jObj, key)) continue;
    if (typeof jObj[key] === 'undefined') {
      // supress undefined node only if it is not an attribute
      if (this.isAttribute(key)) {
        val += '';
      }
    } else if (jObj[key] === null) {
      // null attribute should be ignored by the attribute list, but should not cause the tag closing
      if (this.isAttribute(key)) {
        val += '';
      } else if (key === this.options.cdataPropName) {
        val += '';
      } else if (key[0] === '?') {
        val += this.indentate(level) + '<' + key + '?' + this.tagEndChar;
      } else {
        val += this.indentate(level) + '<' + key + '/' + this.tagEndChar;
      }
      // val += this.indentate(level) + '<' + key + '/' + this.tagEndChar;
    } else if (jObj[key] instanceof Date) {
      val += this.buildTextValNode(jObj[key], key, '', level);
    } else if (typeof jObj[key] !== 'object') {
      //premitive type
      const attr = this.isAttribute(key);
      if (attr && !this.ignoreAttributesFn(attr, jPath)) {
        attrStr += this.buildAttrPairStr(attr, '' + jObj[key]);
      } else if (!attr) {
        //tag value
        if (key === this.options.textNodeName) {
          let newval = this.options.tagValueProcessor(key, '' + jObj[key]);
          val += this.replaceEntitiesValue(newval);
        } else {
          val += this.buildTextValNode(jObj[key], key, '', level);
        }
      }
    } else if (Array.isArray(jObj[key])) {
      //repeated nodes
      const arrLen = jObj[key].length;
      let listTagVal = "";
      let listTagAttr = "";
      for (let j = 0; j < arrLen; j++) {
        const item = jObj[key][j];
        if (typeof item === 'undefined') {
          // supress undefined node
        } else if (item === null) {
          if(key[0] === "?") val += this.indentate(level) + '<' + key + '?' + this.tagEndChar;
          else val += this.indentate(level) + '<' + key + '/' + this.tagEndChar;
          // val += this.indentate(level) + '<' + key + '/' + this.tagEndChar;
        } else if (typeof item === 'object') {
          if(this.options.oneListGroup){
            const result = this.j2x(item, level + 1, ajPath.concat(key));
            listTagVal += result.val;
            if (this.options.attributesGroupName && item.hasOwnProperty(this.options.attributesGroupName)) {
              listTagAttr += result.attrStr
            }
          }else{
            listTagVal += this.processTextOrObjNode(item, key, level, ajPath)
          }
        } else {
          if (this.options.oneListGroup) {
            let textValue = this.options.tagValueProcessor(key, item);
            textValue = this.replaceEntitiesValue(textValue);
            listTagVal += textValue;
          } else {
            listTagVal += this.buildTextValNode(item, key, '', level);
          }
        }
      }
      if(this.options.oneListGroup){
        listTagVal = this.buildObjectNode(listTagVal, key, listTagAttr, level);
      }
      val += listTagVal;
    } else {
      //nested node
      if (this.options.attributesGroupName && key === this.options.attributesGroupName) {
        const Ks = Object.keys(jObj[key]);
        const L = Ks.length;
        for (let j = 0; j < L; j++) {
          attrStr += this.buildAttrPairStr(Ks[j], '' + jObj[key][Ks[j]]);
        }
      } else {
        val += this.processTextOrObjNode(jObj[key], key, level, ajPath)
      }
    }
  }
  return {attrStr: attrStr, val: val};
};

Builder.prototype.buildAttrPairStr = function(attrName, val){
  val = this.options.attributeValueProcessor(attrName, '' + val);
  val = this.replaceEntitiesValue(val);
  if (this.options.suppressBooleanAttributes && val === "true") {
    return ' ' + attrName;
  } else return ' ' + attrName + '="' + val + '"';
}

function processTextOrObjNode (object, key, level, ajPath) {
  const result = this.j2x(object, level + 1, ajPath.concat(key));
  if (object[this.options.textNodeName] !== undefined && Object.keys(object).length === 1) {
    return this.buildTextValNode(object[this.options.textNodeName], key, result.attrStr, level);
  } else {
    return this.buildObjectNode(result.val, key, result.attrStr, level);
  }
}

Builder.prototype.buildObjectNode = function(val, key, attrStr, level) {
  if(val === ""){
    if(key[0] === "?") return  this.indentate(level) + '<' + key + attrStr+ '?' + this.tagEndChar;
    else {
      return this.indentate(level) + '<' + key + attrStr + this.closeTag(key) + this.tagEndChar;
    }
  }else{

    let tagEndExp = '</' + key + this.tagEndChar;
    let piClosingChar = "";
    
    if(key[0] === "?") {
      piClosingChar = "?";
      tagEndExp = "";
    }
  
    // attrStr is an empty string in case the attribute came as undefined or null
    if ((attrStr || attrStr === '') && val.indexOf('<') === -1) {
      return ( this.indentate(level) + '<' +  key + attrStr + piClosingChar + '>' + val + tagEndExp );
    } else if (this.options.commentPropName !== false && key === this.options.commentPropName && piClosingChar.length === 0) {
      return this.indentate(level) + `<!--${val}-->` + this.newLine;
    }else {
      return (
        this.indentate(level) + '<' + key + attrStr + piClosingChar + this.tagEndChar +
        val +
        this.indentate(level) + tagEndExp    );
    }
  }
}

Builder.prototype.closeTag = function(key){
  let closeTag = "";
  if(this.options.unpairedTags.indexOf(key) !== -1){ //unpaired
    if(!this.options.suppressUnpairedNode) closeTag = "/"
  }else if(this.options.suppressEmptyNode){ //empty
    closeTag = "/";
  }else{
    closeTag = `></${key}`
  }
  return closeTag;
}

function buildEmptyObjNode(val, key, attrStr, level) {
  if (val !== '') {
    return this.buildObjectNode(val, key, attrStr, level);
  } else {
    if(key[0] === "?") return  this.indentate(level) + '<' + key + attrStr+ '?' + this.tagEndChar;
    else {
      return  this.indentate(level) + '<' + key + attrStr + '/' + this.tagEndChar;
      // return this.buildTagStr(level,key, attrStr);
    }
  }
}

Builder.prototype.buildTextValNode = function(val, key, attrStr, level) {
  if (this.options.cdataPropName !== false && key === this.options.cdataPropName) {
    return this.indentate(level) + `<![CDATA[${val}]]>` +  this.newLine;
  }else if (this.options.commentPropName !== false && key === this.options.commentPropName) {
    return this.indentate(level) + `<!--${val}-->` +  this.newLine;
  }else if(key[0] === "?") {//PI tag
    return  this.indentate(level) + '<' + key + attrStr+ '?' + this.tagEndChar; 
  }else{
    let textValue = this.options.tagValueProcessor(key, val);
    textValue = this.replaceEntitiesValue(textValue);
  
    if( textValue === ''){
      return this.indentate(level) + '<' + key + attrStr + this.closeTag(key) + this.tagEndChar;
    }else{
      return this.indentate(level) + '<' + key + attrStr + '>' +
         textValue +
        '</' + key + this.tagEndChar;
    }
  }
}

Builder.prototype.replaceEntitiesValue = function(textValue){
  if(textValue && textValue.length > 0 && this.options.processEntities){
    for (let i=0; i<this.options.entities.length; i++) {
      const entity = this.options.entities[i];
      textValue = textValue.replace(entity.regex, entity.val);
    }
  }
  return textValue;
}

function indentate(level) {
  return this.options.indentBy.repeat(level);
}

function isAttribute(name /*, options*/) {
  if (name.startsWith(this.options.attributeNamePrefix) && name !== this.options.textNodeName) {
    return name.substr(this.attrPrefixLen);
  } else {
    return false;
  }
}

module.exports = Builder;


/***/ }),
/* 18 */
/***/ ((module) => {

const EOL = "\n";

/**
 * 
 * @param {array} jArray 
 * @param {any} options 
 * @returns 
 */
function toXml(jArray, options) {
    let indentation = "";
    if (options.format && options.indentBy.length > 0) {
        indentation = EOL;
    }
    return arrToStr(jArray, options, "", indentation);
}

function arrToStr(arr, options, jPath, indentation) {
    let xmlStr = "";
    let isPreviousElementTag = false;

    for (let i = 0; i < arr.length; i++) {
        const tagObj = arr[i];
        const tagName = propName(tagObj);
        if(tagName === undefined) continue;

        let newJPath = "";
        if (jPath.length === 0) newJPath = tagName
        else newJPath = `${jPath}.${tagName}`;

        if (tagName === options.textNodeName) {
            let tagText = tagObj[tagName];
            if (!isStopNode(newJPath, options)) {
                tagText = options.tagValueProcessor(tagName, tagText);
                tagText = replaceEntitiesValue(tagText, options);
            }
            if (isPreviousElementTag) {
                xmlStr += indentation;
            }
            xmlStr += tagText;
            isPreviousElementTag = false;
            continue;
        } else if (tagName === options.cdataPropName) {
            if (isPreviousElementTag) {
                xmlStr += indentation;
            }
            xmlStr += `<![CDATA[${tagObj[tagName][0][options.textNodeName]}]]>`;
            isPreviousElementTag = false;
            continue;
        } else if (tagName === options.commentPropName) {
            xmlStr += indentation + `<!--${tagObj[tagName][0][options.textNodeName]}-->`;
            isPreviousElementTag = true;
            continue;
        } else if (tagName[0] === "?") {
            const attStr = attr_to_str(tagObj[":@"], options);
            const tempInd = tagName === "?xml" ? "" : indentation;
            let piTextNodeName = tagObj[tagName][0][options.textNodeName];
            piTextNodeName = piTextNodeName.length !== 0 ? " " + piTextNodeName : ""; //remove extra spacing
            xmlStr += tempInd + `<${tagName}${piTextNodeName}${attStr}?>`;
            isPreviousElementTag = true;
            continue;
        }
        let newIdentation = indentation;
        if (newIdentation !== "") {
            newIdentation += options.indentBy;
        }
        const attStr = attr_to_str(tagObj[":@"], options);
        const tagStart = indentation + `<${tagName}${attStr}`;
        const tagValue = arrToStr(tagObj[tagName], options, newJPath, newIdentation);
        if (options.unpairedTags.indexOf(tagName) !== -1) {
            if (options.suppressUnpairedNode) xmlStr += tagStart + ">";
            else xmlStr += tagStart + "/>";
        } else if ((!tagValue || tagValue.length === 0) && options.suppressEmptyNode) {
            xmlStr += tagStart + "/>";
        } else if (tagValue && tagValue.endsWith(">")) {
            xmlStr += tagStart + `>${tagValue}${indentation}</${tagName}>`;
        } else {
            xmlStr += tagStart + ">";
            if (tagValue && indentation !== "" && (tagValue.includes("/>") || tagValue.includes("</"))) {
                xmlStr += indentation + options.indentBy + tagValue + indentation;
            } else {
                xmlStr += tagValue;
            }
            xmlStr += `</${tagName}>`;
        }
        isPreviousElementTag = true;
    }

    return xmlStr;
}

function propName(obj) {
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if(!obj.hasOwnProperty(key)) continue;
        if (key !== ":@") return key;
    }
}

function attr_to_str(attrMap, options) {
    let attrStr = "";
    if (attrMap && !options.ignoreAttributes) {
        for (let attr in attrMap) {
            if(!attrMap.hasOwnProperty(attr)) continue;
            let attrVal = options.attributeValueProcessor(attr, attrMap[attr]);
            attrVal = replaceEntitiesValue(attrVal, options);
            if (attrVal === true && options.suppressBooleanAttributes) {
                attrStr += ` ${attr.substr(options.attributeNamePrefix.length)}`;
            } else {
                attrStr += ` ${attr.substr(options.attributeNamePrefix.length)}="${attrVal}"`;
            }
        }
    }
    return attrStr;
}

function isStopNode(jPath, options) {
    jPath = jPath.substr(0, jPath.length - options.textNodeName.length - 1);
    let tagName = jPath.substr(jPath.lastIndexOf(".") + 1);
    for (let index in options.stopNodes) {
        if (options.stopNodes[index] === jPath || options.stopNodes[index] === "*." + tagName) return true;
    }
    return false;
}

function replaceEntitiesValue(textValue, options) {
    if (textValue && textValue.length > 0 && options.processEntities) {
        for (let i = 0; i < options.entities.length; i++) {
            const entity = options.entities[i];
            textValue = textValue.replace(entity.regex, entity.val);
        }
    }
    return textValue;
}
module.exports = toXml;


/***/ }),
/* 19 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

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
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.FlowParser = void 0;
const fs = __importStar(__webpack_require__(4));
const xml2js = __importStar(__webpack_require__(20));
class FlowParser {
    /**
     * Check if a file is a Salesforce Flow file
     */
    isFlowFile(filePath) {
        return filePath.endsWith('.flow-meta.xml');
    }
    /**
     * Preprocess XML to handle HTML content and special characters
     * Wraps problematic content in CDATA sections to prevent parsing errors
     */
    preprocessFieldText(xmlContent) {
        // List of tags that commonly contain HTML or special characters
        const tagsToProtect = [
            'fieldText',
            'errorMessage',
            'helpText',
            'description',
            'formulaExpression',
            'stringValue',
            'label',
            'choiceText'
        ];
        let processedContent = xmlContent;
        // Process each tag type - wrap ALL non-empty content in CDATA
        tagsToProtect.forEach(tagName => {
            // Match opening tag, content, closing tag (non-greedy, multiline)
            // This regex handles tags with or without attributes
            const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'g');
            processedContent = processedContent.replace(regex, (match, content) => {
                // Get the opening tag (with any attributes)
                const openTagMatch = match.match(new RegExp(`<${tagName}(?:\\s[^>]*)?>`));
                const openTag = openTagMatch ? openTagMatch[0] : `<${tagName}>`;
                // Skip if empty or whitespace only
                if (!content || !content.trim()) {
                    return match;
                }
                // Skip if already wrapped in CDATA
                if (content.trim().startsWith('<![CDATA[') && content.trim().endsWith(']]>')) {
                    return match;
                }
                // Always wrap non-empty content in CDATA for these tags
                // This prevents any XML parsing issues
                try {
                    // Handle any existing ]]> in content
                    const escapedContent = content.replace(/\]\]>/g, ']]]]><![CDATA[>');
                    return `${openTag}<![CDATA[${escapedContent}]]></${tagName}>`;
                }
                catch (error) {
                    console.error(`Error processing ${tagName}:`, error);
                    return match;
                }
            });
        });
        return processedContent;
    }
    /**
     * Parse a Salesforce Flow XML file
     */
    async parseFlowFile(filePath) {
        try {
            console.log('Reading flow file:', filePath);
            let xmlContent = fs.readFileSync(filePath, 'utf-8');
            console.log('Preprocessing XML to wrap problematic content in CDATA...');
            // Preprocess: Wrap HTML content in fieldText tags with CDATA
            // This handles HTML tags inside <fieldText> elements
            xmlContent = this.preprocessFieldText(xmlContent);
            console.log('Parsing XML with xml2js...');
            // Configure parser with relaxed settings
            const parser = new xml2js.Parser({
                explicitArray: false,
                trim: true,
                normalize: true,
                normalizeTags: false,
                attrkey: 'attr',
                charkey: 'value',
                explicitCharkey: false
            });
            const result = await parser.parseStringPromise(xmlContent);
            console.log('XML parsed successfully');
            const flow = result.Flow;
            // Parse metadata
            const metadata = {
                label: flow.label || 'Untitled Flow',
                description: flow.description || '',
                apiVersion: flow.apiVersion || '61.0',
                processType: flow.processType || 'Flow',
                status: flow.status || 'Draft'
            };
            // Parse variables
            const variables = this.parseVariables(flow.variables);
            // Parse choices
            const choices = this.parseChoices(flow.choices);
            // Parse elements
            const elements = this.parseElements(flow);
            // Get start element
            const startElement = flow.start?.connector?.targetReference || null;
            return {
                metadata,
                elements,
                variables,
                choices,
                startElement
            };
        }
        catch (error) {
            console.error('Error parsing flow file:', error);
            throw new Error(`Failed to parse flow file: ${error}`);
        }
    }
    /**
     * Parse flow variables
     */
    parseVariables(variablesData) {
        if (!variablesData) {
            return [];
        }
        const varArray = Array.isArray(variablesData) ? variablesData : [variablesData];
        return varArray.map((v) => ({
            name: v.name || '',
            label: v.label || v.name || '',
            dataType: v.dataType || 'String',
            isInput: v.isInput === 'true' || v.isInput === true,
            isOutput: v.isOutput === 'true' || v.isOutput === true,
            isCollection: v.isCollection === 'true' || v.isCollection === true,
            objectType: v.objectType
        }));
    }
    /**
     * Parse flow choices
     */
    parseChoices(choicesData) {
        if (!choicesData) {
            return [];
        }
        const choiceArray = Array.isArray(choicesData) ? choicesData : [choicesData];
        return choiceArray.map((c) => ({
            name: c.name || '',
            choiceText: this.extractTextValue(c.choiceText) || '',
            dataType: c.dataType || 'String',
            value: this.extractTextValue(c.value?.stringValue || c.value) || ''
        }));
    }
    /**
     * Parse all flow elements
     */
    parseElements(flow) {
        const elements = [];
        // Parse start element
        if (flow.start) {
            elements.push({
                name: 'START',
                label: 'Start',
                type: 'start',
                locationX: parseInt(flow.start.locationX) || 0,
                locationY: parseInt(flow.start.locationY) || 0,
                connector: flow.start.connector?.targetReference
            });
        }
        // Parse screens
        if (flow.screens) {
            const screens = Array.isArray(flow.screens) ? flow.screens : [flow.screens];
            screens.forEach((screen) => {
                elements.push({
                    name: screen.name,
                    label: screen.label || screen.name,
                    type: 'screen',
                    locationX: parseInt(screen.locationX) || 0,
                    locationY: parseInt(screen.locationY) || 0,
                    connector: screen.connector?.targetReference,
                    fields: this.parseFields(screen.fields),
                    description: this.extractTextValue(screen.description) || ''
                });
            });
        }
        // Parse decisions
        if (flow.decisions) {
            const decisions = Array.isArray(flow.decisions) ? flow.decisions : [flow.decisions];
            decisions.forEach((decision) => {
                const rules = this.parseDecisionRules(decision.rules);
                elements.push({
                    name: decision.name,
                    label: decision.label || decision.name,
                    type: 'decision',
                    locationX: parseInt(decision.locationX) || 0,
                    locationY: parseInt(decision.locationY) || 0,
                    defaultConnector: decision.defaultConnector?.targetReference || decision.defaultConnectorLabel,
                    rules,
                    description: this.extractTextValue(decision.description) || ''
                });
            });
        }
        // Parse record creates
        if (flow.recordCreates) {
            const creates = Array.isArray(flow.recordCreates) ? flow.recordCreates : [flow.recordCreates];
            creates.forEach((create) => {
                elements.push({
                    name: create.name,
                    label: create.label || create.name,
                    type: 'recordCreate',
                    locationX: parseInt(create.locationX) || 0,
                    locationY: parseInt(create.locationY) || 0,
                    connector: create.connector?.targetReference,
                    inputAssignments: this.parseInputAssignments(create.inputAssignments),
                    object: create.object || '',
                    description: this.extractTextValue(create.description) || ''
                });
            });
        }
        // Parse record updates
        if (flow.recordUpdates) {
            const updates = Array.isArray(flow.recordUpdates) ? flow.recordUpdates : [flow.recordUpdates];
            updates.forEach((update) => {
                elements.push({
                    name: update.name,
                    label: update.label || update.name,
                    type: 'recordUpdate',
                    locationX: parseInt(update.locationX) || 0,
                    locationY: parseInt(update.locationY) || 0,
                    connector: update.connector?.targetReference,
                    inputAssignments: this.parseInputAssignments(update.inputAssignments),
                    filters: this.parseFilters(update.filters),
                    object: update.object || '',
                    description: this.extractTextValue(update.description) || ''
                });
            });
        }
        // Parse record lookups
        if (flow.recordLookups) {
            const lookups = Array.isArray(flow.recordLookups) ? flow.recordLookups : [flow.recordLookups];
            lookups.forEach((lookup) => {
                elements.push({
                    name: lookup.name,
                    label: lookup.label || lookup.name,
                    type: 'recordLookup',
                    locationX: parseInt(lookup.locationX) || 0,
                    locationY: parseInt(lookup.locationY) || 0,
                    connector: lookup.connector?.targetReference,
                    filters: this.parseFilters(lookup.filters),
                    object: lookup.object || '',
                    description: this.extractTextValue(lookup.description) || ''
                });
            });
        }
        // Parse assignments
        if (flow.assignments) {
            const assignments = Array.isArray(flow.assignments) ? flow.assignments : [flow.assignments];
            assignments.forEach((assignment) => {
                elements.push({
                    name: assignment.name,
                    label: assignment.label || assignment.name,
                    type: 'assignment',
                    locationX: parseInt(assignment.locationX) || 0,
                    locationY: parseInt(assignment.locationY) || 0,
                    connector: assignment.connector?.targetReference
                });
            });
        }
        return elements;
    }
    /**
     * Parse screen fields
     */
    parseFields(fieldsData) {
        if (!fieldsData) {
            return [];
        }
        const fieldArray = Array.isArray(fieldsData) ? fieldsData : [fieldsData];
        return fieldArray.map((f) => {
            // Handle fieldText which might be wrapped in CDATA or have nested structure
            let fieldText = this.extractTextValue(f.fieldText) || this.extractTextValue(f.label) || '';
            return {
                name: f.name || '',
                fieldText: fieldText,
                fieldType: f.fieldType || '',
                isRequired: f.isRequired === 'true' || f.isRequired === true
            };
        });
    }
    /**
     * Extract text value from potentially nested or CDATA-wrapped content
     */
    extractTextValue(value) {
        if (!value) {
            return '';
        }
        // If it's already a string, return it
        if (typeof value === 'string') {
            return value;
        }
        // If it's an object with a value property (CDATA or nested)
        if (typeof value === 'object') {
            if (value.value) {
                return String(value.value);
            }
            if (value._) {
                return String(value._);
            }
        }
        // Fallback to string conversion
        return String(value);
    }
    /**
     * Parse decision rules
     */
    parseDecisionRules(rulesData) {
        if (!rulesData) {
            return [];
        }
        const ruleArray = Array.isArray(rulesData) ? rulesData : [rulesData];
        return ruleArray.map((r) => ({
            name: r.name || '',
            label: r.label || r.name || '',
            connector: r.connector?.targetReference,
            conditions: this.parseConditions(r.conditions)
        }));
    }
    /**
     * Parse conditions
     */
    parseConditions(conditionsData) {
        if (!conditionsData) {
            return [];
        }
        const condArray = Array.isArray(conditionsData) ? conditionsData : [conditionsData];
        return condArray.map((c) => ({
            leftValueReference: c.leftValueReference || '',
            operator: c.operator || '',
            rightValue: this.extractTextValue(c.rightValue?.stringValue || c.rightValue)
        }));
    }
    /**
     * Parse input assignments
     */
    parseInputAssignments(assignmentsData) {
        if (!assignmentsData) {
            return [];
        }
        const assignArray = Array.isArray(assignmentsData) ? assignmentsData : [assignmentsData];
        return assignArray.map((a) => ({
            field: a.field || '',
            value: this.extractTextValue(a.value?.elementReference || a.value?.stringValue || a.value)
        }));
    }
    /**
     * Parse filters
     */
    parseFilters(filtersData) {
        if (!filtersData) {
            return [];
        }
        const filterArray = Array.isArray(filtersData) ? filtersData : [filtersData];
        return filterArray.map((f) => ({
            field: f.field || '',
            operator: f.operator || '',
            value: this.extractTextValue(f.value?.elementReference || f.value?.stringValue || f.value)
        }));
    }
}
exports.FlowParser = FlowParser;


/***/ }),
/* 20 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  "use strict";
  var builder, defaults, parser, processors,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  defaults = __webpack_require__(21);

  builder = __webpack_require__(22);

  parser = __webpack_require__(56);

  processors = __webpack_require__(62);

  exports.defaults = defaults.defaults;

  exports.processors = processors;

  exports.ValidationError = (function(superClass) {
    extend(ValidationError, superClass);

    function ValidationError(message) {
      this.message = message;
    }

    return ValidationError;

  })(Error);

  exports.Builder = builder.Builder;

  exports.Parser = parser.Parser;

  exports.parseString = parser.parseString;

  exports.parseStringPromise = parser.parseStringPromise;

}).call(this);


/***/ }),
/* 21 */
/***/ (function(__unused_webpack_module, exports) {

// Generated by CoffeeScript 1.12.7
(function() {
  exports.defaults = {
    "0.1": {
      explicitCharkey: false,
      trim: true,
      normalize: true,
      normalizeTags: false,
      attrkey: "@",
      charkey: "#",
      explicitArray: false,
      ignoreAttrs: false,
      mergeAttrs: false,
      explicitRoot: false,
      validator: null,
      xmlns: false,
      explicitChildren: false,
      childkey: '@@',
      charsAsChildren: false,
      includeWhiteChars: false,
      async: false,
      strict: true,
      attrNameProcessors: null,
      attrValueProcessors: null,
      tagNameProcessors: null,
      valueProcessors: null,
      emptyTag: ''
    },
    "0.2": {
      explicitCharkey: false,
      trim: false,
      normalize: false,
      normalizeTags: false,
      attrkey: "$",
      charkey: "_",
      explicitArray: true,
      ignoreAttrs: false,
      mergeAttrs: false,
      explicitRoot: true,
      validator: null,
      xmlns: false,
      explicitChildren: false,
      preserveChildrenOrder: false,
      childkey: '$$',
      charsAsChildren: false,
      includeWhiteChars: false,
      async: false,
      strict: true,
      attrNameProcessors: null,
      attrValueProcessors: null,
      tagNameProcessors: null,
      valueProcessors: null,
      rootName: 'root',
      xmldec: {
        'version': '1.0',
        'encoding': 'UTF-8',
        'standalone': true
      },
      doctype: null,
      renderOpts: {
        'pretty': true,
        'indent': '  ',
        'newline': '\n'
      },
      headless: false,
      chunkSize: 10000,
      emptyTag: '',
      cdata: false
    }
  };

}).call(this);


/***/ }),
/* 22 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  "use strict";
  var builder, defaults, escapeCDATA, requiresCDATA, wrapCDATA,
    hasProp = {}.hasOwnProperty;

  builder = __webpack_require__(23);

  defaults = (__webpack_require__(21).defaults);

  requiresCDATA = function(entry) {
    return typeof entry === "string" && (entry.indexOf('&') >= 0 || entry.indexOf('>') >= 0 || entry.indexOf('<') >= 0);
  };

  wrapCDATA = function(entry) {
    return "<![CDATA[" + (escapeCDATA(entry)) + "]]>";
  };

  escapeCDATA = function(entry) {
    return entry.replace(']]>', ']]]]><![CDATA[>');
  };

  exports.Builder = (function() {
    function Builder(opts) {
      var key, ref, value;
      this.options = {};
      ref = defaults["0.2"];
      for (key in ref) {
        if (!hasProp.call(ref, key)) continue;
        value = ref[key];
        this.options[key] = value;
      }
      for (key in opts) {
        if (!hasProp.call(opts, key)) continue;
        value = opts[key];
        this.options[key] = value;
      }
    }

    Builder.prototype.buildObject = function(rootObj) {
      var attrkey, charkey, render, rootElement, rootName;
      attrkey = this.options.attrkey;
      charkey = this.options.charkey;
      if ((Object.keys(rootObj).length === 1) && (this.options.rootName === defaults['0.2'].rootName)) {
        rootName = Object.keys(rootObj)[0];
        rootObj = rootObj[rootName];
      } else {
        rootName = this.options.rootName;
      }
      render = (function(_this) {
        return function(element, obj) {
          var attr, child, entry, index, key, value;
          if (typeof obj !== 'object') {
            if (_this.options.cdata && requiresCDATA(obj)) {
              element.raw(wrapCDATA(obj));
            } else {
              element.txt(obj);
            }
          } else if (Array.isArray(obj)) {
            for (index in obj) {
              if (!hasProp.call(obj, index)) continue;
              child = obj[index];
              for (key in child) {
                entry = child[key];
                element = render(element.ele(key), entry).up();
              }
            }
          } else {
            for (key in obj) {
              if (!hasProp.call(obj, key)) continue;
              child = obj[key];
              if (key === attrkey) {
                if (typeof child === "object") {
                  for (attr in child) {
                    value = child[attr];
                    element = element.att(attr, value);
                  }
                }
              } else if (key === charkey) {
                if (_this.options.cdata && requiresCDATA(child)) {
                  element = element.raw(wrapCDATA(child));
                } else {
                  element = element.txt(child);
                }
              } else if (Array.isArray(child)) {
                for (index in child) {
                  if (!hasProp.call(child, index)) continue;
                  entry = child[index];
                  if (typeof entry === 'string') {
                    if (_this.options.cdata && requiresCDATA(entry)) {
                      element = element.ele(key).raw(wrapCDATA(entry)).up();
                    } else {
                      element = element.ele(key, entry).up();
                    }
                  } else {
                    element = render(element.ele(key), entry).up();
                  }
                }
              } else if (typeof child === "object") {
                element = render(element.ele(key), child).up();
              } else {
                if (typeof child === 'string' && _this.options.cdata && requiresCDATA(child)) {
                  element = element.ele(key).raw(wrapCDATA(child)).up();
                } else {
                  if (child == null) {
                    child = '';
                  }
                  element = element.ele(key, child.toString()).up();
                }
              }
            }
          }
          return element;
        };
      })(this);
      rootElement = builder.create(rootName, this.options.xmldec, this.options.doctype, {
        headless: this.options.headless,
        allowSurrogateChars: this.options.allowSurrogateChars
      });
      return render(rootElement, rootObj).end(this.options.renderOpts);
    };

    return Builder;

  })();

}).call(this);


/***/ }),
/* 23 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, WriterState, XMLDOMImplementation, XMLDocument, XMLDocumentCB, XMLStreamWriter, XMLStringWriter, assign, isFunction, ref;

  ref = __webpack_require__(24), assign = ref.assign, isFunction = ref.isFunction;

  XMLDOMImplementation = __webpack_require__(25);

  XMLDocument = __webpack_require__(26);

  XMLDocumentCB = __webpack_require__(54);

  XMLStringWriter = __webpack_require__(51);

  XMLStreamWriter = __webpack_require__(55);

  NodeType = __webpack_require__(32);

  WriterState = __webpack_require__(53);

  module.exports.create = function(name, xmldec, doctype, options) {
    var doc, root;
    if (name == null) {
      throw new Error("Root element needs a name.");
    }
    options = assign({}, xmldec, doctype, options);
    doc = new XMLDocument(options);
    root = doc.element(name);
    if (!options.headless) {
      doc.declaration(options);
      if ((options.pubID != null) || (options.sysID != null)) {
        doc.dtd(options);
      }
    }
    return root;
  };

  module.exports.begin = function(options, onData, onEnd) {
    var ref1;
    if (isFunction(options)) {
      ref1 = [options, onData], onData = ref1[0], onEnd = ref1[1];
      options = {};
    }
    if (onData) {
      return new XMLDocumentCB(options, onData, onEnd);
    } else {
      return new XMLDocument(options);
    }
  };

  module.exports.stringWriter = function(options) {
    return new XMLStringWriter(options);
  };

  module.exports.streamWriter = function(stream, options) {
    return new XMLStreamWriter(stream, options);
  };

  module.exports.implementation = new XMLDOMImplementation();

  module.exports.nodeType = NodeType;

  module.exports.writerState = WriterState;

}).call(this);


/***/ }),
/* 24 */
/***/ (function(module) {

// Generated by CoffeeScript 1.12.7
(function() {
  var assign, getValue, isArray, isEmpty, isFunction, isObject, isPlainObject,
    slice = [].slice,
    hasProp = {}.hasOwnProperty;

  assign = function() {
    var i, key, len, source, sources, target;
    target = arguments[0], sources = 2 <= arguments.length ? slice.call(arguments, 1) : [];
    if (isFunction(Object.assign)) {
      Object.assign.apply(null, arguments);
    } else {
      for (i = 0, len = sources.length; i < len; i++) {
        source = sources[i];
        if (source != null) {
          for (key in source) {
            if (!hasProp.call(source, key)) continue;
            target[key] = source[key];
          }
        }
      }
    }
    return target;
  };

  isFunction = function(val) {
    return !!val && Object.prototype.toString.call(val) === '[object Function]';
  };

  isObject = function(val) {
    var ref;
    return !!val && ((ref = typeof val) === 'function' || ref === 'object');
  };

  isArray = function(val) {
    if (isFunction(Array.isArray)) {
      return Array.isArray(val);
    } else {
      return Object.prototype.toString.call(val) === '[object Array]';
    }
  };

  isEmpty = function(val) {
    var key;
    if (isArray(val)) {
      return !val.length;
    } else {
      for (key in val) {
        if (!hasProp.call(val, key)) continue;
        return false;
      }
      return true;
    }
  };

  isPlainObject = function(val) {
    var ctor, proto;
    return isObject(val) && (proto = Object.getPrototypeOf(val)) && (ctor = proto.constructor) && (typeof ctor === 'function') && (ctor instanceof ctor) && (Function.prototype.toString.call(ctor) === Function.prototype.toString.call(Object));
  };

  getValue = function(obj) {
    if (isFunction(obj.valueOf)) {
      return obj.valueOf();
    } else {
      return obj;
    }
  };

  module.exports.assign = assign;

  module.exports.isFunction = isFunction;

  module.exports.isObject = isObject;

  module.exports.isArray = isArray;

  module.exports.isEmpty = isEmpty;

  module.exports.isPlainObject = isPlainObject;

  module.exports.getValue = getValue;

}).call(this);


/***/ }),
/* 25 */
/***/ (function(module) {

// Generated by CoffeeScript 1.12.7
(function() {
  var XMLDOMImplementation;

  module.exports = XMLDOMImplementation = (function() {
    function XMLDOMImplementation() {}

    XMLDOMImplementation.prototype.hasFeature = function(feature, version) {
      return true;
    };

    XMLDOMImplementation.prototype.createDocumentType = function(qualifiedName, publicId, systemId) {
      throw new Error("This DOM method is not implemented.");
    };

    XMLDOMImplementation.prototype.createDocument = function(namespaceURI, qualifiedName, doctype) {
      throw new Error("This DOM method is not implemented.");
    };

    XMLDOMImplementation.prototype.createHTMLDocument = function(title) {
      throw new Error("This DOM method is not implemented.");
    };

    XMLDOMImplementation.prototype.getFeature = function(feature, version) {
      throw new Error("This DOM method is not implemented.");
    };

    return XMLDOMImplementation;

  })();

}).call(this);


/***/ }),
/* 26 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLDOMConfiguration, XMLDOMImplementation, XMLDocument, XMLNode, XMLStringWriter, XMLStringifier, isPlainObject,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  isPlainObject = (__webpack_require__(24).isPlainObject);

  XMLDOMImplementation = __webpack_require__(25);

  XMLDOMConfiguration = __webpack_require__(27);

  XMLNode = __webpack_require__(30);

  NodeType = __webpack_require__(32);

  XMLStringifier = __webpack_require__(50);

  XMLStringWriter = __webpack_require__(51);

  module.exports = XMLDocument = (function(superClass) {
    extend(XMLDocument, superClass);

    function XMLDocument(options) {
      XMLDocument.__super__.constructor.call(this, null);
      this.name = "#document";
      this.type = NodeType.Document;
      this.documentURI = null;
      this.domConfig = new XMLDOMConfiguration();
      options || (options = {});
      if (!options.writer) {
        options.writer = new XMLStringWriter();
      }
      this.options = options;
      this.stringify = new XMLStringifier(options);
    }

    Object.defineProperty(XMLDocument.prototype, 'implementation', {
      value: new XMLDOMImplementation()
    });

    Object.defineProperty(XMLDocument.prototype, 'doctype', {
      get: function() {
        var child, i, len, ref;
        ref = this.children;
        for (i = 0, len = ref.length; i < len; i++) {
          child = ref[i];
          if (child.type === NodeType.DocType) {
            return child;
          }
        }
        return null;
      }
    });

    Object.defineProperty(XMLDocument.prototype, 'documentElement', {
      get: function() {
        return this.rootObject || null;
      }
    });

    Object.defineProperty(XMLDocument.prototype, 'inputEncoding', {
      get: function() {
        return null;
      }
    });

    Object.defineProperty(XMLDocument.prototype, 'strictErrorChecking', {
      get: function() {
        return false;
      }
    });

    Object.defineProperty(XMLDocument.prototype, 'xmlEncoding', {
      get: function() {
        if (this.children.length !== 0 && this.children[0].type === NodeType.Declaration) {
          return this.children[0].encoding;
        } else {
          return null;
        }
      }
    });

    Object.defineProperty(XMLDocument.prototype, 'xmlStandalone', {
      get: function() {
        if (this.children.length !== 0 && this.children[0].type === NodeType.Declaration) {
          return this.children[0].standalone === 'yes';
        } else {
          return false;
        }
      }
    });

    Object.defineProperty(XMLDocument.prototype, 'xmlVersion', {
      get: function() {
        if (this.children.length !== 0 && this.children[0].type === NodeType.Declaration) {
          return this.children[0].version;
        } else {
          return "1.0";
        }
      }
    });

    Object.defineProperty(XMLDocument.prototype, 'URL', {
      get: function() {
        return this.documentURI;
      }
    });

    Object.defineProperty(XMLDocument.prototype, 'origin', {
      get: function() {
        return null;
      }
    });

    Object.defineProperty(XMLDocument.prototype, 'compatMode', {
      get: function() {
        return null;
      }
    });

    Object.defineProperty(XMLDocument.prototype, 'characterSet', {
      get: function() {
        return null;
      }
    });

    Object.defineProperty(XMLDocument.prototype, 'contentType', {
      get: function() {
        return null;
      }
    });

    XMLDocument.prototype.end = function(writer) {
      var writerOptions;
      writerOptions = {};
      if (!writer) {
        writer = this.options.writer;
      } else if (isPlainObject(writer)) {
        writerOptions = writer;
        writer = this.options.writer;
      }
      return writer.document(this, writer.filterOptions(writerOptions));
    };

    XMLDocument.prototype.toString = function(options) {
      return this.options.writer.document(this, this.options.writer.filterOptions(options));
    };

    XMLDocument.prototype.createElement = function(tagName) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createDocumentFragment = function() {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createTextNode = function(data) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createComment = function(data) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createCDATASection = function(data) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createProcessingInstruction = function(target, data) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createAttribute = function(name) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createEntityReference = function(name) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.getElementsByTagName = function(tagname) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.importNode = function(importedNode, deep) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createElementNS = function(namespaceURI, qualifiedName) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createAttributeNS = function(namespaceURI, qualifiedName) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.getElementsByTagNameNS = function(namespaceURI, localName) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.getElementById = function(elementId) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.adoptNode = function(source) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.normalizeDocument = function() {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.renameNode = function(node, namespaceURI, qualifiedName) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.getElementsByClassName = function(classNames) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createEvent = function(eventInterface) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createRange = function() {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createNodeIterator = function(root, whatToShow, filter) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLDocument.prototype.createTreeWalker = function(root, whatToShow, filter) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    return XMLDocument;

  })(XMLNode);

}).call(this);


/***/ }),
/* 27 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var XMLDOMConfiguration, XMLDOMErrorHandler, XMLDOMStringList;

  XMLDOMErrorHandler = __webpack_require__(28);

  XMLDOMStringList = __webpack_require__(29);

  module.exports = XMLDOMConfiguration = (function() {
    function XMLDOMConfiguration() {
      var clonedSelf;
      this.defaultParams = {
        "canonical-form": false,
        "cdata-sections": false,
        "comments": false,
        "datatype-normalization": false,
        "element-content-whitespace": true,
        "entities": true,
        "error-handler": new XMLDOMErrorHandler(),
        "infoset": true,
        "validate-if-schema": false,
        "namespaces": true,
        "namespace-declarations": true,
        "normalize-characters": false,
        "schema-location": '',
        "schema-type": '',
        "split-cdata-sections": true,
        "validate": false,
        "well-formed": true
      };
      this.params = clonedSelf = Object.create(this.defaultParams);
    }

    Object.defineProperty(XMLDOMConfiguration.prototype, 'parameterNames', {
      get: function() {
        return new XMLDOMStringList(Object.keys(this.defaultParams));
      }
    });

    XMLDOMConfiguration.prototype.getParameter = function(name) {
      if (this.params.hasOwnProperty(name)) {
        return this.params[name];
      } else {
        return null;
      }
    };

    XMLDOMConfiguration.prototype.canSetParameter = function(name, value) {
      return true;
    };

    XMLDOMConfiguration.prototype.setParameter = function(name, value) {
      if (value != null) {
        return this.params[name] = value;
      } else {
        return delete this.params[name];
      }
    };

    return XMLDOMConfiguration;

  })();

}).call(this);


/***/ }),
/* 28 */
/***/ (function(module) {

// Generated by CoffeeScript 1.12.7
(function() {
  var XMLDOMErrorHandler;

  module.exports = XMLDOMErrorHandler = (function() {
    function XMLDOMErrorHandler() {}

    XMLDOMErrorHandler.prototype.handleError = function(error) {
      throw new Error(error);
    };

    return XMLDOMErrorHandler;

  })();

}).call(this);


/***/ }),
/* 29 */
/***/ (function(module) {

// Generated by CoffeeScript 1.12.7
(function() {
  var XMLDOMStringList;

  module.exports = XMLDOMStringList = (function() {
    function XMLDOMStringList(arr) {
      this.arr = arr || [];
    }

    Object.defineProperty(XMLDOMStringList.prototype, 'length', {
      get: function() {
        return this.arr.length;
      }
    });

    XMLDOMStringList.prototype.item = function(index) {
      return this.arr[index] || null;
    };

    XMLDOMStringList.prototype.contains = function(str) {
      return this.arr.indexOf(str) !== -1;
    };

    return XMLDOMStringList;

  })();

}).call(this);


/***/ }),
/* 30 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var DocumentPosition, NodeType, XMLCData, XMLComment, XMLDeclaration, XMLDocType, XMLDummy, XMLElement, XMLNamedNodeMap, XMLNode, XMLNodeList, XMLProcessingInstruction, XMLRaw, XMLText, getValue, isEmpty, isFunction, isObject, ref1,
    hasProp = {}.hasOwnProperty;

  ref1 = __webpack_require__(24), isObject = ref1.isObject, isFunction = ref1.isFunction, isEmpty = ref1.isEmpty, getValue = ref1.getValue;

  XMLElement = null;

  XMLCData = null;

  XMLComment = null;

  XMLDeclaration = null;

  XMLDocType = null;

  XMLRaw = null;

  XMLText = null;

  XMLProcessingInstruction = null;

  XMLDummy = null;

  NodeType = null;

  XMLNodeList = null;

  XMLNamedNodeMap = null;

  DocumentPosition = null;

  module.exports = XMLNode = (function() {
    function XMLNode(parent1) {
      this.parent = parent1;
      if (this.parent) {
        this.options = this.parent.options;
        this.stringify = this.parent.stringify;
      }
      this.value = null;
      this.children = [];
      this.baseURI = null;
      if (!XMLElement) {
        XMLElement = __webpack_require__(31);
        XMLCData = __webpack_require__(35);
        XMLComment = __webpack_require__(37);
        XMLDeclaration = __webpack_require__(38);
        XMLDocType = __webpack_require__(39);
        XMLRaw = __webpack_require__(44);
        XMLText = __webpack_require__(45);
        XMLProcessingInstruction = __webpack_require__(46);
        XMLDummy = __webpack_require__(47);
        NodeType = __webpack_require__(32);
        XMLNodeList = __webpack_require__(48);
        XMLNamedNodeMap = __webpack_require__(34);
        DocumentPosition = __webpack_require__(49);
      }
    }

    Object.defineProperty(XMLNode.prototype, 'nodeName', {
      get: function() {
        return this.name;
      }
    });

    Object.defineProperty(XMLNode.prototype, 'nodeType', {
      get: function() {
        return this.type;
      }
    });

    Object.defineProperty(XMLNode.prototype, 'nodeValue', {
      get: function() {
        return this.value;
      }
    });

    Object.defineProperty(XMLNode.prototype, 'parentNode', {
      get: function() {
        return this.parent;
      }
    });

    Object.defineProperty(XMLNode.prototype, 'childNodes', {
      get: function() {
        if (!this.childNodeList || !this.childNodeList.nodes) {
          this.childNodeList = new XMLNodeList(this.children);
        }
        return this.childNodeList;
      }
    });

    Object.defineProperty(XMLNode.prototype, 'firstChild', {
      get: function() {
        return this.children[0] || null;
      }
    });

    Object.defineProperty(XMLNode.prototype, 'lastChild', {
      get: function() {
        return this.children[this.children.length - 1] || null;
      }
    });

    Object.defineProperty(XMLNode.prototype, 'previousSibling', {
      get: function() {
        var i;
        i = this.parent.children.indexOf(this);
        return this.parent.children[i - 1] || null;
      }
    });

    Object.defineProperty(XMLNode.prototype, 'nextSibling', {
      get: function() {
        var i;
        i = this.parent.children.indexOf(this);
        return this.parent.children[i + 1] || null;
      }
    });

    Object.defineProperty(XMLNode.prototype, 'ownerDocument', {
      get: function() {
        return this.document() || null;
      }
    });

    Object.defineProperty(XMLNode.prototype, 'textContent', {
      get: function() {
        var child, j, len, ref2, str;
        if (this.nodeType === NodeType.Element || this.nodeType === NodeType.DocumentFragment) {
          str = '';
          ref2 = this.children;
          for (j = 0, len = ref2.length; j < len; j++) {
            child = ref2[j];
            if (child.textContent) {
              str += child.textContent;
            }
          }
          return str;
        } else {
          return null;
        }
      },
      set: function(value) {
        throw new Error("This DOM method is not implemented." + this.debugInfo());
      }
    });

    XMLNode.prototype.setParent = function(parent) {
      var child, j, len, ref2, results;
      this.parent = parent;
      if (parent) {
        this.options = parent.options;
        this.stringify = parent.stringify;
      }
      ref2 = this.children;
      results = [];
      for (j = 0, len = ref2.length; j < len; j++) {
        child = ref2[j];
        results.push(child.setParent(this));
      }
      return results;
    };

    XMLNode.prototype.element = function(name, attributes, text) {
      var childNode, item, j, k, key, lastChild, len, len1, ref2, ref3, val;
      lastChild = null;
      if (attributes === null && (text == null)) {
        ref2 = [{}, null], attributes = ref2[0], text = ref2[1];
      }
      if (attributes == null) {
        attributes = {};
      }
      attributes = getValue(attributes);
      if (!isObject(attributes)) {
        ref3 = [attributes, text], text = ref3[0], attributes = ref3[1];
      }
      if (name != null) {
        name = getValue(name);
      }
      if (Array.isArray(name)) {
        for (j = 0, len = name.length; j < len; j++) {
          item = name[j];
          lastChild = this.element(item);
        }
      } else if (isFunction(name)) {
        lastChild = this.element(name.apply());
      } else if (isObject(name)) {
        for (key in name) {
          if (!hasProp.call(name, key)) continue;
          val = name[key];
          if (isFunction(val)) {
            val = val.apply();
          }
          if (!this.options.ignoreDecorators && this.stringify.convertAttKey && key.indexOf(this.stringify.convertAttKey) === 0) {
            lastChild = this.attribute(key.substr(this.stringify.convertAttKey.length), val);
          } else if (!this.options.separateArrayItems && Array.isArray(val) && isEmpty(val)) {
            lastChild = this.dummy();
          } else if (isObject(val) && isEmpty(val)) {
            lastChild = this.element(key);
          } else if (!this.options.keepNullNodes && (val == null)) {
            lastChild = this.dummy();
          } else if (!this.options.separateArrayItems && Array.isArray(val)) {
            for (k = 0, len1 = val.length; k < len1; k++) {
              item = val[k];
              childNode = {};
              childNode[key] = item;
              lastChild = this.element(childNode);
            }
          } else if (isObject(val)) {
            if (!this.options.ignoreDecorators && this.stringify.convertTextKey && key.indexOf(this.stringify.convertTextKey) === 0) {
              lastChild = this.element(val);
            } else {
              lastChild = this.element(key);
              lastChild.element(val);
            }
          } else {
            lastChild = this.element(key, val);
          }
        }
      } else if (!this.options.keepNullNodes && text === null) {
        lastChild = this.dummy();
      } else {
        if (!this.options.ignoreDecorators && this.stringify.convertTextKey && name.indexOf(this.stringify.convertTextKey) === 0) {
          lastChild = this.text(text);
        } else if (!this.options.ignoreDecorators && this.stringify.convertCDataKey && name.indexOf(this.stringify.convertCDataKey) === 0) {
          lastChild = this.cdata(text);
        } else if (!this.options.ignoreDecorators && this.stringify.convertCommentKey && name.indexOf(this.stringify.convertCommentKey) === 0) {
          lastChild = this.comment(text);
        } else if (!this.options.ignoreDecorators && this.stringify.convertRawKey && name.indexOf(this.stringify.convertRawKey) === 0) {
          lastChild = this.raw(text);
        } else if (!this.options.ignoreDecorators && this.stringify.convertPIKey && name.indexOf(this.stringify.convertPIKey) === 0) {
          lastChild = this.instruction(name.substr(this.stringify.convertPIKey.length), text);
        } else {
          lastChild = this.node(name, attributes, text);
        }
      }
      if (lastChild == null) {
        throw new Error("Could not create any elements with: " + name + ". " + this.debugInfo());
      }
      return lastChild;
    };

    XMLNode.prototype.insertBefore = function(name, attributes, text) {
      var child, i, newChild, refChild, removed;
      if (name != null ? name.type : void 0) {
        newChild = name;
        refChild = attributes;
        newChild.setParent(this);
        if (refChild) {
          i = children.indexOf(refChild);
          removed = children.splice(i);
          children.push(newChild);
          Array.prototype.push.apply(children, removed);
        } else {
          children.push(newChild);
        }
        return newChild;
      } else {
        if (this.isRoot) {
          throw new Error("Cannot insert elements at root level. " + this.debugInfo(name));
        }
        i = this.parent.children.indexOf(this);
        removed = this.parent.children.splice(i);
        child = this.parent.element(name, attributes, text);
        Array.prototype.push.apply(this.parent.children, removed);
        return child;
      }
    };

    XMLNode.prototype.insertAfter = function(name, attributes, text) {
      var child, i, removed;
      if (this.isRoot) {
        throw new Error("Cannot insert elements at root level. " + this.debugInfo(name));
      }
      i = this.parent.children.indexOf(this);
      removed = this.parent.children.splice(i + 1);
      child = this.parent.element(name, attributes, text);
      Array.prototype.push.apply(this.parent.children, removed);
      return child;
    };

    XMLNode.prototype.remove = function() {
      var i, ref2;
      if (this.isRoot) {
        throw new Error("Cannot remove the root element. " + this.debugInfo());
      }
      i = this.parent.children.indexOf(this);
      [].splice.apply(this.parent.children, [i, i - i + 1].concat(ref2 = [])), ref2;
      return this.parent;
    };

    XMLNode.prototype.node = function(name, attributes, text) {
      var child, ref2;
      if (name != null) {
        name = getValue(name);
      }
      attributes || (attributes = {});
      attributes = getValue(attributes);
      if (!isObject(attributes)) {
        ref2 = [attributes, text], text = ref2[0], attributes = ref2[1];
      }
      child = new XMLElement(this, name, attributes);
      if (text != null) {
        child.text(text);
      }
      this.children.push(child);
      return child;
    };

    XMLNode.prototype.text = function(value) {
      var child;
      if (isObject(value)) {
        this.element(value);
      }
      child = new XMLText(this, value);
      this.children.push(child);
      return this;
    };

    XMLNode.prototype.cdata = function(value) {
      var child;
      child = new XMLCData(this, value);
      this.children.push(child);
      return this;
    };

    XMLNode.prototype.comment = function(value) {
      var child;
      child = new XMLComment(this, value);
      this.children.push(child);
      return this;
    };

    XMLNode.prototype.commentBefore = function(value) {
      var child, i, removed;
      i = this.parent.children.indexOf(this);
      removed = this.parent.children.splice(i);
      child = this.parent.comment(value);
      Array.prototype.push.apply(this.parent.children, removed);
      return this;
    };

    XMLNode.prototype.commentAfter = function(value) {
      var child, i, removed;
      i = this.parent.children.indexOf(this);
      removed = this.parent.children.splice(i + 1);
      child = this.parent.comment(value);
      Array.prototype.push.apply(this.parent.children, removed);
      return this;
    };

    XMLNode.prototype.raw = function(value) {
      var child;
      child = new XMLRaw(this, value);
      this.children.push(child);
      return this;
    };

    XMLNode.prototype.dummy = function() {
      var child;
      child = new XMLDummy(this);
      return child;
    };

    XMLNode.prototype.instruction = function(target, value) {
      var insTarget, insValue, instruction, j, len;
      if (target != null) {
        target = getValue(target);
      }
      if (value != null) {
        value = getValue(value);
      }
      if (Array.isArray(target)) {
        for (j = 0, len = target.length; j < len; j++) {
          insTarget = target[j];
          this.instruction(insTarget);
        }
      } else if (isObject(target)) {
        for (insTarget in target) {
          if (!hasProp.call(target, insTarget)) continue;
          insValue = target[insTarget];
          this.instruction(insTarget, insValue);
        }
      } else {
        if (isFunction(value)) {
          value = value.apply();
        }
        instruction = new XMLProcessingInstruction(this, target, value);
        this.children.push(instruction);
      }
      return this;
    };

    XMLNode.prototype.instructionBefore = function(target, value) {
      var child, i, removed;
      i = this.parent.children.indexOf(this);
      removed = this.parent.children.splice(i);
      child = this.parent.instruction(target, value);
      Array.prototype.push.apply(this.parent.children, removed);
      return this;
    };

    XMLNode.prototype.instructionAfter = function(target, value) {
      var child, i, removed;
      i = this.parent.children.indexOf(this);
      removed = this.parent.children.splice(i + 1);
      child = this.parent.instruction(target, value);
      Array.prototype.push.apply(this.parent.children, removed);
      return this;
    };

    XMLNode.prototype.declaration = function(version, encoding, standalone) {
      var doc, xmldec;
      doc = this.document();
      xmldec = new XMLDeclaration(doc, version, encoding, standalone);
      if (doc.children.length === 0) {
        doc.children.unshift(xmldec);
      } else if (doc.children[0].type === NodeType.Declaration) {
        doc.children[0] = xmldec;
      } else {
        doc.children.unshift(xmldec);
      }
      return doc.root() || doc;
    };

    XMLNode.prototype.dtd = function(pubID, sysID) {
      var child, doc, doctype, i, j, k, len, len1, ref2, ref3;
      doc = this.document();
      doctype = new XMLDocType(doc, pubID, sysID);
      ref2 = doc.children;
      for (i = j = 0, len = ref2.length; j < len; i = ++j) {
        child = ref2[i];
        if (child.type === NodeType.DocType) {
          doc.children[i] = doctype;
          return doctype;
        }
      }
      ref3 = doc.children;
      for (i = k = 0, len1 = ref3.length; k < len1; i = ++k) {
        child = ref3[i];
        if (child.isRoot) {
          doc.children.splice(i, 0, doctype);
          return doctype;
        }
      }
      doc.children.push(doctype);
      return doctype;
    };

    XMLNode.prototype.up = function() {
      if (this.isRoot) {
        throw new Error("The root node has no parent. Use doc() if you need to get the document object.");
      }
      return this.parent;
    };

    XMLNode.prototype.root = function() {
      var node;
      node = this;
      while (node) {
        if (node.type === NodeType.Document) {
          return node.rootObject;
        } else if (node.isRoot) {
          return node;
        } else {
          node = node.parent;
        }
      }
    };

    XMLNode.prototype.document = function() {
      var node;
      node = this;
      while (node) {
        if (node.type === NodeType.Document) {
          return node;
        } else {
          node = node.parent;
        }
      }
    };

    XMLNode.prototype.end = function(options) {
      return this.document().end(options);
    };

    XMLNode.prototype.prev = function() {
      var i;
      i = this.parent.children.indexOf(this);
      if (i < 1) {
        throw new Error("Already at the first node. " + this.debugInfo());
      }
      return this.parent.children[i - 1];
    };

    XMLNode.prototype.next = function() {
      var i;
      i = this.parent.children.indexOf(this);
      if (i === -1 || i === this.parent.children.length - 1) {
        throw new Error("Already at the last node. " + this.debugInfo());
      }
      return this.parent.children[i + 1];
    };

    XMLNode.prototype.importDocument = function(doc) {
      var clonedRoot;
      clonedRoot = doc.root().clone();
      clonedRoot.parent = this;
      clonedRoot.isRoot = false;
      this.children.push(clonedRoot);
      return this;
    };

    XMLNode.prototype.debugInfo = function(name) {
      var ref2, ref3;
      name = name || this.name;
      if ((name == null) && !((ref2 = this.parent) != null ? ref2.name : void 0)) {
        return "";
      } else if (name == null) {
        return "parent: <" + this.parent.name + ">";
      } else if (!((ref3 = this.parent) != null ? ref3.name : void 0)) {
        return "node: <" + name + ">";
      } else {
        return "node: <" + name + ">, parent: <" + this.parent.name + ">";
      }
    };

    XMLNode.prototype.ele = function(name, attributes, text) {
      return this.element(name, attributes, text);
    };

    XMLNode.prototype.nod = function(name, attributes, text) {
      return this.node(name, attributes, text);
    };

    XMLNode.prototype.txt = function(value) {
      return this.text(value);
    };

    XMLNode.prototype.dat = function(value) {
      return this.cdata(value);
    };

    XMLNode.prototype.com = function(value) {
      return this.comment(value);
    };

    XMLNode.prototype.ins = function(target, value) {
      return this.instruction(target, value);
    };

    XMLNode.prototype.doc = function() {
      return this.document();
    };

    XMLNode.prototype.dec = function(version, encoding, standalone) {
      return this.declaration(version, encoding, standalone);
    };

    XMLNode.prototype.e = function(name, attributes, text) {
      return this.element(name, attributes, text);
    };

    XMLNode.prototype.n = function(name, attributes, text) {
      return this.node(name, attributes, text);
    };

    XMLNode.prototype.t = function(value) {
      return this.text(value);
    };

    XMLNode.prototype.d = function(value) {
      return this.cdata(value);
    };

    XMLNode.prototype.c = function(value) {
      return this.comment(value);
    };

    XMLNode.prototype.r = function(value) {
      return this.raw(value);
    };

    XMLNode.prototype.i = function(target, value) {
      return this.instruction(target, value);
    };

    XMLNode.prototype.u = function() {
      return this.up();
    };

    XMLNode.prototype.importXMLBuilder = function(doc) {
      return this.importDocument(doc);
    };

    XMLNode.prototype.replaceChild = function(newChild, oldChild) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.removeChild = function(oldChild) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.appendChild = function(newChild) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.hasChildNodes = function() {
      return this.children.length !== 0;
    };

    XMLNode.prototype.cloneNode = function(deep) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.normalize = function() {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.isSupported = function(feature, version) {
      return true;
    };

    XMLNode.prototype.hasAttributes = function() {
      return this.attribs.length !== 0;
    };

    XMLNode.prototype.compareDocumentPosition = function(other) {
      var ref, res;
      ref = this;
      if (ref === other) {
        return 0;
      } else if (this.document() !== other.document()) {
        res = DocumentPosition.Disconnected | DocumentPosition.ImplementationSpecific;
        if (Math.random() < 0.5) {
          res |= DocumentPosition.Preceding;
        } else {
          res |= DocumentPosition.Following;
        }
        return res;
      } else if (ref.isAncestor(other)) {
        return DocumentPosition.Contains | DocumentPosition.Preceding;
      } else if (ref.isDescendant(other)) {
        return DocumentPosition.Contains | DocumentPosition.Following;
      } else if (ref.isPreceding(other)) {
        return DocumentPosition.Preceding;
      } else {
        return DocumentPosition.Following;
      }
    };

    XMLNode.prototype.isSameNode = function(other) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.lookupPrefix = function(namespaceURI) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.isDefaultNamespace = function(namespaceURI) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.lookupNamespaceURI = function(prefix) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.isEqualNode = function(node) {
      var i, j, ref2;
      if (node.nodeType !== this.nodeType) {
        return false;
      }
      if (node.children.length !== this.children.length) {
        return false;
      }
      for (i = j = 0, ref2 = this.children.length - 1; 0 <= ref2 ? j <= ref2 : j >= ref2; i = 0 <= ref2 ? ++j : --j) {
        if (!this.children[i].isEqualNode(node.children[i])) {
          return false;
        }
      }
      return true;
    };

    XMLNode.prototype.getFeature = function(feature, version) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.setUserData = function(key, data, handler) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.getUserData = function(key) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLNode.prototype.contains = function(other) {
      if (!other) {
        return false;
      }
      return other === this || this.isDescendant(other);
    };

    XMLNode.prototype.isDescendant = function(node) {
      var child, isDescendantChild, j, len, ref2;
      ref2 = this.children;
      for (j = 0, len = ref2.length; j < len; j++) {
        child = ref2[j];
        if (node === child) {
          return true;
        }
        isDescendantChild = child.isDescendant(node);
        if (isDescendantChild) {
          return true;
        }
      }
      return false;
    };

    XMLNode.prototype.isAncestor = function(node) {
      return node.isDescendant(this);
    };

    XMLNode.prototype.isPreceding = function(node) {
      var nodePos, thisPos;
      nodePos = this.treePosition(node);
      thisPos = this.treePosition(this);
      if (nodePos === -1 || thisPos === -1) {
        return false;
      } else {
        return nodePos < thisPos;
      }
    };

    XMLNode.prototype.isFollowing = function(node) {
      var nodePos, thisPos;
      nodePos = this.treePosition(node);
      thisPos = this.treePosition(this);
      if (nodePos === -1 || thisPos === -1) {
        return false;
      } else {
        return nodePos > thisPos;
      }
    };

    XMLNode.prototype.treePosition = function(node) {
      var found, pos;
      pos = 0;
      found = false;
      this.foreachTreeNode(this.document(), function(childNode) {
        pos++;
        if (!found && childNode === node) {
          return found = true;
        }
      });
      if (found) {
        return pos;
      } else {
        return -1;
      }
    };

    XMLNode.prototype.foreachTreeNode = function(node, func) {
      var child, j, len, ref2, res;
      node || (node = this.document());
      ref2 = node.children;
      for (j = 0, len = ref2.length; j < len; j++) {
        child = ref2[j];
        if (res = func(child)) {
          return res;
        } else {
          res = this.foreachTreeNode(child, func);
          if (res) {
            return res;
          }
        }
      }
    };

    return XMLNode;

  })();

}).call(this);


/***/ }),
/* 31 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLAttribute, XMLElement, XMLNamedNodeMap, XMLNode, getValue, isFunction, isObject, ref,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  ref = __webpack_require__(24), isObject = ref.isObject, isFunction = ref.isFunction, getValue = ref.getValue;

  XMLNode = __webpack_require__(30);

  NodeType = __webpack_require__(32);

  XMLAttribute = __webpack_require__(33);

  XMLNamedNodeMap = __webpack_require__(34);

  module.exports = XMLElement = (function(superClass) {
    extend(XMLElement, superClass);

    function XMLElement(parent, name, attributes) {
      var child, j, len, ref1;
      XMLElement.__super__.constructor.call(this, parent);
      if (name == null) {
        throw new Error("Missing element name. " + this.debugInfo());
      }
      this.name = this.stringify.name(name);
      this.type = NodeType.Element;
      this.attribs = {};
      this.schemaTypeInfo = null;
      if (attributes != null) {
        this.attribute(attributes);
      }
      if (parent.type === NodeType.Document) {
        this.isRoot = true;
        this.documentObject = parent;
        parent.rootObject = this;
        if (parent.children) {
          ref1 = parent.children;
          for (j = 0, len = ref1.length; j < len; j++) {
            child = ref1[j];
            if (child.type === NodeType.DocType) {
              child.name = this.name;
              break;
            }
          }
        }
      }
    }

    Object.defineProperty(XMLElement.prototype, 'tagName', {
      get: function() {
        return this.name;
      }
    });

    Object.defineProperty(XMLElement.prototype, 'namespaceURI', {
      get: function() {
        return '';
      }
    });

    Object.defineProperty(XMLElement.prototype, 'prefix', {
      get: function() {
        return '';
      }
    });

    Object.defineProperty(XMLElement.prototype, 'localName', {
      get: function() {
        return this.name;
      }
    });

    Object.defineProperty(XMLElement.prototype, 'id', {
      get: function() {
        throw new Error("This DOM method is not implemented." + this.debugInfo());
      }
    });

    Object.defineProperty(XMLElement.prototype, 'className', {
      get: function() {
        throw new Error("This DOM method is not implemented." + this.debugInfo());
      }
    });

    Object.defineProperty(XMLElement.prototype, 'classList', {
      get: function() {
        throw new Error("This DOM method is not implemented." + this.debugInfo());
      }
    });

    Object.defineProperty(XMLElement.prototype, 'attributes', {
      get: function() {
        if (!this.attributeMap || !this.attributeMap.nodes) {
          this.attributeMap = new XMLNamedNodeMap(this.attribs);
        }
        return this.attributeMap;
      }
    });

    XMLElement.prototype.clone = function() {
      var att, attName, clonedSelf, ref1;
      clonedSelf = Object.create(this);
      if (clonedSelf.isRoot) {
        clonedSelf.documentObject = null;
      }
      clonedSelf.attribs = {};
      ref1 = this.attribs;
      for (attName in ref1) {
        if (!hasProp.call(ref1, attName)) continue;
        att = ref1[attName];
        clonedSelf.attribs[attName] = att.clone();
      }
      clonedSelf.children = [];
      this.children.forEach(function(child) {
        var clonedChild;
        clonedChild = child.clone();
        clonedChild.parent = clonedSelf;
        return clonedSelf.children.push(clonedChild);
      });
      return clonedSelf;
    };

    XMLElement.prototype.attribute = function(name, value) {
      var attName, attValue;
      if (name != null) {
        name = getValue(name);
      }
      if (isObject(name)) {
        for (attName in name) {
          if (!hasProp.call(name, attName)) continue;
          attValue = name[attName];
          this.attribute(attName, attValue);
        }
      } else {
        if (isFunction(value)) {
          value = value.apply();
        }
        if (this.options.keepNullAttributes && (value == null)) {
          this.attribs[name] = new XMLAttribute(this, name, "");
        } else if (value != null) {
          this.attribs[name] = new XMLAttribute(this, name, value);
        }
      }
      return this;
    };

    XMLElement.prototype.removeAttribute = function(name) {
      var attName, j, len;
      if (name == null) {
        throw new Error("Missing attribute name. " + this.debugInfo());
      }
      name = getValue(name);
      if (Array.isArray(name)) {
        for (j = 0, len = name.length; j < len; j++) {
          attName = name[j];
          delete this.attribs[attName];
        }
      } else {
        delete this.attribs[name];
      }
      return this;
    };

    XMLElement.prototype.toString = function(options) {
      return this.options.writer.element(this, this.options.writer.filterOptions(options));
    };

    XMLElement.prototype.att = function(name, value) {
      return this.attribute(name, value);
    };

    XMLElement.prototype.a = function(name, value) {
      return this.attribute(name, value);
    };

    XMLElement.prototype.getAttribute = function(name) {
      if (this.attribs.hasOwnProperty(name)) {
        return this.attribs[name].value;
      } else {
        return null;
      }
    };

    XMLElement.prototype.setAttribute = function(name, value) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.getAttributeNode = function(name) {
      if (this.attribs.hasOwnProperty(name)) {
        return this.attribs[name];
      } else {
        return null;
      }
    };

    XMLElement.prototype.setAttributeNode = function(newAttr) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.removeAttributeNode = function(oldAttr) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.getElementsByTagName = function(name) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.getAttributeNS = function(namespaceURI, localName) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.setAttributeNS = function(namespaceURI, qualifiedName, value) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.removeAttributeNS = function(namespaceURI, localName) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.getAttributeNodeNS = function(namespaceURI, localName) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.setAttributeNodeNS = function(newAttr) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.getElementsByTagNameNS = function(namespaceURI, localName) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.hasAttribute = function(name) {
      return this.attribs.hasOwnProperty(name);
    };

    XMLElement.prototype.hasAttributeNS = function(namespaceURI, localName) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.setIdAttribute = function(name, isId) {
      if (this.attribs.hasOwnProperty(name)) {
        return this.attribs[name].isId;
      } else {
        return isId;
      }
    };

    XMLElement.prototype.setIdAttributeNS = function(namespaceURI, localName, isId) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.setIdAttributeNode = function(idAttr, isId) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.getElementsByTagName = function(tagname) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.getElementsByTagNameNS = function(namespaceURI, localName) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.getElementsByClassName = function(classNames) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLElement.prototype.isEqualNode = function(node) {
      var i, j, ref1;
      if (!XMLElement.__super__.isEqualNode.apply(this, arguments).isEqualNode(node)) {
        return false;
      }
      if (node.namespaceURI !== this.namespaceURI) {
        return false;
      }
      if (node.prefix !== this.prefix) {
        return false;
      }
      if (node.localName !== this.localName) {
        return false;
      }
      if (node.attribs.length !== this.attribs.length) {
        return false;
      }
      for (i = j = 0, ref1 = this.attribs.length - 1; 0 <= ref1 ? j <= ref1 : j >= ref1; i = 0 <= ref1 ? ++j : --j) {
        if (!this.attribs[i].isEqualNode(node.attribs[i])) {
          return false;
        }
      }
      return true;
    };

    return XMLElement;

  })(XMLNode);

}).call(this);


/***/ }),
/* 32 */
/***/ (function(module) {

// Generated by CoffeeScript 1.12.7
(function() {
  module.exports = {
    Element: 1,
    Attribute: 2,
    Text: 3,
    CData: 4,
    EntityReference: 5,
    EntityDeclaration: 6,
    ProcessingInstruction: 7,
    Comment: 8,
    Document: 9,
    DocType: 10,
    DocumentFragment: 11,
    NotationDeclaration: 12,
    Declaration: 201,
    Raw: 202,
    AttributeDeclaration: 203,
    ElementDeclaration: 204,
    Dummy: 205
  };

}).call(this);


/***/ }),
/* 33 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLAttribute, XMLNode;

  NodeType = __webpack_require__(32);

  XMLNode = __webpack_require__(30);

  module.exports = XMLAttribute = (function() {
    function XMLAttribute(parent, name, value) {
      this.parent = parent;
      if (this.parent) {
        this.options = this.parent.options;
        this.stringify = this.parent.stringify;
      }
      if (name == null) {
        throw new Error("Missing attribute name. " + this.debugInfo(name));
      }
      this.name = this.stringify.name(name);
      this.value = this.stringify.attValue(value);
      this.type = NodeType.Attribute;
      this.isId = false;
      this.schemaTypeInfo = null;
    }

    Object.defineProperty(XMLAttribute.prototype, 'nodeType', {
      get: function() {
        return this.type;
      }
    });

    Object.defineProperty(XMLAttribute.prototype, 'ownerElement', {
      get: function() {
        return this.parent;
      }
    });

    Object.defineProperty(XMLAttribute.prototype, 'textContent', {
      get: function() {
        return this.value;
      },
      set: function(value) {
        return this.value = value || '';
      }
    });

    Object.defineProperty(XMLAttribute.prototype, 'namespaceURI', {
      get: function() {
        return '';
      }
    });

    Object.defineProperty(XMLAttribute.prototype, 'prefix', {
      get: function() {
        return '';
      }
    });

    Object.defineProperty(XMLAttribute.prototype, 'localName', {
      get: function() {
        return this.name;
      }
    });

    Object.defineProperty(XMLAttribute.prototype, 'specified', {
      get: function() {
        return true;
      }
    });

    XMLAttribute.prototype.clone = function() {
      return Object.create(this);
    };

    XMLAttribute.prototype.toString = function(options) {
      return this.options.writer.attribute(this, this.options.writer.filterOptions(options));
    };

    XMLAttribute.prototype.debugInfo = function(name) {
      name = name || this.name;
      if (name == null) {
        return "parent: <" + this.parent.name + ">";
      } else {
        return "attribute: {" + name + "}, parent: <" + this.parent.name + ">";
      }
    };

    XMLAttribute.prototype.isEqualNode = function(node) {
      if (node.namespaceURI !== this.namespaceURI) {
        return false;
      }
      if (node.prefix !== this.prefix) {
        return false;
      }
      if (node.localName !== this.localName) {
        return false;
      }
      if (node.value !== this.value) {
        return false;
      }
      return true;
    };

    return XMLAttribute;

  })();

}).call(this);


/***/ }),
/* 34 */
/***/ (function(module) {

// Generated by CoffeeScript 1.12.7
(function() {
  var XMLNamedNodeMap;

  module.exports = XMLNamedNodeMap = (function() {
    function XMLNamedNodeMap(nodes) {
      this.nodes = nodes;
    }

    Object.defineProperty(XMLNamedNodeMap.prototype, 'length', {
      get: function() {
        return Object.keys(this.nodes).length || 0;
      }
    });

    XMLNamedNodeMap.prototype.clone = function() {
      return this.nodes = null;
    };

    XMLNamedNodeMap.prototype.getNamedItem = function(name) {
      return this.nodes[name];
    };

    XMLNamedNodeMap.prototype.setNamedItem = function(node) {
      var oldNode;
      oldNode = this.nodes[node.nodeName];
      this.nodes[node.nodeName] = node;
      return oldNode || null;
    };

    XMLNamedNodeMap.prototype.removeNamedItem = function(name) {
      var oldNode;
      oldNode = this.nodes[name];
      delete this.nodes[name];
      return oldNode || null;
    };

    XMLNamedNodeMap.prototype.item = function(index) {
      return this.nodes[Object.keys(this.nodes)[index]] || null;
    };

    XMLNamedNodeMap.prototype.getNamedItemNS = function(namespaceURI, localName) {
      throw new Error("This DOM method is not implemented.");
    };

    XMLNamedNodeMap.prototype.setNamedItemNS = function(node) {
      throw new Error("This DOM method is not implemented.");
    };

    XMLNamedNodeMap.prototype.removeNamedItemNS = function(namespaceURI, localName) {
      throw new Error("This DOM method is not implemented.");
    };

    return XMLNamedNodeMap;

  })();

}).call(this);


/***/ }),
/* 35 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLCData, XMLCharacterData,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  NodeType = __webpack_require__(32);

  XMLCharacterData = __webpack_require__(36);

  module.exports = XMLCData = (function(superClass) {
    extend(XMLCData, superClass);

    function XMLCData(parent, text) {
      XMLCData.__super__.constructor.call(this, parent);
      if (text == null) {
        throw new Error("Missing CDATA text. " + this.debugInfo());
      }
      this.name = "#cdata-section";
      this.type = NodeType.CData;
      this.value = this.stringify.cdata(text);
    }

    XMLCData.prototype.clone = function() {
      return Object.create(this);
    };

    XMLCData.prototype.toString = function(options) {
      return this.options.writer.cdata(this, this.options.writer.filterOptions(options));
    };

    return XMLCData;

  })(XMLCharacterData);

}).call(this);


/***/ }),
/* 36 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var XMLCharacterData, XMLNode,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  XMLNode = __webpack_require__(30);

  module.exports = XMLCharacterData = (function(superClass) {
    extend(XMLCharacterData, superClass);

    function XMLCharacterData(parent) {
      XMLCharacterData.__super__.constructor.call(this, parent);
      this.value = '';
    }

    Object.defineProperty(XMLCharacterData.prototype, 'data', {
      get: function() {
        return this.value;
      },
      set: function(value) {
        return this.value = value || '';
      }
    });

    Object.defineProperty(XMLCharacterData.prototype, 'length', {
      get: function() {
        return this.value.length;
      }
    });

    Object.defineProperty(XMLCharacterData.prototype, 'textContent', {
      get: function() {
        return this.value;
      },
      set: function(value) {
        return this.value = value || '';
      }
    });

    XMLCharacterData.prototype.clone = function() {
      return Object.create(this);
    };

    XMLCharacterData.prototype.substringData = function(offset, count) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLCharacterData.prototype.appendData = function(arg) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLCharacterData.prototype.insertData = function(offset, arg) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLCharacterData.prototype.deleteData = function(offset, count) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLCharacterData.prototype.replaceData = function(offset, count, arg) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLCharacterData.prototype.isEqualNode = function(node) {
      if (!XMLCharacterData.__super__.isEqualNode.apply(this, arguments).isEqualNode(node)) {
        return false;
      }
      if (node.data !== this.data) {
        return false;
      }
      return true;
    };

    return XMLCharacterData;

  })(XMLNode);

}).call(this);


/***/ }),
/* 37 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLCharacterData, XMLComment,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  NodeType = __webpack_require__(32);

  XMLCharacterData = __webpack_require__(36);

  module.exports = XMLComment = (function(superClass) {
    extend(XMLComment, superClass);

    function XMLComment(parent, text) {
      XMLComment.__super__.constructor.call(this, parent);
      if (text == null) {
        throw new Error("Missing comment text. " + this.debugInfo());
      }
      this.name = "#comment";
      this.type = NodeType.Comment;
      this.value = this.stringify.comment(text);
    }

    XMLComment.prototype.clone = function() {
      return Object.create(this);
    };

    XMLComment.prototype.toString = function(options) {
      return this.options.writer.comment(this, this.options.writer.filterOptions(options));
    };

    return XMLComment;

  })(XMLCharacterData);

}).call(this);


/***/ }),
/* 38 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLDeclaration, XMLNode, isObject,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  isObject = (__webpack_require__(24).isObject);

  XMLNode = __webpack_require__(30);

  NodeType = __webpack_require__(32);

  module.exports = XMLDeclaration = (function(superClass) {
    extend(XMLDeclaration, superClass);

    function XMLDeclaration(parent, version, encoding, standalone) {
      var ref;
      XMLDeclaration.__super__.constructor.call(this, parent);
      if (isObject(version)) {
        ref = version, version = ref.version, encoding = ref.encoding, standalone = ref.standalone;
      }
      if (!version) {
        version = '1.0';
      }
      this.type = NodeType.Declaration;
      this.version = this.stringify.xmlVersion(version);
      if (encoding != null) {
        this.encoding = this.stringify.xmlEncoding(encoding);
      }
      if (standalone != null) {
        this.standalone = this.stringify.xmlStandalone(standalone);
      }
    }

    XMLDeclaration.prototype.toString = function(options) {
      return this.options.writer.declaration(this, this.options.writer.filterOptions(options));
    };

    return XMLDeclaration;

  })(XMLNode);

}).call(this);


/***/ }),
/* 39 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLDTDAttList, XMLDTDElement, XMLDTDEntity, XMLDTDNotation, XMLDocType, XMLNamedNodeMap, XMLNode, isObject,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  isObject = (__webpack_require__(24).isObject);

  XMLNode = __webpack_require__(30);

  NodeType = __webpack_require__(32);

  XMLDTDAttList = __webpack_require__(40);

  XMLDTDEntity = __webpack_require__(41);

  XMLDTDElement = __webpack_require__(42);

  XMLDTDNotation = __webpack_require__(43);

  XMLNamedNodeMap = __webpack_require__(34);

  module.exports = XMLDocType = (function(superClass) {
    extend(XMLDocType, superClass);

    function XMLDocType(parent, pubID, sysID) {
      var child, i, len, ref, ref1, ref2;
      XMLDocType.__super__.constructor.call(this, parent);
      this.type = NodeType.DocType;
      if (parent.children) {
        ref = parent.children;
        for (i = 0, len = ref.length; i < len; i++) {
          child = ref[i];
          if (child.type === NodeType.Element) {
            this.name = child.name;
            break;
          }
        }
      }
      this.documentObject = parent;
      if (isObject(pubID)) {
        ref1 = pubID, pubID = ref1.pubID, sysID = ref1.sysID;
      }
      if (sysID == null) {
        ref2 = [pubID, sysID], sysID = ref2[0], pubID = ref2[1];
      }
      if (pubID != null) {
        this.pubID = this.stringify.dtdPubID(pubID);
      }
      if (sysID != null) {
        this.sysID = this.stringify.dtdSysID(sysID);
      }
    }

    Object.defineProperty(XMLDocType.prototype, 'entities', {
      get: function() {
        var child, i, len, nodes, ref;
        nodes = {};
        ref = this.children;
        for (i = 0, len = ref.length; i < len; i++) {
          child = ref[i];
          if ((child.type === NodeType.EntityDeclaration) && !child.pe) {
            nodes[child.name] = child;
          }
        }
        return new XMLNamedNodeMap(nodes);
      }
    });

    Object.defineProperty(XMLDocType.prototype, 'notations', {
      get: function() {
        var child, i, len, nodes, ref;
        nodes = {};
        ref = this.children;
        for (i = 0, len = ref.length; i < len; i++) {
          child = ref[i];
          if (child.type === NodeType.NotationDeclaration) {
            nodes[child.name] = child;
          }
        }
        return new XMLNamedNodeMap(nodes);
      }
    });

    Object.defineProperty(XMLDocType.prototype, 'publicId', {
      get: function() {
        return this.pubID;
      }
    });

    Object.defineProperty(XMLDocType.prototype, 'systemId', {
      get: function() {
        return this.sysID;
      }
    });

    Object.defineProperty(XMLDocType.prototype, 'internalSubset', {
      get: function() {
        throw new Error("This DOM method is not implemented." + this.debugInfo());
      }
    });

    XMLDocType.prototype.element = function(name, value) {
      var child;
      child = new XMLDTDElement(this, name, value);
      this.children.push(child);
      return this;
    };

    XMLDocType.prototype.attList = function(elementName, attributeName, attributeType, defaultValueType, defaultValue) {
      var child;
      child = new XMLDTDAttList(this, elementName, attributeName, attributeType, defaultValueType, defaultValue);
      this.children.push(child);
      return this;
    };

    XMLDocType.prototype.entity = function(name, value) {
      var child;
      child = new XMLDTDEntity(this, false, name, value);
      this.children.push(child);
      return this;
    };

    XMLDocType.prototype.pEntity = function(name, value) {
      var child;
      child = new XMLDTDEntity(this, true, name, value);
      this.children.push(child);
      return this;
    };

    XMLDocType.prototype.notation = function(name, value) {
      var child;
      child = new XMLDTDNotation(this, name, value);
      this.children.push(child);
      return this;
    };

    XMLDocType.prototype.toString = function(options) {
      return this.options.writer.docType(this, this.options.writer.filterOptions(options));
    };

    XMLDocType.prototype.ele = function(name, value) {
      return this.element(name, value);
    };

    XMLDocType.prototype.att = function(elementName, attributeName, attributeType, defaultValueType, defaultValue) {
      return this.attList(elementName, attributeName, attributeType, defaultValueType, defaultValue);
    };

    XMLDocType.prototype.ent = function(name, value) {
      return this.entity(name, value);
    };

    XMLDocType.prototype.pent = function(name, value) {
      return this.pEntity(name, value);
    };

    XMLDocType.prototype.not = function(name, value) {
      return this.notation(name, value);
    };

    XMLDocType.prototype.up = function() {
      return this.root() || this.documentObject;
    };

    XMLDocType.prototype.isEqualNode = function(node) {
      if (!XMLDocType.__super__.isEqualNode.apply(this, arguments).isEqualNode(node)) {
        return false;
      }
      if (node.name !== this.name) {
        return false;
      }
      if (node.publicId !== this.publicId) {
        return false;
      }
      if (node.systemId !== this.systemId) {
        return false;
      }
      return true;
    };

    return XMLDocType;

  })(XMLNode);

}).call(this);


/***/ }),
/* 40 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLDTDAttList, XMLNode,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  XMLNode = __webpack_require__(30);

  NodeType = __webpack_require__(32);

  module.exports = XMLDTDAttList = (function(superClass) {
    extend(XMLDTDAttList, superClass);

    function XMLDTDAttList(parent, elementName, attributeName, attributeType, defaultValueType, defaultValue) {
      XMLDTDAttList.__super__.constructor.call(this, parent);
      if (elementName == null) {
        throw new Error("Missing DTD element name. " + this.debugInfo());
      }
      if (attributeName == null) {
        throw new Error("Missing DTD attribute name. " + this.debugInfo(elementName));
      }
      if (!attributeType) {
        throw new Error("Missing DTD attribute type. " + this.debugInfo(elementName));
      }
      if (!defaultValueType) {
        throw new Error("Missing DTD attribute default. " + this.debugInfo(elementName));
      }
      if (defaultValueType.indexOf('#') !== 0) {
        defaultValueType = '#' + defaultValueType;
      }
      if (!defaultValueType.match(/^(#REQUIRED|#IMPLIED|#FIXED|#DEFAULT)$/)) {
        throw new Error("Invalid default value type; expected: #REQUIRED, #IMPLIED, #FIXED or #DEFAULT. " + this.debugInfo(elementName));
      }
      if (defaultValue && !defaultValueType.match(/^(#FIXED|#DEFAULT)$/)) {
        throw new Error("Default value only applies to #FIXED or #DEFAULT. " + this.debugInfo(elementName));
      }
      this.elementName = this.stringify.name(elementName);
      this.type = NodeType.AttributeDeclaration;
      this.attributeName = this.stringify.name(attributeName);
      this.attributeType = this.stringify.dtdAttType(attributeType);
      if (defaultValue) {
        this.defaultValue = this.stringify.dtdAttDefault(defaultValue);
      }
      this.defaultValueType = defaultValueType;
    }

    XMLDTDAttList.prototype.toString = function(options) {
      return this.options.writer.dtdAttList(this, this.options.writer.filterOptions(options));
    };

    return XMLDTDAttList;

  })(XMLNode);

}).call(this);


/***/ }),
/* 41 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLDTDEntity, XMLNode, isObject,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  isObject = (__webpack_require__(24).isObject);

  XMLNode = __webpack_require__(30);

  NodeType = __webpack_require__(32);

  module.exports = XMLDTDEntity = (function(superClass) {
    extend(XMLDTDEntity, superClass);

    function XMLDTDEntity(parent, pe, name, value) {
      XMLDTDEntity.__super__.constructor.call(this, parent);
      if (name == null) {
        throw new Error("Missing DTD entity name. " + this.debugInfo(name));
      }
      if (value == null) {
        throw new Error("Missing DTD entity value. " + this.debugInfo(name));
      }
      this.pe = !!pe;
      this.name = this.stringify.name(name);
      this.type = NodeType.EntityDeclaration;
      if (!isObject(value)) {
        this.value = this.stringify.dtdEntityValue(value);
        this.internal = true;
      } else {
        if (!value.pubID && !value.sysID) {
          throw new Error("Public and/or system identifiers are required for an external entity. " + this.debugInfo(name));
        }
        if (value.pubID && !value.sysID) {
          throw new Error("System identifier is required for a public external entity. " + this.debugInfo(name));
        }
        this.internal = false;
        if (value.pubID != null) {
          this.pubID = this.stringify.dtdPubID(value.pubID);
        }
        if (value.sysID != null) {
          this.sysID = this.stringify.dtdSysID(value.sysID);
        }
        if (value.nData != null) {
          this.nData = this.stringify.dtdNData(value.nData);
        }
        if (this.pe && this.nData) {
          throw new Error("Notation declaration is not allowed in a parameter entity. " + this.debugInfo(name));
        }
      }
    }

    Object.defineProperty(XMLDTDEntity.prototype, 'publicId', {
      get: function() {
        return this.pubID;
      }
    });

    Object.defineProperty(XMLDTDEntity.prototype, 'systemId', {
      get: function() {
        return this.sysID;
      }
    });

    Object.defineProperty(XMLDTDEntity.prototype, 'notationName', {
      get: function() {
        return this.nData || null;
      }
    });

    Object.defineProperty(XMLDTDEntity.prototype, 'inputEncoding', {
      get: function() {
        return null;
      }
    });

    Object.defineProperty(XMLDTDEntity.prototype, 'xmlEncoding', {
      get: function() {
        return null;
      }
    });

    Object.defineProperty(XMLDTDEntity.prototype, 'xmlVersion', {
      get: function() {
        return null;
      }
    });

    XMLDTDEntity.prototype.toString = function(options) {
      return this.options.writer.dtdEntity(this, this.options.writer.filterOptions(options));
    };

    return XMLDTDEntity;

  })(XMLNode);

}).call(this);


/***/ }),
/* 42 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLDTDElement, XMLNode,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  XMLNode = __webpack_require__(30);

  NodeType = __webpack_require__(32);

  module.exports = XMLDTDElement = (function(superClass) {
    extend(XMLDTDElement, superClass);

    function XMLDTDElement(parent, name, value) {
      XMLDTDElement.__super__.constructor.call(this, parent);
      if (name == null) {
        throw new Error("Missing DTD element name. " + this.debugInfo());
      }
      if (!value) {
        value = '(#PCDATA)';
      }
      if (Array.isArray(value)) {
        value = '(' + value.join(',') + ')';
      }
      this.name = this.stringify.name(name);
      this.type = NodeType.ElementDeclaration;
      this.value = this.stringify.dtdElementValue(value);
    }

    XMLDTDElement.prototype.toString = function(options) {
      return this.options.writer.dtdElement(this, this.options.writer.filterOptions(options));
    };

    return XMLDTDElement;

  })(XMLNode);

}).call(this);


/***/ }),
/* 43 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLDTDNotation, XMLNode,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  XMLNode = __webpack_require__(30);

  NodeType = __webpack_require__(32);

  module.exports = XMLDTDNotation = (function(superClass) {
    extend(XMLDTDNotation, superClass);

    function XMLDTDNotation(parent, name, value) {
      XMLDTDNotation.__super__.constructor.call(this, parent);
      if (name == null) {
        throw new Error("Missing DTD notation name. " + this.debugInfo(name));
      }
      if (!value.pubID && !value.sysID) {
        throw new Error("Public or system identifiers are required for an external entity. " + this.debugInfo(name));
      }
      this.name = this.stringify.name(name);
      this.type = NodeType.NotationDeclaration;
      if (value.pubID != null) {
        this.pubID = this.stringify.dtdPubID(value.pubID);
      }
      if (value.sysID != null) {
        this.sysID = this.stringify.dtdSysID(value.sysID);
      }
    }

    Object.defineProperty(XMLDTDNotation.prototype, 'publicId', {
      get: function() {
        return this.pubID;
      }
    });

    Object.defineProperty(XMLDTDNotation.prototype, 'systemId', {
      get: function() {
        return this.sysID;
      }
    });

    XMLDTDNotation.prototype.toString = function(options) {
      return this.options.writer.dtdNotation(this, this.options.writer.filterOptions(options));
    };

    return XMLDTDNotation;

  })(XMLNode);

}).call(this);


/***/ }),
/* 44 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLNode, XMLRaw,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  NodeType = __webpack_require__(32);

  XMLNode = __webpack_require__(30);

  module.exports = XMLRaw = (function(superClass) {
    extend(XMLRaw, superClass);

    function XMLRaw(parent, text) {
      XMLRaw.__super__.constructor.call(this, parent);
      if (text == null) {
        throw new Error("Missing raw text. " + this.debugInfo());
      }
      this.type = NodeType.Raw;
      this.value = this.stringify.raw(text);
    }

    XMLRaw.prototype.clone = function() {
      return Object.create(this);
    };

    XMLRaw.prototype.toString = function(options) {
      return this.options.writer.raw(this, this.options.writer.filterOptions(options));
    };

    return XMLRaw;

  })(XMLNode);

}).call(this);


/***/ }),
/* 45 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLCharacterData, XMLText,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  NodeType = __webpack_require__(32);

  XMLCharacterData = __webpack_require__(36);

  module.exports = XMLText = (function(superClass) {
    extend(XMLText, superClass);

    function XMLText(parent, text) {
      XMLText.__super__.constructor.call(this, parent);
      if (text == null) {
        throw new Error("Missing element text. " + this.debugInfo());
      }
      this.name = "#text";
      this.type = NodeType.Text;
      this.value = this.stringify.text(text);
    }

    Object.defineProperty(XMLText.prototype, 'isElementContentWhitespace', {
      get: function() {
        throw new Error("This DOM method is not implemented." + this.debugInfo());
      }
    });

    Object.defineProperty(XMLText.prototype, 'wholeText', {
      get: function() {
        var next, prev, str;
        str = '';
        prev = this.previousSibling;
        while (prev) {
          str = prev.data + str;
          prev = prev.previousSibling;
        }
        str += this.data;
        next = this.nextSibling;
        while (next) {
          str = str + next.data;
          next = next.nextSibling;
        }
        return str;
      }
    });

    XMLText.prototype.clone = function() {
      return Object.create(this);
    };

    XMLText.prototype.toString = function(options) {
      return this.options.writer.text(this, this.options.writer.filterOptions(options));
    };

    XMLText.prototype.splitText = function(offset) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    XMLText.prototype.replaceWholeText = function(content) {
      throw new Error("This DOM method is not implemented." + this.debugInfo());
    };

    return XMLText;

  })(XMLCharacterData);

}).call(this);


/***/ }),
/* 46 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLCharacterData, XMLProcessingInstruction,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  NodeType = __webpack_require__(32);

  XMLCharacterData = __webpack_require__(36);

  module.exports = XMLProcessingInstruction = (function(superClass) {
    extend(XMLProcessingInstruction, superClass);

    function XMLProcessingInstruction(parent, target, value) {
      XMLProcessingInstruction.__super__.constructor.call(this, parent);
      if (target == null) {
        throw new Error("Missing instruction target. " + this.debugInfo());
      }
      this.type = NodeType.ProcessingInstruction;
      this.target = this.stringify.insTarget(target);
      this.name = this.target;
      if (value) {
        this.value = this.stringify.insValue(value);
      }
    }

    XMLProcessingInstruction.prototype.clone = function() {
      return Object.create(this);
    };

    XMLProcessingInstruction.prototype.toString = function(options) {
      return this.options.writer.processingInstruction(this, this.options.writer.filterOptions(options));
    };

    XMLProcessingInstruction.prototype.isEqualNode = function(node) {
      if (!XMLProcessingInstruction.__super__.isEqualNode.apply(this, arguments).isEqualNode(node)) {
        return false;
      }
      if (node.target !== this.target) {
        return false;
      }
      return true;
    };

    return XMLProcessingInstruction;

  })(XMLCharacterData);

}).call(this);


/***/ }),
/* 47 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, XMLDummy, XMLNode,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  XMLNode = __webpack_require__(30);

  NodeType = __webpack_require__(32);

  module.exports = XMLDummy = (function(superClass) {
    extend(XMLDummy, superClass);

    function XMLDummy(parent) {
      XMLDummy.__super__.constructor.call(this, parent);
      this.type = NodeType.Dummy;
    }

    XMLDummy.prototype.clone = function() {
      return Object.create(this);
    };

    XMLDummy.prototype.toString = function(options) {
      return '';
    };

    return XMLDummy;

  })(XMLNode);

}).call(this);


/***/ }),
/* 48 */
/***/ (function(module) {

// Generated by CoffeeScript 1.12.7
(function() {
  var XMLNodeList;

  module.exports = XMLNodeList = (function() {
    function XMLNodeList(nodes) {
      this.nodes = nodes;
    }

    Object.defineProperty(XMLNodeList.prototype, 'length', {
      get: function() {
        return this.nodes.length || 0;
      }
    });

    XMLNodeList.prototype.clone = function() {
      return this.nodes = null;
    };

    XMLNodeList.prototype.item = function(index) {
      return this.nodes[index] || null;
    };

    return XMLNodeList;

  })();

}).call(this);


/***/ }),
/* 49 */
/***/ (function(module) {

// Generated by CoffeeScript 1.12.7
(function() {
  module.exports = {
    Disconnected: 1,
    Preceding: 2,
    Following: 4,
    Contains: 8,
    ContainedBy: 16,
    ImplementationSpecific: 32
  };

}).call(this);


/***/ }),
/* 50 */
/***/ (function(module) {

// Generated by CoffeeScript 1.12.7
(function() {
  var XMLStringifier,
    bind = function(fn, me){ return function(){ return fn.apply(me, arguments); }; },
    hasProp = {}.hasOwnProperty;

  module.exports = XMLStringifier = (function() {
    function XMLStringifier(options) {
      this.assertLegalName = bind(this.assertLegalName, this);
      this.assertLegalChar = bind(this.assertLegalChar, this);
      var key, ref, value;
      options || (options = {});
      this.options = options;
      if (!this.options.version) {
        this.options.version = '1.0';
      }
      ref = options.stringify || {};
      for (key in ref) {
        if (!hasProp.call(ref, key)) continue;
        value = ref[key];
        this[key] = value;
      }
    }

    XMLStringifier.prototype.name = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return this.assertLegalName('' + val || '');
    };

    XMLStringifier.prototype.text = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return this.assertLegalChar(this.textEscape('' + val || ''));
    };

    XMLStringifier.prototype.cdata = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      val = '' + val || '';
      val = val.replace(']]>', ']]]]><![CDATA[>');
      return this.assertLegalChar(val);
    };

    XMLStringifier.prototype.comment = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      val = '' + val || '';
      if (val.match(/--/)) {
        throw new Error("Comment text cannot contain double-hypen: " + val);
      }
      return this.assertLegalChar(val);
    };

    XMLStringifier.prototype.raw = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return '' + val || '';
    };

    XMLStringifier.prototype.attValue = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return this.assertLegalChar(this.attEscape(val = '' + val || ''));
    };

    XMLStringifier.prototype.insTarget = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return this.assertLegalChar('' + val || '');
    };

    XMLStringifier.prototype.insValue = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      val = '' + val || '';
      if (val.match(/\?>/)) {
        throw new Error("Invalid processing instruction value: " + val);
      }
      return this.assertLegalChar(val);
    };

    XMLStringifier.prototype.xmlVersion = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      val = '' + val || '';
      if (!val.match(/1\.[0-9]+/)) {
        throw new Error("Invalid version number: " + val);
      }
      return val;
    };

    XMLStringifier.prototype.xmlEncoding = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      val = '' + val || '';
      if (!val.match(/^[A-Za-z](?:[A-Za-z0-9._-])*$/)) {
        throw new Error("Invalid encoding: " + val);
      }
      return this.assertLegalChar(val);
    };

    XMLStringifier.prototype.xmlStandalone = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      if (val) {
        return "yes";
      } else {
        return "no";
      }
    };

    XMLStringifier.prototype.dtdPubID = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return this.assertLegalChar('' + val || '');
    };

    XMLStringifier.prototype.dtdSysID = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return this.assertLegalChar('' + val || '');
    };

    XMLStringifier.prototype.dtdElementValue = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return this.assertLegalChar('' + val || '');
    };

    XMLStringifier.prototype.dtdAttType = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return this.assertLegalChar('' + val || '');
    };

    XMLStringifier.prototype.dtdAttDefault = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return this.assertLegalChar('' + val || '');
    };

    XMLStringifier.prototype.dtdEntityValue = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return this.assertLegalChar('' + val || '');
    };

    XMLStringifier.prototype.dtdNData = function(val) {
      if (this.options.noValidation) {
        return val;
      }
      return this.assertLegalChar('' + val || '');
    };

    XMLStringifier.prototype.convertAttKey = '@';

    XMLStringifier.prototype.convertPIKey = '?';

    XMLStringifier.prototype.convertTextKey = '#text';

    XMLStringifier.prototype.convertCDataKey = '#cdata';

    XMLStringifier.prototype.convertCommentKey = '#comment';

    XMLStringifier.prototype.convertRawKey = '#raw';

    XMLStringifier.prototype.assertLegalChar = function(str) {
      var regex, res;
      if (this.options.noValidation) {
        return str;
      }
      regex = '';
      if (this.options.version === '1.0') {
        regex = /[\0-\x08\x0B\f\x0E-\x1F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]/;
        if (res = str.match(regex)) {
          throw new Error("Invalid character in string: " + str + " at index " + res.index);
        }
      } else if (this.options.version === '1.1') {
        regex = /[\0\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]/;
        if (res = str.match(regex)) {
          throw new Error("Invalid character in string: " + str + " at index " + res.index);
        }
      }
      return str;
    };

    XMLStringifier.prototype.assertLegalName = function(str) {
      var regex;
      if (this.options.noValidation) {
        return str;
      }
      this.assertLegalChar(str);
      regex = /^([:A-Z_a-z\xC0-\xD6\xD8-\xF6\xF8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD]|[\uD800-\uDB7F][\uDC00-\uDFFF])([\x2D\.0-:A-Z_a-z\xB7\xC0-\xD6\xD8-\xF6\xF8-\u037D\u037F-\u1FFF\u200C\u200D\u203F\u2040\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD]|[\uD800-\uDB7F][\uDC00-\uDFFF])*$/;
      if (!str.match(regex)) {
        throw new Error("Invalid character in name");
      }
      return str;
    };

    XMLStringifier.prototype.textEscape = function(str) {
      var ampregex;
      if (this.options.noValidation) {
        return str;
      }
      ampregex = this.options.noDoubleEncoding ? /(?!&\S+;)&/g : /&/g;
      return str.replace(ampregex, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#xD;');
    };

    XMLStringifier.prototype.attEscape = function(str) {
      var ampregex;
      if (this.options.noValidation) {
        return str;
      }
      ampregex = this.options.noDoubleEncoding ? /(?!&\S+;)&/g : /&/g;
      return str.replace(ampregex, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/\t/g, '&#x9;').replace(/\n/g, '&#xA;').replace(/\r/g, '&#xD;');
    };

    return XMLStringifier;

  })();

}).call(this);


/***/ }),
/* 51 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var XMLStringWriter, XMLWriterBase,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  XMLWriterBase = __webpack_require__(52);

  module.exports = XMLStringWriter = (function(superClass) {
    extend(XMLStringWriter, superClass);

    function XMLStringWriter(options) {
      XMLStringWriter.__super__.constructor.call(this, options);
    }

    XMLStringWriter.prototype.document = function(doc, options) {
      var child, i, len, r, ref;
      options = this.filterOptions(options);
      r = '';
      ref = doc.children;
      for (i = 0, len = ref.length; i < len; i++) {
        child = ref[i];
        r += this.writeChildNode(child, options, 0);
      }
      if (options.pretty && r.slice(-options.newline.length) === options.newline) {
        r = r.slice(0, -options.newline.length);
      }
      return r;
    };

    return XMLStringWriter;

  })(XMLWriterBase);

}).call(this);


/***/ }),
/* 52 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, WriterState, XMLCData, XMLComment, XMLDTDAttList, XMLDTDElement, XMLDTDEntity, XMLDTDNotation, XMLDeclaration, XMLDocType, XMLDummy, XMLElement, XMLProcessingInstruction, XMLRaw, XMLText, XMLWriterBase, assign,
    hasProp = {}.hasOwnProperty;

  assign = (__webpack_require__(24).assign);

  NodeType = __webpack_require__(32);

  XMLDeclaration = __webpack_require__(38);

  XMLDocType = __webpack_require__(39);

  XMLCData = __webpack_require__(35);

  XMLComment = __webpack_require__(37);

  XMLElement = __webpack_require__(31);

  XMLRaw = __webpack_require__(44);

  XMLText = __webpack_require__(45);

  XMLProcessingInstruction = __webpack_require__(46);

  XMLDummy = __webpack_require__(47);

  XMLDTDAttList = __webpack_require__(40);

  XMLDTDElement = __webpack_require__(42);

  XMLDTDEntity = __webpack_require__(41);

  XMLDTDNotation = __webpack_require__(43);

  WriterState = __webpack_require__(53);

  module.exports = XMLWriterBase = (function() {
    function XMLWriterBase(options) {
      var key, ref, value;
      options || (options = {});
      this.options = options;
      ref = options.writer || {};
      for (key in ref) {
        if (!hasProp.call(ref, key)) continue;
        value = ref[key];
        this["_" + key] = this[key];
        this[key] = value;
      }
    }

    XMLWriterBase.prototype.filterOptions = function(options) {
      var filteredOptions, ref, ref1, ref2, ref3, ref4, ref5, ref6;
      options || (options = {});
      options = assign({}, this.options, options);
      filteredOptions = {
        writer: this
      };
      filteredOptions.pretty = options.pretty || false;
      filteredOptions.allowEmpty = options.allowEmpty || false;
      filteredOptions.indent = (ref = options.indent) != null ? ref : '  ';
      filteredOptions.newline = (ref1 = options.newline) != null ? ref1 : '\n';
      filteredOptions.offset = (ref2 = options.offset) != null ? ref2 : 0;
      filteredOptions.dontPrettyTextNodes = (ref3 = (ref4 = options.dontPrettyTextNodes) != null ? ref4 : options.dontprettytextnodes) != null ? ref3 : 0;
      filteredOptions.spaceBeforeSlash = (ref5 = (ref6 = options.spaceBeforeSlash) != null ? ref6 : options.spacebeforeslash) != null ? ref5 : '';
      if (filteredOptions.spaceBeforeSlash === true) {
        filteredOptions.spaceBeforeSlash = ' ';
      }
      filteredOptions.suppressPrettyCount = 0;
      filteredOptions.user = {};
      filteredOptions.state = WriterState.None;
      return filteredOptions;
    };

    XMLWriterBase.prototype.indent = function(node, options, level) {
      var indentLevel;
      if (!options.pretty || options.suppressPrettyCount) {
        return '';
      } else if (options.pretty) {
        indentLevel = (level || 0) + options.offset + 1;
        if (indentLevel > 0) {
          return new Array(indentLevel).join(options.indent);
        }
      }
      return '';
    };

    XMLWriterBase.prototype.endline = function(node, options, level) {
      if (!options.pretty || options.suppressPrettyCount) {
        return '';
      } else {
        return options.newline;
      }
    };

    XMLWriterBase.prototype.attribute = function(att, options, level) {
      var r;
      this.openAttribute(att, options, level);
      r = ' ' + att.name + '="' + att.value + '"';
      this.closeAttribute(att, options, level);
      return r;
    };

    XMLWriterBase.prototype.cdata = function(node, options, level) {
      var r;
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r = this.indent(node, options, level) + '<![CDATA[';
      options.state = WriterState.InsideTag;
      r += node.value;
      options.state = WriterState.CloseTag;
      r += ']]>' + this.endline(node, options, level);
      options.state = WriterState.None;
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.comment = function(node, options, level) {
      var r;
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r = this.indent(node, options, level) + '<!-- ';
      options.state = WriterState.InsideTag;
      r += node.value;
      options.state = WriterState.CloseTag;
      r += ' -->' + this.endline(node, options, level);
      options.state = WriterState.None;
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.declaration = function(node, options, level) {
      var r;
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r = this.indent(node, options, level) + '<?xml';
      options.state = WriterState.InsideTag;
      r += ' version="' + node.version + '"';
      if (node.encoding != null) {
        r += ' encoding="' + node.encoding + '"';
      }
      if (node.standalone != null) {
        r += ' standalone="' + node.standalone + '"';
      }
      options.state = WriterState.CloseTag;
      r += options.spaceBeforeSlash + '?>';
      r += this.endline(node, options, level);
      options.state = WriterState.None;
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.docType = function(node, options, level) {
      var child, i, len, r, ref;
      level || (level = 0);
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r = this.indent(node, options, level);
      r += '<!DOCTYPE ' + node.root().name;
      if (node.pubID && node.sysID) {
        r += ' PUBLIC "' + node.pubID + '" "' + node.sysID + '"';
      } else if (node.sysID) {
        r += ' SYSTEM "' + node.sysID + '"';
      }
      if (node.children.length > 0) {
        r += ' [';
        r += this.endline(node, options, level);
        options.state = WriterState.InsideTag;
        ref = node.children;
        for (i = 0, len = ref.length; i < len; i++) {
          child = ref[i];
          r += this.writeChildNode(child, options, level + 1);
        }
        options.state = WriterState.CloseTag;
        r += ']';
      }
      options.state = WriterState.CloseTag;
      r += options.spaceBeforeSlash + '>';
      r += this.endline(node, options, level);
      options.state = WriterState.None;
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.element = function(node, options, level) {
      var att, child, childNodeCount, firstChildNode, i, j, len, len1, name, prettySuppressed, r, ref, ref1, ref2;
      level || (level = 0);
      prettySuppressed = false;
      r = '';
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r += this.indent(node, options, level) + '<' + node.name;
      ref = node.attribs;
      for (name in ref) {
        if (!hasProp.call(ref, name)) continue;
        att = ref[name];
        r += this.attribute(att, options, level);
      }
      childNodeCount = node.children.length;
      firstChildNode = childNodeCount === 0 ? null : node.children[0];
      if (childNodeCount === 0 || node.children.every(function(e) {
        return (e.type === NodeType.Text || e.type === NodeType.Raw) && e.value === '';
      })) {
        if (options.allowEmpty) {
          r += '>';
          options.state = WriterState.CloseTag;
          r += '</' + node.name + '>' + this.endline(node, options, level);
        } else {
          options.state = WriterState.CloseTag;
          r += options.spaceBeforeSlash + '/>' + this.endline(node, options, level);
        }
      } else if (options.pretty && childNodeCount === 1 && (firstChildNode.type === NodeType.Text || firstChildNode.type === NodeType.Raw) && (firstChildNode.value != null)) {
        r += '>';
        options.state = WriterState.InsideTag;
        options.suppressPrettyCount++;
        prettySuppressed = true;
        r += this.writeChildNode(firstChildNode, options, level + 1);
        options.suppressPrettyCount--;
        prettySuppressed = false;
        options.state = WriterState.CloseTag;
        r += '</' + node.name + '>' + this.endline(node, options, level);
      } else {
        if (options.dontPrettyTextNodes) {
          ref1 = node.children;
          for (i = 0, len = ref1.length; i < len; i++) {
            child = ref1[i];
            if ((child.type === NodeType.Text || child.type === NodeType.Raw) && (child.value != null)) {
              options.suppressPrettyCount++;
              prettySuppressed = true;
              break;
            }
          }
        }
        r += '>' + this.endline(node, options, level);
        options.state = WriterState.InsideTag;
        ref2 = node.children;
        for (j = 0, len1 = ref2.length; j < len1; j++) {
          child = ref2[j];
          r += this.writeChildNode(child, options, level + 1);
        }
        options.state = WriterState.CloseTag;
        r += this.indent(node, options, level) + '</' + node.name + '>';
        if (prettySuppressed) {
          options.suppressPrettyCount--;
        }
        r += this.endline(node, options, level);
        options.state = WriterState.None;
      }
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.writeChildNode = function(node, options, level) {
      switch (node.type) {
        case NodeType.CData:
          return this.cdata(node, options, level);
        case NodeType.Comment:
          return this.comment(node, options, level);
        case NodeType.Element:
          return this.element(node, options, level);
        case NodeType.Raw:
          return this.raw(node, options, level);
        case NodeType.Text:
          return this.text(node, options, level);
        case NodeType.ProcessingInstruction:
          return this.processingInstruction(node, options, level);
        case NodeType.Dummy:
          return '';
        case NodeType.Declaration:
          return this.declaration(node, options, level);
        case NodeType.DocType:
          return this.docType(node, options, level);
        case NodeType.AttributeDeclaration:
          return this.dtdAttList(node, options, level);
        case NodeType.ElementDeclaration:
          return this.dtdElement(node, options, level);
        case NodeType.EntityDeclaration:
          return this.dtdEntity(node, options, level);
        case NodeType.NotationDeclaration:
          return this.dtdNotation(node, options, level);
        default:
          throw new Error("Unknown XML node type: " + node.constructor.name);
      }
    };

    XMLWriterBase.prototype.processingInstruction = function(node, options, level) {
      var r;
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r = this.indent(node, options, level) + '<?';
      options.state = WriterState.InsideTag;
      r += node.target;
      if (node.value) {
        r += ' ' + node.value;
      }
      options.state = WriterState.CloseTag;
      r += options.spaceBeforeSlash + '?>';
      r += this.endline(node, options, level);
      options.state = WriterState.None;
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.raw = function(node, options, level) {
      var r;
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r = this.indent(node, options, level);
      options.state = WriterState.InsideTag;
      r += node.value;
      options.state = WriterState.CloseTag;
      r += this.endline(node, options, level);
      options.state = WriterState.None;
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.text = function(node, options, level) {
      var r;
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r = this.indent(node, options, level);
      options.state = WriterState.InsideTag;
      r += node.value;
      options.state = WriterState.CloseTag;
      r += this.endline(node, options, level);
      options.state = WriterState.None;
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.dtdAttList = function(node, options, level) {
      var r;
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r = this.indent(node, options, level) + '<!ATTLIST';
      options.state = WriterState.InsideTag;
      r += ' ' + node.elementName + ' ' + node.attributeName + ' ' + node.attributeType;
      if (node.defaultValueType !== '#DEFAULT') {
        r += ' ' + node.defaultValueType;
      }
      if (node.defaultValue) {
        r += ' "' + node.defaultValue + '"';
      }
      options.state = WriterState.CloseTag;
      r += options.spaceBeforeSlash + '>' + this.endline(node, options, level);
      options.state = WriterState.None;
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.dtdElement = function(node, options, level) {
      var r;
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r = this.indent(node, options, level) + '<!ELEMENT';
      options.state = WriterState.InsideTag;
      r += ' ' + node.name + ' ' + node.value;
      options.state = WriterState.CloseTag;
      r += options.spaceBeforeSlash + '>' + this.endline(node, options, level);
      options.state = WriterState.None;
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.dtdEntity = function(node, options, level) {
      var r;
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r = this.indent(node, options, level) + '<!ENTITY';
      options.state = WriterState.InsideTag;
      if (node.pe) {
        r += ' %';
      }
      r += ' ' + node.name;
      if (node.value) {
        r += ' "' + node.value + '"';
      } else {
        if (node.pubID && node.sysID) {
          r += ' PUBLIC "' + node.pubID + '" "' + node.sysID + '"';
        } else if (node.sysID) {
          r += ' SYSTEM "' + node.sysID + '"';
        }
        if (node.nData) {
          r += ' NDATA ' + node.nData;
        }
      }
      options.state = WriterState.CloseTag;
      r += options.spaceBeforeSlash + '>' + this.endline(node, options, level);
      options.state = WriterState.None;
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.dtdNotation = function(node, options, level) {
      var r;
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      r = this.indent(node, options, level) + '<!NOTATION';
      options.state = WriterState.InsideTag;
      r += ' ' + node.name;
      if (node.pubID && node.sysID) {
        r += ' PUBLIC "' + node.pubID + '" "' + node.sysID + '"';
      } else if (node.pubID) {
        r += ' PUBLIC "' + node.pubID + '"';
      } else if (node.sysID) {
        r += ' SYSTEM "' + node.sysID + '"';
      }
      options.state = WriterState.CloseTag;
      r += options.spaceBeforeSlash + '>' + this.endline(node, options, level);
      options.state = WriterState.None;
      this.closeNode(node, options, level);
      return r;
    };

    XMLWriterBase.prototype.openNode = function(node, options, level) {};

    XMLWriterBase.prototype.closeNode = function(node, options, level) {};

    XMLWriterBase.prototype.openAttribute = function(att, options, level) {};

    XMLWriterBase.prototype.closeAttribute = function(att, options, level) {};

    return XMLWriterBase;

  })();

}).call(this);


/***/ }),
/* 53 */
/***/ (function(module) {

// Generated by CoffeeScript 1.12.7
(function() {
  module.exports = {
    None: 0,
    OpenTag: 1,
    InsideTag: 2,
    CloseTag: 3
  };

}).call(this);


/***/ }),
/* 54 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, WriterState, XMLAttribute, XMLCData, XMLComment, XMLDTDAttList, XMLDTDElement, XMLDTDEntity, XMLDTDNotation, XMLDeclaration, XMLDocType, XMLDocument, XMLDocumentCB, XMLElement, XMLProcessingInstruction, XMLRaw, XMLStringWriter, XMLStringifier, XMLText, getValue, isFunction, isObject, isPlainObject, ref,
    hasProp = {}.hasOwnProperty;

  ref = __webpack_require__(24), isObject = ref.isObject, isFunction = ref.isFunction, isPlainObject = ref.isPlainObject, getValue = ref.getValue;

  NodeType = __webpack_require__(32);

  XMLDocument = __webpack_require__(26);

  XMLElement = __webpack_require__(31);

  XMLCData = __webpack_require__(35);

  XMLComment = __webpack_require__(37);

  XMLRaw = __webpack_require__(44);

  XMLText = __webpack_require__(45);

  XMLProcessingInstruction = __webpack_require__(46);

  XMLDeclaration = __webpack_require__(38);

  XMLDocType = __webpack_require__(39);

  XMLDTDAttList = __webpack_require__(40);

  XMLDTDEntity = __webpack_require__(41);

  XMLDTDElement = __webpack_require__(42);

  XMLDTDNotation = __webpack_require__(43);

  XMLAttribute = __webpack_require__(33);

  XMLStringifier = __webpack_require__(50);

  XMLStringWriter = __webpack_require__(51);

  WriterState = __webpack_require__(53);

  module.exports = XMLDocumentCB = (function() {
    function XMLDocumentCB(options, onData, onEnd) {
      var writerOptions;
      this.name = "?xml";
      this.type = NodeType.Document;
      options || (options = {});
      writerOptions = {};
      if (!options.writer) {
        options.writer = new XMLStringWriter();
      } else if (isPlainObject(options.writer)) {
        writerOptions = options.writer;
        options.writer = new XMLStringWriter();
      }
      this.options = options;
      this.writer = options.writer;
      this.writerOptions = this.writer.filterOptions(writerOptions);
      this.stringify = new XMLStringifier(options);
      this.onDataCallback = onData || function() {};
      this.onEndCallback = onEnd || function() {};
      this.currentNode = null;
      this.currentLevel = -1;
      this.openTags = {};
      this.documentStarted = false;
      this.documentCompleted = false;
      this.root = null;
    }

    XMLDocumentCB.prototype.createChildNode = function(node) {
      var att, attName, attributes, child, i, len, ref1, ref2;
      switch (node.type) {
        case NodeType.CData:
          this.cdata(node.value);
          break;
        case NodeType.Comment:
          this.comment(node.value);
          break;
        case NodeType.Element:
          attributes = {};
          ref1 = node.attribs;
          for (attName in ref1) {
            if (!hasProp.call(ref1, attName)) continue;
            att = ref1[attName];
            attributes[attName] = att.value;
          }
          this.node(node.name, attributes);
          break;
        case NodeType.Dummy:
          this.dummy();
          break;
        case NodeType.Raw:
          this.raw(node.value);
          break;
        case NodeType.Text:
          this.text(node.value);
          break;
        case NodeType.ProcessingInstruction:
          this.instruction(node.target, node.value);
          break;
        default:
          throw new Error("This XML node type is not supported in a JS object: " + node.constructor.name);
      }
      ref2 = node.children;
      for (i = 0, len = ref2.length; i < len; i++) {
        child = ref2[i];
        this.createChildNode(child);
        if (child.type === NodeType.Element) {
          this.up();
        }
      }
      return this;
    };

    XMLDocumentCB.prototype.dummy = function() {
      return this;
    };

    XMLDocumentCB.prototype.node = function(name, attributes, text) {
      var ref1;
      if (name == null) {
        throw new Error("Missing node name.");
      }
      if (this.root && this.currentLevel === -1) {
        throw new Error("Document can only have one root node. " + this.debugInfo(name));
      }
      this.openCurrent();
      name = getValue(name);
      if (attributes == null) {
        attributes = {};
      }
      attributes = getValue(attributes);
      if (!isObject(attributes)) {
        ref1 = [attributes, text], text = ref1[0], attributes = ref1[1];
      }
      this.currentNode = new XMLElement(this, name, attributes);
      this.currentNode.children = false;
      this.currentLevel++;
      this.openTags[this.currentLevel] = this.currentNode;
      if (text != null) {
        this.text(text);
      }
      return this;
    };

    XMLDocumentCB.prototype.element = function(name, attributes, text) {
      var child, i, len, oldValidationFlag, ref1, root;
      if (this.currentNode && this.currentNode.type === NodeType.DocType) {
        this.dtdElement.apply(this, arguments);
      } else {
        if (Array.isArray(name) || isObject(name) || isFunction(name)) {
          oldValidationFlag = this.options.noValidation;
          this.options.noValidation = true;
          root = new XMLDocument(this.options).element('TEMP_ROOT');
          root.element(name);
          this.options.noValidation = oldValidationFlag;
          ref1 = root.children;
          for (i = 0, len = ref1.length; i < len; i++) {
            child = ref1[i];
            this.createChildNode(child);
            if (child.type === NodeType.Element) {
              this.up();
            }
          }
        } else {
          this.node(name, attributes, text);
        }
      }
      return this;
    };

    XMLDocumentCB.prototype.attribute = function(name, value) {
      var attName, attValue;
      if (!this.currentNode || this.currentNode.children) {
        throw new Error("att() can only be used immediately after an ele() call in callback mode. " + this.debugInfo(name));
      }
      if (name != null) {
        name = getValue(name);
      }
      if (isObject(name)) {
        for (attName in name) {
          if (!hasProp.call(name, attName)) continue;
          attValue = name[attName];
          this.attribute(attName, attValue);
        }
      } else {
        if (isFunction(value)) {
          value = value.apply();
        }
        if (this.options.keepNullAttributes && (value == null)) {
          this.currentNode.attribs[name] = new XMLAttribute(this, name, "");
        } else if (value != null) {
          this.currentNode.attribs[name] = new XMLAttribute(this, name, value);
        }
      }
      return this;
    };

    XMLDocumentCB.prototype.text = function(value) {
      var node;
      this.openCurrent();
      node = new XMLText(this, value);
      this.onData(this.writer.text(node, this.writerOptions, this.currentLevel + 1), this.currentLevel + 1);
      return this;
    };

    XMLDocumentCB.prototype.cdata = function(value) {
      var node;
      this.openCurrent();
      node = new XMLCData(this, value);
      this.onData(this.writer.cdata(node, this.writerOptions, this.currentLevel + 1), this.currentLevel + 1);
      return this;
    };

    XMLDocumentCB.prototype.comment = function(value) {
      var node;
      this.openCurrent();
      node = new XMLComment(this, value);
      this.onData(this.writer.comment(node, this.writerOptions, this.currentLevel + 1), this.currentLevel + 1);
      return this;
    };

    XMLDocumentCB.prototype.raw = function(value) {
      var node;
      this.openCurrent();
      node = new XMLRaw(this, value);
      this.onData(this.writer.raw(node, this.writerOptions, this.currentLevel + 1), this.currentLevel + 1);
      return this;
    };

    XMLDocumentCB.prototype.instruction = function(target, value) {
      var i, insTarget, insValue, len, node;
      this.openCurrent();
      if (target != null) {
        target = getValue(target);
      }
      if (value != null) {
        value = getValue(value);
      }
      if (Array.isArray(target)) {
        for (i = 0, len = target.length; i < len; i++) {
          insTarget = target[i];
          this.instruction(insTarget);
        }
      } else if (isObject(target)) {
        for (insTarget in target) {
          if (!hasProp.call(target, insTarget)) continue;
          insValue = target[insTarget];
          this.instruction(insTarget, insValue);
        }
      } else {
        if (isFunction(value)) {
          value = value.apply();
        }
        node = new XMLProcessingInstruction(this, target, value);
        this.onData(this.writer.processingInstruction(node, this.writerOptions, this.currentLevel + 1), this.currentLevel + 1);
      }
      return this;
    };

    XMLDocumentCB.prototype.declaration = function(version, encoding, standalone) {
      var node;
      this.openCurrent();
      if (this.documentStarted) {
        throw new Error("declaration() must be the first node.");
      }
      node = new XMLDeclaration(this, version, encoding, standalone);
      this.onData(this.writer.declaration(node, this.writerOptions, this.currentLevel + 1), this.currentLevel + 1);
      return this;
    };

    XMLDocumentCB.prototype.doctype = function(root, pubID, sysID) {
      this.openCurrent();
      if (root == null) {
        throw new Error("Missing root node name.");
      }
      if (this.root) {
        throw new Error("dtd() must come before the root node.");
      }
      this.currentNode = new XMLDocType(this, pubID, sysID);
      this.currentNode.rootNodeName = root;
      this.currentNode.children = false;
      this.currentLevel++;
      this.openTags[this.currentLevel] = this.currentNode;
      return this;
    };

    XMLDocumentCB.prototype.dtdElement = function(name, value) {
      var node;
      this.openCurrent();
      node = new XMLDTDElement(this, name, value);
      this.onData(this.writer.dtdElement(node, this.writerOptions, this.currentLevel + 1), this.currentLevel + 1);
      return this;
    };

    XMLDocumentCB.prototype.attList = function(elementName, attributeName, attributeType, defaultValueType, defaultValue) {
      var node;
      this.openCurrent();
      node = new XMLDTDAttList(this, elementName, attributeName, attributeType, defaultValueType, defaultValue);
      this.onData(this.writer.dtdAttList(node, this.writerOptions, this.currentLevel + 1), this.currentLevel + 1);
      return this;
    };

    XMLDocumentCB.prototype.entity = function(name, value) {
      var node;
      this.openCurrent();
      node = new XMLDTDEntity(this, false, name, value);
      this.onData(this.writer.dtdEntity(node, this.writerOptions, this.currentLevel + 1), this.currentLevel + 1);
      return this;
    };

    XMLDocumentCB.prototype.pEntity = function(name, value) {
      var node;
      this.openCurrent();
      node = new XMLDTDEntity(this, true, name, value);
      this.onData(this.writer.dtdEntity(node, this.writerOptions, this.currentLevel + 1), this.currentLevel + 1);
      return this;
    };

    XMLDocumentCB.prototype.notation = function(name, value) {
      var node;
      this.openCurrent();
      node = new XMLDTDNotation(this, name, value);
      this.onData(this.writer.dtdNotation(node, this.writerOptions, this.currentLevel + 1), this.currentLevel + 1);
      return this;
    };

    XMLDocumentCB.prototype.up = function() {
      if (this.currentLevel < 0) {
        throw new Error("The document node has no parent.");
      }
      if (this.currentNode) {
        if (this.currentNode.children) {
          this.closeNode(this.currentNode);
        } else {
          this.openNode(this.currentNode);
        }
        this.currentNode = null;
      } else {
        this.closeNode(this.openTags[this.currentLevel]);
      }
      delete this.openTags[this.currentLevel];
      this.currentLevel--;
      return this;
    };

    XMLDocumentCB.prototype.end = function() {
      while (this.currentLevel >= 0) {
        this.up();
      }
      return this.onEnd();
    };

    XMLDocumentCB.prototype.openCurrent = function() {
      if (this.currentNode) {
        this.currentNode.children = true;
        return this.openNode(this.currentNode);
      }
    };

    XMLDocumentCB.prototype.openNode = function(node) {
      var att, chunk, name, ref1;
      if (!node.isOpen) {
        if (!this.root && this.currentLevel === 0 && node.type === NodeType.Element) {
          this.root = node;
        }
        chunk = '';
        if (node.type === NodeType.Element) {
          this.writerOptions.state = WriterState.OpenTag;
          chunk = this.writer.indent(node, this.writerOptions, this.currentLevel) + '<' + node.name;
          ref1 = node.attribs;
          for (name in ref1) {
            if (!hasProp.call(ref1, name)) continue;
            att = ref1[name];
            chunk += this.writer.attribute(att, this.writerOptions, this.currentLevel);
          }
          chunk += (node.children ? '>' : '/>') + this.writer.endline(node, this.writerOptions, this.currentLevel);
          this.writerOptions.state = WriterState.InsideTag;
        } else {
          this.writerOptions.state = WriterState.OpenTag;
          chunk = this.writer.indent(node, this.writerOptions, this.currentLevel) + '<!DOCTYPE ' + node.rootNodeName;
          if (node.pubID && node.sysID) {
            chunk += ' PUBLIC "' + node.pubID + '" "' + node.sysID + '"';
          } else if (node.sysID) {
            chunk += ' SYSTEM "' + node.sysID + '"';
          }
          if (node.children) {
            chunk += ' [';
            this.writerOptions.state = WriterState.InsideTag;
          } else {
            this.writerOptions.state = WriterState.CloseTag;
            chunk += '>';
          }
          chunk += this.writer.endline(node, this.writerOptions, this.currentLevel);
        }
        this.onData(chunk, this.currentLevel);
        return node.isOpen = true;
      }
    };

    XMLDocumentCB.prototype.closeNode = function(node) {
      var chunk;
      if (!node.isClosed) {
        chunk = '';
        this.writerOptions.state = WriterState.CloseTag;
        if (node.type === NodeType.Element) {
          chunk = this.writer.indent(node, this.writerOptions, this.currentLevel) + '</' + node.name + '>' + this.writer.endline(node, this.writerOptions, this.currentLevel);
        } else {
          chunk = this.writer.indent(node, this.writerOptions, this.currentLevel) + ']>' + this.writer.endline(node, this.writerOptions, this.currentLevel);
        }
        this.writerOptions.state = WriterState.None;
        this.onData(chunk, this.currentLevel);
        return node.isClosed = true;
      }
    };

    XMLDocumentCB.prototype.onData = function(chunk, level) {
      this.documentStarted = true;
      return this.onDataCallback(chunk, level + 1);
    };

    XMLDocumentCB.prototype.onEnd = function() {
      this.documentCompleted = true;
      return this.onEndCallback();
    };

    XMLDocumentCB.prototype.debugInfo = function(name) {
      if (name == null) {
        return "";
      } else {
        return "node: <" + name + ">";
      }
    };

    XMLDocumentCB.prototype.ele = function() {
      return this.element.apply(this, arguments);
    };

    XMLDocumentCB.prototype.nod = function(name, attributes, text) {
      return this.node(name, attributes, text);
    };

    XMLDocumentCB.prototype.txt = function(value) {
      return this.text(value);
    };

    XMLDocumentCB.prototype.dat = function(value) {
      return this.cdata(value);
    };

    XMLDocumentCB.prototype.com = function(value) {
      return this.comment(value);
    };

    XMLDocumentCB.prototype.ins = function(target, value) {
      return this.instruction(target, value);
    };

    XMLDocumentCB.prototype.dec = function(version, encoding, standalone) {
      return this.declaration(version, encoding, standalone);
    };

    XMLDocumentCB.prototype.dtd = function(root, pubID, sysID) {
      return this.doctype(root, pubID, sysID);
    };

    XMLDocumentCB.prototype.e = function(name, attributes, text) {
      return this.element(name, attributes, text);
    };

    XMLDocumentCB.prototype.n = function(name, attributes, text) {
      return this.node(name, attributes, text);
    };

    XMLDocumentCB.prototype.t = function(value) {
      return this.text(value);
    };

    XMLDocumentCB.prototype.d = function(value) {
      return this.cdata(value);
    };

    XMLDocumentCB.prototype.c = function(value) {
      return this.comment(value);
    };

    XMLDocumentCB.prototype.r = function(value) {
      return this.raw(value);
    };

    XMLDocumentCB.prototype.i = function(target, value) {
      return this.instruction(target, value);
    };

    XMLDocumentCB.prototype.att = function() {
      if (this.currentNode && this.currentNode.type === NodeType.DocType) {
        return this.attList.apply(this, arguments);
      } else {
        return this.attribute.apply(this, arguments);
      }
    };

    XMLDocumentCB.prototype.a = function() {
      if (this.currentNode && this.currentNode.type === NodeType.DocType) {
        return this.attList.apply(this, arguments);
      } else {
        return this.attribute.apply(this, arguments);
      }
    };

    XMLDocumentCB.prototype.ent = function(name, value) {
      return this.entity(name, value);
    };

    XMLDocumentCB.prototype.pent = function(name, value) {
      return this.pEntity(name, value);
    };

    XMLDocumentCB.prototype.not = function(name, value) {
      return this.notation(name, value);
    };

    return XMLDocumentCB;

  })();

}).call(this);


/***/ }),
/* 55 */
/***/ (function(module, __unused_webpack_exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  var NodeType, WriterState, XMLStreamWriter, XMLWriterBase,
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  NodeType = __webpack_require__(32);

  XMLWriterBase = __webpack_require__(52);

  WriterState = __webpack_require__(53);

  module.exports = XMLStreamWriter = (function(superClass) {
    extend(XMLStreamWriter, superClass);

    function XMLStreamWriter(stream, options) {
      this.stream = stream;
      XMLStreamWriter.__super__.constructor.call(this, options);
    }

    XMLStreamWriter.prototype.endline = function(node, options, level) {
      if (node.isLastRootNode && options.state === WriterState.CloseTag) {
        return '';
      } else {
        return XMLStreamWriter.__super__.endline.call(this, node, options, level);
      }
    };

    XMLStreamWriter.prototype.document = function(doc, options) {
      var child, i, j, k, len, len1, ref, ref1, results;
      ref = doc.children;
      for (i = j = 0, len = ref.length; j < len; i = ++j) {
        child = ref[i];
        child.isLastRootNode = i === doc.children.length - 1;
      }
      options = this.filterOptions(options);
      ref1 = doc.children;
      results = [];
      for (k = 0, len1 = ref1.length; k < len1; k++) {
        child = ref1[k];
        results.push(this.writeChildNode(child, options, 0));
      }
      return results;
    };

    XMLStreamWriter.prototype.attribute = function(att, options, level) {
      return this.stream.write(XMLStreamWriter.__super__.attribute.call(this, att, options, level));
    };

    XMLStreamWriter.prototype.cdata = function(node, options, level) {
      return this.stream.write(XMLStreamWriter.__super__.cdata.call(this, node, options, level));
    };

    XMLStreamWriter.prototype.comment = function(node, options, level) {
      return this.stream.write(XMLStreamWriter.__super__.comment.call(this, node, options, level));
    };

    XMLStreamWriter.prototype.declaration = function(node, options, level) {
      return this.stream.write(XMLStreamWriter.__super__.declaration.call(this, node, options, level));
    };

    XMLStreamWriter.prototype.docType = function(node, options, level) {
      var child, j, len, ref;
      level || (level = 0);
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      this.stream.write(this.indent(node, options, level));
      this.stream.write('<!DOCTYPE ' + node.root().name);
      if (node.pubID && node.sysID) {
        this.stream.write(' PUBLIC "' + node.pubID + '" "' + node.sysID + '"');
      } else if (node.sysID) {
        this.stream.write(' SYSTEM "' + node.sysID + '"');
      }
      if (node.children.length > 0) {
        this.stream.write(' [');
        this.stream.write(this.endline(node, options, level));
        options.state = WriterState.InsideTag;
        ref = node.children;
        for (j = 0, len = ref.length; j < len; j++) {
          child = ref[j];
          this.writeChildNode(child, options, level + 1);
        }
        options.state = WriterState.CloseTag;
        this.stream.write(']');
      }
      options.state = WriterState.CloseTag;
      this.stream.write(options.spaceBeforeSlash + '>');
      this.stream.write(this.endline(node, options, level));
      options.state = WriterState.None;
      return this.closeNode(node, options, level);
    };

    XMLStreamWriter.prototype.element = function(node, options, level) {
      var att, child, childNodeCount, firstChildNode, j, len, name, prettySuppressed, ref, ref1;
      level || (level = 0);
      this.openNode(node, options, level);
      options.state = WriterState.OpenTag;
      this.stream.write(this.indent(node, options, level) + '<' + node.name);
      ref = node.attribs;
      for (name in ref) {
        if (!hasProp.call(ref, name)) continue;
        att = ref[name];
        this.attribute(att, options, level);
      }
      childNodeCount = node.children.length;
      firstChildNode = childNodeCount === 0 ? null : node.children[0];
      if (childNodeCount === 0 || node.children.every(function(e) {
        return (e.type === NodeType.Text || e.type === NodeType.Raw) && e.value === '';
      })) {
        if (options.allowEmpty) {
          this.stream.write('>');
          options.state = WriterState.CloseTag;
          this.stream.write('</' + node.name + '>');
        } else {
          options.state = WriterState.CloseTag;
          this.stream.write(options.spaceBeforeSlash + '/>');
        }
      } else if (options.pretty && childNodeCount === 1 && (firstChildNode.type === NodeType.Text || firstChildNode.type === NodeType.Raw) && (firstChildNode.value != null)) {
        this.stream.write('>');
        options.state = WriterState.InsideTag;
        options.suppressPrettyCount++;
        prettySuppressed = true;
        this.writeChildNode(firstChildNode, options, level + 1);
        options.suppressPrettyCount--;
        prettySuppressed = false;
        options.state = WriterState.CloseTag;
        this.stream.write('</' + node.name + '>');
      } else {
        this.stream.write('>' + this.endline(node, options, level));
        options.state = WriterState.InsideTag;
        ref1 = node.children;
        for (j = 0, len = ref1.length; j < len; j++) {
          child = ref1[j];
          this.writeChildNode(child, options, level + 1);
        }
        options.state = WriterState.CloseTag;
        this.stream.write(this.indent(node, options, level) + '</' + node.name + '>');
      }
      this.stream.write(this.endline(node, options, level));
      options.state = WriterState.None;
      return this.closeNode(node, options, level);
    };

    XMLStreamWriter.prototype.processingInstruction = function(node, options, level) {
      return this.stream.write(XMLStreamWriter.__super__.processingInstruction.call(this, node, options, level));
    };

    XMLStreamWriter.prototype.raw = function(node, options, level) {
      return this.stream.write(XMLStreamWriter.__super__.raw.call(this, node, options, level));
    };

    XMLStreamWriter.prototype.text = function(node, options, level) {
      return this.stream.write(XMLStreamWriter.__super__.text.call(this, node, options, level));
    };

    XMLStreamWriter.prototype.dtdAttList = function(node, options, level) {
      return this.stream.write(XMLStreamWriter.__super__.dtdAttList.call(this, node, options, level));
    };

    XMLStreamWriter.prototype.dtdElement = function(node, options, level) {
      return this.stream.write(XMLStreamWriter.__super__.dtdElement.call(this, node, options, level));
    };

    XMLStreamWriter.prototype.dtdEntity = function(node, options, level) {
      return this.stream.write(XMLStreamWriter.__super__.dtdEntity.call(this, node, options, level));
    };

    XMLStreamWriter.prototype.dtdNotation = function(node, options, level) {
      return this.stream.write(XMLStreamWriter.__super__.dtdNotation.call(this, node, options, level));
    };

    return XMLStreamWriter;

  })(XMLWriterBase);

}).call(this);


/***/ }),
/* 56 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

// Generated by CoffeeScript 1.12.7
(function() {
  "use strict";
  var bom, defaults, defineProperty, events, isEmpty, processItem, processors, sax, setImmediate,
    bind = function(fn, me){ return function(){ return fn.apply(me, arguments); }; },
    extend = function(child, parent) { for (var key in parent) { if (hasProp.call(parent, key)) child[key] = parent[key]; } function ctor() { this.constructor = child; } ctor.prototype = parent.prototype; child.prototype = new ctor(); child.__super__ = parent.prototype; return child; },
    hasProp = {}.hasOwnProperty;

  sax = __webpack_require__(57);

  events = __webpack_require__(60);

  bom = __webpack_require__(61);

  processors = __webpack_require__(62);

  setImmediate = (__webpack_require__(63).setImmediate);

  defaults = (__webpack_require__(21).defaults);

  isEmpty = function(thing) {
    return typeof thing === "object" && (thing != null) && Object.keys(thing).length === 0;
  };

  processItem = function(processors, item, key) {
    var i, len, process;
    for (i = 0, len = processors.length; i < len; i++) {
      process = processors[i];
      item = process(item, key);
    }
    return item;
  };

  defineProperty = function(obj, key, value) {
    var descriptor;
    descriptor = Object.create(null);
    descriptor.value = value;
    descriptor.writable = true;
    descriptor.enumerable = true;
    descriptor.configurable = true;
    return Object.defineProperty(obj, key, descriptor);
  };

  exports.Parser = (function(superClass) {
    extend(Parser, superClass);

    function Parser(opts) {
      this.parseStringPromise = bind(this.parseStringPromise, this);
      this.parseString = bind(this.parseString, this);
      this.reset = bind(this.reset, this);
      this.assignOrPush = bind(this.assignOrPush, this);
      this.processAsync = bind(this.processAsync, this);
      var key, ref, value;
      if (!(this instanceof exports.Parser)) {
        return new exports.Parser(opts);
      }
      this.options = {};
      ref = defaults["0.2"];
      for (key in ref) {
        if (!hasProp.call(ref, key)) continue;
        value = ref[key];
        this.options[key] = value;
      }
      for (key in opts) {
        if (!hasProp.call(opts, key)) continue;
        value = opts[key];
        this.options[key] = value;
      }
      if (this.options.xmlns) {
        this.options.xmlnskey = this.options.attrkey + "ns";
      }
      if (this.options.normalizeTags) {
        if (!this.options.tagNameProcessors) {
          this.options.tagNameProcessors = [];
        }
        this.options.tagNameProcessors.unshift(processors.normalize);
      }
      this.reset();
    }

    Parser.prototype.processAsync = function() {
      var chunk, err;
      try {
        if (this.remaining.length <= this.options.chunkSize) {
          chunk = this.remaining;
          this.remaining = '';
          this.saxParser = this.saxParser.write(chunk);
          return this.saxParser.close();
        } else {
          chunk = this.remaining.substr(0, this.options.chunkSize);
          this.remaining = this.remaining.substr(this.options.chunkSize, this.remaining.length);
          this.saxParser = this.saxParser.write(chunk);
          return setImmediate(this.processAsync);
        }
      } catch (error1) {
        err = error1;
        if (!this.saxParser.errThrown) {
          this.saxParser.errThrown = true;
          return this.emit(err);
        }
      }
    };

    Parser.prototype.assignOrPush = function(obj, key, newValue) {
      if (!(key in obj)) {
        if (!this.options.explicitArray) {
          return defineProperty(obj, key, newValue);
        } else {
          return defineProperty(obj, key, [newValue]);
        }
      } else {
        if (!(obj[key] instanceof Array)) {
          defineProperty(obj, key, [obj[key]]);
        }
        return obj[key].push(newValue);
      }
    };

    Parser.prototype.reset = function() {
      var attrkey, charkey, ontext, stack;
      this.removeAllListeners();
      this.saxParser = sax.parser(this.options.strict, {
        trim: false,
        normalize: false,
        xmlns: this.options.xmlns
      });
      this.saxParser.errThrown = false;
      this.saxParser.onerror = (function(_this) {
        return function(error) {
          _this.saxParser.resume();
          if (!_this.saxParser.errThrown) {
            _this.saxParser.errThrown = true;
            return _this.emit("error", error);
          }
        };
      })(this);
      this.saxParser.onend = (function(_this) {
        return function() {
          if (!_this.saxParser.ended) {
            _this.saxParser.ended = true;
            return _this.emit("end", _this.resultObject);
          }
        };
      })(this);
      this.saxParser.ended = false;
      this.EXPLICIT_CHARKEY = this.options.explicitCharkey;
      this.resultObject = null;
      stack = [];
      attrkey = this.options.attrkey;
      charkey = this.options.charkey;
      this.saxParser.onopentag = (function(_this) {
        return function(node) {
          var key, newValue, obj, processedKey, ref;
          obj = {};
          obj[charkey] = "";
          if (!_this.options.ignoreAttrs) {
            ref = node.attributes;
            for (key in ref) {
              if (!hasProp.call(ref, key)) continue;
              if (!(attrkey in obj) && !_this.options.mergeAttrs) {
                obj[attrkey] = {};
              }
              newValue = _this.options.attrValueProcessors ? processItem(_this.options.attrValueProcessors, node.attributes[key], key) : node.attributes[key];
              processedKey = _this.options.attrNameProcessors ? processItem(_this.options.attrNameProcessors, key) : key;
              if (_this.options.mergeAttrs) {
                _this.assignOrPush(obj, processedKey, newValue);
              } else {
                defineProperty(obj[attrkey], processedKey, newValue);
              }
            }
          }
          obj["#name"] = _this.options.tagNameProcessors ? processItem(_this.options.tagNameProcessors, node.name) : node.name;
          if (_this.options.xmlns) {
            obj[_this.options.xmlnskey] = {
              uri: node.uri,
              local: node.local
            };
          }
          return stack.push(obj);
        };
      })(this);
      this.saxParser.onclosetag = (function(_this) {
        return function() {
          var cdata, emptyStr, key, node, nodeName, obj, objClone, old, s, xpath;
          obj = stack.pop();
          nodeName = obj["#name"];
          if (!_this.options.explicitChildren || !_this.options.preserveChildrenOrder) {
            delete obj["#name"];
          }
          if (obj.cdata === true) {
            cdata = obj.cdata;
            delete obj.cdata;
          }
          s = stack[stack.length - 1];
          if (obj[charkey].match(/^\s*$/) && !cdata) {
            emptyStr = obj[charkey];
            delete obj[charkey];
          } else {
            if (_this.options.trim) {
              obj[charkey] = obj[charkey].trim();
            }
            if (_this.options.normalize) {
              obj[charkey] = obj[charkey].replace(/\s{2,}/g, " ").trim();
            }
            obj[charkey] = _this.options.valueProcessors ? processItem(_this.options.valueProcessors, obj[charkey], nodeName) : obj[charkey];
            if (Object.keys(obj).length === 1 && charkey in obj && !_this.EXPLICIT_CHARKEY) {
              obj = obj[charkey];
            }
          }
          if (isEmpty(obj)) {
            if (typeof _this.options.emptyTag === 'function') {
              obj = _this.options.emptyTag();
            } else {
              obj = _this.options.emptyTag !== '' ? _this.options.emptyTag : emptyStr;
            }
          }
          if (_this.options.validator != null) {
            xpath = "/" + ((function() {
              var i, len, results;
              results = [];
              for (i = 0, len = stack.length; i < len; i++) {
                node = stack[i];
                results.push(node["#name"]);
              }
              return results;
            })()).concat(nodeName).join("/");
            (function() {
              var err;
              try {
                return obj = _this.options.validator(xpath, s && s[nodeName], obj);
              } catch (error1) {
                err = error1;
                return _this.emit("error", err);
              }
            })();
          }
          if (_this.options.explicitChildren && !_this.options.mergeAttrs && typeof obj === 'object') {
            if (!_this.options.preserveChildrenOrder) {
              node = {};
              if (_this.options.attrkey in obj) {
                node[_this.options.attrkey] = obj[_this.options.attrkey];
                delete obj[_this.options.attrkey];
              }
              if (!_this.options.charsAsChildren && _this.options.charkey in obj) {
                node[_this.options.charkey] = obj[_this.options.charkey];
                delete obj[_this.options.charkey];
              }
              if (Object.getOwnPropertyNames(obj).length > 0) {
                node[_this.options.childkey] = obj;
              }
              obj = node;
            } else if (s) {
              s[_this.options.childkey] = s[_this.options.childkey] || [];
              objClone = {};
              for (key in obj) {
                if (!hasProp.call(obj, key)) continue;
                defineProperty(objClone, key, obj[key]);
              }
              s[_this.options.childkey].push(objClone);
              delete obj["#name"];
              if (Object.keys(obj).length === 1 && charkey in obj && !_this.EXPLICIT_CHARKEY) {
                obj = obj[charkey];
              }
            }
          }
          if (stack.length > 0) {
            return _this.assignOrPush(s, nodeName, obj);
          } else {
            if (_this.options.explicitRoot) {
              old = obj;
              obj = {};
              defineProperty(obj, nodeName, old);
            }
            _this.resultObject = obj;
            _this.saxParser.ended = true;
            return _this.emit("end", _this.resultObject);
          }
        };
      })(this);
      ontext = (function(_this) {
        return function(text) {
          var charChild, s;
          s = stack[stack.length - 1];
          if (s) {
            s[charkey] += text;
            if (_this.options.explicitChildren && _this.options.preserveChildrenOrder && _this.options.charsAsChildren && (_this.options.includeWhiteChars || text.replace(/\\n/g, '').trim() !== '')) {
              s[_this.options.childkey] = s[_this.options.childkey] || [];
              charChild = {
                '#name': '__text__'
              };
              charChild[charkey] = text;
              if (_this.options.normalize) {
                charChild[charkey] = charChild[charkey].replace(/\s{2,}/g, " ").trim();
              }
              s[_this.options.childkey].push(charChild);
            }
            return s;
          }
        };
      })(this);
      this.saxParser.ontext = ontext;
      return this.saxParser.oncdata = (function(_this) {
        return function(text) {
          var s;
          s = ontext(text);
          if (s) {
            return s.cdata = true;
          }
        };
      })(this);
    };

    Parser.prototype.parseString = function(str, cb) {
      var err;
      if ((cb != null) && typeof cb === "function") {
        this.on("end", function(result) {
          this.reset();
          return cb(null, result);
        });
        this.on("error", function(err) {
          this.reset();
          return cb(err);
        });
      }
      try {
        str = str.toString();
        if (str.trim() === '') {
          this.emit("end", null);
          return true;
        }
        str = bom.stripBOM(str);
        if (this.options.async) {
          this.remaining = str;
          setImmediate(this.processAsync);
          return this.saxParser;
        }
        return this.saxParser.write(str).close();
      } catch (error1) {
        err = error1;
        if (!(this.saxParser.errThrown || this.saxParser.ended)) {
          this.emit('error', err);
          return this.saxParser.errThrown = true;
        } else if (this.saxParser.ended) {
          throw err;
        }
      }
    };

    Parser.prototype.parseStringPromise = function(str) {
      return new Promise((function(_this) {
        return function(resolve, reject) {
          return _this.parseString(str, function(err, value) {
            if (err) {
              return reject(err);
            } else {
              return resolve(value);
            }
          });
        };
      })(this));
    };

    return Parser;

  })(events);

  exports.parseString = function(str, a, b) {
    var cb, options, parser;
    if (b != null) {
      if (typeof b === 'function') {
        cb = b;
      }
      if (typeof a === 'object') {
        options = a;
      }
    } else {
      if (typeof a === 'function') {
        cb = a;
      }
      options = {};
    }
    parser = new exports.Parser(options);
    return parser.parseString(str, cb);
  };

  exports.parseStringPromise = function(str, a) {
    var options, parser;
    if (typeof a === 'object') {
      options = a;
    }
    parser = new exports.Parser(options);
    return parser.parseStringPromise(str);
  };

}).call(this);


/***/ }),
/* 57 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {

;(function (sax) { // wrapper for non-node envs
  sax.parser = function (strict, opt) { return new SAXParser(strict, opt) }
  sax.SAXParser = SAXParser
  sax.SAXStream = SAXStream
  sax.createStream = createStream

  // When we pass the MAX_BUFFER_LENGTH position, start checking for buffer overruns.
  // When we check, schedule the next check for MAX_BUFFER_LENGTH - (max(buffer lengths)),
  // since that's the earliest that a buffer overrun could occur.  This way, checks are
  // as rare as required, but as often as necessary to ensure never crossing this bound.
  // Furthermore, buffers are only tested at most once per write(), so passing a very
  // large string into write() might have undesirable effects, but this is manageable by
  // the caller, so it is assumed to be safe.  Thus, a call to write() may, in the extreme
  // edge case, result in creating at most one complete copy of the string passed in.
  // Set to Infinity to have unlimited buffers.
  sax.MAX_BUFFER_LENGTH = 64 * 1024

  var buffers = [
    'comment', 'sgmlDecl', 'textNode', 'tagName', 'doctype',
    'procInstName', 'procInstBody', 'entity', 'attribName',
    'attribValue', 'cdata', 'script'
  ]

  sax.EVENTS = [
    'text',
    'processinginstruction',
    'sgmldeclaration',
    'doctype',
    'comment',
    'opentagstart',
    'attribute',
    'opentag',
    'closetag',
    'opencdata',
    'cdata',
    'closecdata',
    'error',
    'end',
    'ready',
    'script',
    'opennamespace',
    'closenamespace'
  ]

  function SAXParser (strict, opt) {
    if (!(this instanceof SAXParser)) {
      return new SAXParser(strict, opt)
    }

    var parser = this
    clearBuffers(parser)
    parser.q = parser.c = ''
    parser.bufferCheckPosition = sax.MAX_BUFFER_LENGTH
    parser.opt = opt || {}
    parser.opt.lowercase = parser.opt.lowercase || parser.opt.lowercasetags
    parser.looseCase = parser.opt.lowercase ? 'toLowerCase' : 'toUpperCase'
    parser.tags = []
    parser.closed = parser.closedRoot = parser.sawRoot = false
    parser.tag = parser.error = null
    parser.strict = !!strict
    parser.noscript = !!(strict || parser.opt.noscript)
    parser.state = S.BEGIN
    parser.strictEntities = parser.opt.strictEntities
    parser.ENTITIES = parser.strictEntities ? Object.create(sax.XML_ENTITIES) : Object.create(sax.ENTITIES)
    parser.attribList = []

    // namespaces form a prototype chain.
    // it always points at the current tag,
    // which protos to its parent tag.
    if (parser.opt.xmlns) {
      parser.ns = Object.create(rootNS)
    }

    // disallow unquoted attribute values if not otherwise configured
    // and strict mode is true
    if (parser.opt.unquotedAttributeValues === undefined) {
      parser.opt.unquotedAttributeValues = !strict;
    }

    // mostly just for error reporting
    parser.trackPosition = parser.opt.position !== false
    if (parser.trackPosition) {
      parser.position = parser.line = parser.column = 0
    }
    emit(parser, 'onready')
  }

  if (!Object.create) {
    Object.create = function (o) {
      function F () {}
      F.prototype = o
      var newf = new F()
      return newf
    }
  }

  if (!Object.keys) {
    Object.keys = function (o) {
      var a = []
      for (var i in o) if (o.hasOwnProperty(i)) a.push(i)
      return a
    }
  }

  function checkBufferLength (parser) {
    var maxAllowed = Math.max(sax.MAX_BUFFER_LENGTH, 10)
    var maxActual = 0
    for (var i = 0, l = buffers.length; i < l; i++) {
      var len = parser[buffers[i]].length
      if (len > maxAllowed) {
        // Text/cdata nodes can get big, and since they're buffered,
        // we can get here under normal conditions.
        // Avoid issues by emitting the text node now,
        // so at least it won't get any bigger.
        switch (buffers[i]) {
          case 'textNode':
            closeText(parser)
            break

          case 'cdata':
            emitNode(parser, 'oncdata', parser.cdata)
            parser.cdata = ''
            break

          case 'script':
            emitNode(parser, 'onscript', parser.script)
            parser.script = ''
            break

          default:
            error(parser, 'Max buffer length exceeded: ' + buffers[i])
        }
      }
      maxActual = Math.max(maxActual, len)
    }
    // schedule the next check for the earliest possible buffer overrun.
    var m = sax.MAX_BUFFER_LENGTH - maxActual
    parser.bufferCheckPosition = m + parser.position
  }

  function clearBuffers (parser) {
    for (var i = 0, l = buffers.length; i < l; i++) {
      parser[buffers[i]] = ''
    }
  }

  function flushBuffers (parser) {
    closeText(parser)
    if (parser.cdata !== '') {
      emitNode(parser, 'oncdata', parser.cdata)
      parser.cdata = ''
    }
    if (parser.script !== '') {
      emitNode(parser, 'onscript', parser.script)
      parser.script = ''
    }
  }

  SAXParser.prototype = {
    end: function () { end(this) },
    write: write,
    resume: function () { this.error = null; return this },
    close: function () { return this.write(null) },
    flush: function () { flushBuffers(this) }
  }

  var Stream
  try {
    Stream = (__webpack_require__(58).Stream)
  } catch (ex) {
    Stream = function () {}
  }
  if (!Stream) Stream = function () {}

  var streamWraps = sax.EVENTS.filter(function (ev) {
    return ev !== 'error' && ev !== 'end'
  })

  function createStream (strict, opt) {
    return new SAXStream(strict, opt)
  }

  function SAXStream (strict, opt) {
    if (!(this instanceof SAXStream)) {
      return new SAXStream(strict, opt)
    }

    Stream.apply(this)

    this._parser = new SAXParser(strict, opt)
    this.writable = true
    this.readable = true

    var me = this

    this._parser.onend = function () {
      me.emit('end')
    }

    this._parser.onerror = function (er) {
      me.emit('error', er)

      // if didn't throw, then means error was handled.
      // go ahead and clear error, so we can write again.
      me._parser.error = null
    }

    this._decoder = null

    streamWraps.forEach(function (ev) {
      Object.defineProperty(me, 'on' + ev, {
        get: function () {
          return me._parser['on' + ev]
        },
        set: function (h) {
          if (!h) {
            me.removeAllListeners(ev)
            me._parser['on' + ev] = h
            return h
          }
          me.on(ev, h)
        },
        enumerable: true,
        configurable: false
      })
    })
  }

  SAXStream.prototype = Object.create(Stream.prototype, {
    constructor: {
      value: SAXStream
    }
  })

  SAXStream.prototype.write = function (data) {
    if (typeof Buffer === 'function' &&
      typeof Buffer.isBuffer === 'function' &&
      Buffer.isBuffer(data)) {
      if (!this._decoder) {
        var SD = (__webpack_require__(59).StringDecoder)
        this._decoder = new SD('utf8')
      }
      data = this._decoder.write(data)
    }

    this._parser.write(data.toString())
    this.emit('data', data)
    return true
  }

  SAXStream.prototype.end = function (chunk) {
    if (chunk && chunk.length) {
      this.write(chunk)
    }
    this._parser.end()
    return true
  }

  SAXStream.prototype.on = function (ev, handler) {
    var me = this
    if (!me._parser['on' + ev] && streamWraps.indexOf(ev) !== -1) {
      me._parser['on' + ev] = function () {
        var args = arguments.length === 1 ? [arguments[0]] : Array.apply(null, arguments)
        args.splice(0, 0, ev)
        me.emit.apply(me, args)
      }
    }

    return Stream.prototype.on.call(me, ev, handler)
  }

  // this really needs to be replaced with character classes.
  // XML allows all manner of ridiculous numbers and digits.
  var CDATA = '[CDATA['
  var DOCTYPE = 'DOCTYPE'
  var XML_NAMESPACE = 'http://www.w3.org/XML/1998/namespace'
  var XMLNS_NAMESPACE = 'http://www.w3.org/2000/xmlns/'
  var rootNS = { xml: XML_NAMESPACE, xmlns: XMLNS_NAMESPACE }

  // http://www.w3.org/TR/REC-xml/#NT-NameStartChar
  // This implementation works on strings, a single character at a time
  // as such, it cannot ever support astral-plane characters (10000-EFFFF)
  // without a significant breaking change to either this  parser, or the
  // JavaScript language.  Implementation of an emoji-capable xml parser
  // is left as an exercise for the reader.
  var nameStart = /[:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD]/

  var nameBody = /[:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u00B7\u0300-\u036F\u203F-\u2040.\d-]/

  var entityStart = /[#:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD]/
  var entityBody = /[#:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u00B7\u0300-\u036F\u203F-\u2040.\d-]/

  function isWhitespace (c) {
    return c === ' ' || c === '\n' || c === '\r' || c === '\t'
  }

  function isQuote (c) {
    return c === '"' || c === '\''
  }

  function isAttribEnd (c) {
    return c === '>' || isWhitespace(c)
  }

  function isMatch (regex, c) {
    return regex.test(c)
  }

  function notMatch (regex, c) {
    return !isMatch(regex, c)
  }

  var S = 0
  sax.STATE = {
    BEGIN: S++, // leading byte order mark or whitespace
    BEGIN_WHITESPACE: S++, // leading whitespace
    TEXT: S++, // general stuff
    TEXT_ENTITY: S++, // &amp and such.
    OPEN_WAKA: S++, // <
    SGML_DECL: S++, // <!BLARG
    SGML_DECL_QUOTED: S++, // <!BLARG foo "bar
    DOCTYPE: S++, // <!DOCTYPE
    DOCTYPE_QUOTED: S++, // <!DOCTYPE "//blah
    DOCTYPE_DTD: S++, // <!DOCTYPE "//blah" [ ...
    DOCTYPE_DTD_QUOTED: S++, // <!DOCTYPE "//blah" [ "foo
    COMMENT_STARTING: S++, // <!-
    COMMENT: S++, // <!--
    COMMENT_ENDING: S++, // <!-- blah -
    COMMENT_ENDED: S++, // <!-- blah --
    CDATA: S++, // <![CDATA[ something
    CDATA_ENDING: S++, // ]
    CDATA_ENDING_2: S++, // ]]
    PROC_INST: S++, // <?hi
    PROC_INST_BODY: S++, // <?hi there
    PROC_INST_ENDING: S++, // <?hi "there" ?
    OPEN_TAG: S++, // <strong
    OPEN_TAG_SLASH: S++, // <strong /
    ATTRIB: S++, // <a
    ATTRIB_NAME: S++, // <a foo
    ATTRIB_NAME_SAW_WHITE: S++, // <a foo _
    ATTRIB_VALUE: S++, // <a foo=
    ATTRIB_VALUE_QUOTED: S++, // <a foo="bar
    ATTRIB_VALUE_CLOSED: S++, // <a foo="bar"
    ATTRIB_VALUE_UNQUOTED: S++, // <a foo=bar
    ATTRIB_VALUE_ENTITY_Q: S++, // <foo bar="&quot;"
    ATTRIB_VALUE_ENTITY_U: S++, // <foo bar=&quot
    CLOSE_TAG: S++, // </a
    CLOSE_TAG_SAW_WHITE: S++, // </a   >
    SCRIPT: S++, // <script> ...
    SCRIPT_ENDING: S++ // <script> ... <
  }

  sax.XML_ENTITIES = {
    'amp': '&',
    'gt': '>',
    'lt': '<',
    'quot': '"',
    'apos': "'"
  }

  sax.ENTITIES = {
    'amp': '&',
    'gt': '>',
    'lt': '<',
    'quot': '"',
    'apos': "'",
    'AElig': 198,
    'Aacute': 193,
    'Acirc': 194,
    'Agrave': 192,
    'Aring': 197,
    'Atilde': 195,
    'Auml': 196,
    'Ccedil': 199,
    'ETH': 208,
    'Eacute': 201,
    'Ecirc': 202,
    'Egrave': 200,
    'Euml': 203,
    'Iacute': 205,
    'Icirc': 206,
    'Igrave': 204,
    'Iuml': 207,
    'Ntilde': 209,
    'Oacute': 211,
    'Ocirc': 212,
    'Ograve': 210,
    'Oslash': 216,
    'Otilde': 213,
    'Ouml': 214,
    'THORN': 222,
    'Uacute': 218,
    'Ucirc': 219,
    'Ugrave': 217,
    'Uuml': 220,
    'Yacute': 221,
    'aacute': 225,
    'acirc': 226,
    'aelig': 230,
    'agrave': 224,
    'aring': 229,
    'atilde': 227,
    'auml': 228,
    'ccedil': 231,
    'eacute': 233,
    'ecirc': 234,
    'egrave': 232,
    'eth': 240,
    'euml': 235,
    'iacute': 237,
    'icirc': 238,
    'igrave': 236,
    'iuml': 239,
    'ntilde': 241,
    'oacute': 243,
    'ocirc': 244,
    'ograve': 242,
    'oslash': 248,
    'otilde': 245,
    'ouml': 246,
    'szlig': 223,
    'thorn': 254,
    'uacute': 250,
    'ucirc': 251,
    'ugrave': 249,
    'uuml': 252,
    'yacute': 253,
    'yuml': 255,
    'copy': 169,
    'reg': 174,
    'nbsp': 160,
    'iexcl': 161,
    'cent': 162,
    'pound': 163,
    'curren': 164,
    'yen': 165,
    'brvbar': 166,
    'sect': 167,
    'uml': 168,
    'ordf': 170,
    'laquo': 171,
    'not': 172,
    'shy': 173,
    'macr': 175,
    'deg': 176,
    'plusmn': 177,
    'sup1': 185,
    'sup2': 178,
    'sup3': 179,
    'acute': 180,
    'micro': 181,
    'para': 182,
    'middot': 183,
    'cedil': 184,
    'ordm': 186,
    'raquo': 187,
    'frac14': 188,
    'frac12': 189,
    'frac34': 190,
    'iquest': 191,
    'times': 215,
    'divide': 247,
    'OElig': 338,
    'oelig': 339,
    'Scaron': 352,
    'scaron': 353,
    'Yuml': 376,
    'fnof': 402,
    'circ': 710,
    'tilde': 732,
    'Alpha': 913,
    'Beta': 914,
    'Gamma': 915,
    'Delta': 916,
    'Epsilon': 917,
    'Zeta': 918,
    'Eta': 919,
    'Theta': 920,
    'Iota': 921,
    'Kappa': 922,
    'Lambda': 923,
    'Mu': 924,
    'Nu': 925,
    'Xi': 926,
    'Omicron': 927,
    'Pi': 928,
    'Rho': 929,
    'Sigma': 931,
    'Tau': 932,
    'Upsilon': 933,
    'Phi': 934,
    'Chi': 935,
    'Psi': 936,
    'Omega': 937,
    'alpha': 945,
    'beta': 946,
    'gamma': 947,
    'delta': 948,
    'epsilon': 949,
    'zeta': 950,
    'eta': 951,
    'theta': 952,
    'iota': 953,
    'kappa': 954,
    'lambda': 955,
    'mu': 956,
    'nu': 957,
    'xi': 958,
    'omicron': 959,
    'pi': 960,
    'rho': 961,
    'sigmaf': 962,
    'sigma': 963,
    'tau': 964,
    'upsilon': 965,
    'phi': 966,
    'chi': 967,
    'psi': 968,
    'omega': 969,
    'thetasym': 977,
    'upsih': 978,
    'piv': 982,
    'ensp': 8194,
    'emsp': 8195,
    'thinsp': 8201,
    'zwnj': 8204,
    'zwj': 8205,
    'lrm': 8206,
    'rlm': 8207,
    'ndash': 8211,
    'mdash': 8212,
    'lsquo': 8216,
    'rsquo': 8217,
    'sbquo': 8218,
    'ldquo': 8220,
    'rdquo': 8221,
    'bdquo': 8222,
    'dagger': 8224,
    'Dagger': 8225,
    'bull': 8226,
    'hellip': 8230,
    'permil': 8240,
    'prime': 8242,
    'Prime': 8243,
    'lsaquo': 8249,
    'rsaquo': 8250,
    'oline': 8254,
    'frasl': 8260,
    'euro': 8364,
    'image': 8465,
    'weierp': 8472,
    'real': 8476,
    'trade': 8482,
    'alefsym': 8501,
    'larr': 8592,
    'uarr': 8593,
    'rarr': 8594,
    'darr': 8595,
    'harr': 8596,
    'crarr': 8629,
    'lArr': 8656,
    'uArr': 8657,
    'rArr': 8658,
    'dArr': 8659,
    'hArr': 8660,
    'forall': 8704,
    'part': 8706,
    'exist': 8707,
    'empty': 8709,
    'nabla': 8711,
    'isin': 8712,
    'notin': 8713,
    'ni': 8715,
    'prod': 8719,
    'sum': 8721,
    'minus': 8722,
    'lowast': 8727,
    'radic': 8730,
    'prop': 8733,
    'infin': 8734,
    'ang': 8736,
    'and': 8743,
    'or': 8744,
    'cap': 8745,
    'cup': 8746,
    'int': 8747,
    'there4': 8756,
    'sim': 8764,
    'cong': 8773,
    'asymp': 8776,
    'ne': 8800,
    'equiv': 8801,
    'le': 8804,
    'ge': 8805,
    'sub': 8834,
    'sup': 8835,
    'nsub': 8836,
    'sube': 8838,
    'supe': 8839,
    'oplus': 8853,
    'otimes': 8855,
    'perp': 8869,
    'sdot': 8901,
    'lceil': 8968,
    'rceil': 8969,
    'lfloor': 8970,
    'rfloor': 8971,
    'lang': 9001,
    'rang': 9002,
    'loz': 9674,
    'spades': 9824,
    'clubs': 9827,
    'hearts': 9829,
    'diams': 9830
  }

  Object.keys(sax.ENTITIES).forEach(function (key) {
    var e = sax.ENTITIES[key]
    var s = typeof e === 'number' ? String.fromCharCode(e) : e
    sax.ENTITIES[key] = s
  })

  for (var s in sax.STATE) {
    sax.STATE[sax.STATE[s]] = s
  }

  // shorthand
  S = sax.STATE

  function emit (parser, event, data) {
    parser[event] && parser[event](data)
  }

  function emitNode (parser, nodeType, data) {
    if (parser.textNode) closeText(parser)
    emit(parser, nodeType, data)
  }

  function closeText (parser) {
    parser.textNode = textopts(parser.opt, parser.textNode)
    if (parser.textNode) emit(parser, 'ontext', parser.textNode)
    parser.textNode = ''
  }

  function textopts (opt, text) {
    if (opt.trim) text = text.trim()
    if (opt.normalize) text = text.replace(/\s+/g, ' ')
    return text
  }

  function error (parser, er) {
    closeText(parser)
    if (parser.trackPosition) {
      er += '\nLine: ' + parser.line +
        '\nColumn: ' + parser.column +
        '\nChar: ' + parser.c
    }
    er = new Error(er)
    parser.error = er
    emit(parser, 'onerror', er)
    return parser
  }

  function end (parser) {
    if (parser.sawRoot && !parser.closedRoot) strictFail(parser, 'Unclosed root tag')
    if ((parser.state !== S.BEGIN) &&
      (parser.state !== S.BEGIN_WHITESPACE) &&
      (parser.state !== S.TEXT)) {
      error(parser, 'Unexpected end')
    }
    closeText(parser)
    parser.c = ''
    parser.closed = true
    emit(parser, 'onend')
    SAXParser.call(parser, parser.strict, parser.opt)
    return parser
  }

  function strictFail (parser, message) {
    if (typeof parser !== 'object' || !(parser instanceof SAXParser)) {
      throw new Error('bad call to strictFail')
    }
    if (parser.strict) {
      error(parser, message)
    }
  }

  function newTag (parser) {
    if (!parser.strict) parser.tagName = parser.tagName[parser.looseCase]()
    var parent = parser.tags[parser.tags.length - 1] || parser
    var tag = parser.tag = { name: parser.tagName, attributes: {} }

    // will be overridden if tag contails an xmlns="foo" or xmlns:foo="bar"
    if (parser.opt.xmlns) {
      tag.ns = parent.ns
    }
    parser.attribList.length = 0
    emitNode(parser, 'onopentagstart', tag)
  }

  function qname (name, attribute) {
    var i = name.indexOf(':')
    var qualName = i < 0 ? [ '', name ] : name.split(':')
    var prefix = qualName[0]
    var local = qualName[1]

    // <x "xmlns"="http://foo">
    if (attribute && name === 'xmlns') {
      prefix = 'xmlns'
      local = ''
    }

    return { prefix: prefix, local: local }
  }

  function attrib (parser) {
    if (!parser.strict) {
      parser.attribName = parser.attribName[parser.looseCase]()
    }

    if (parser.attribList.indexOf(parser.attribName) !== -1 ||
      parser.tag.attributes.hasOwnProperty(parser.attribName)) {
      parser.attribName = parser.attribValue = ''
      return
    }

    if (parser.opt.xmlns) {
      var qn = qname(parser.attribName, true)
      var prefix = qn.prefix
      var local = qn.local

      if (prefix === 'xmlns') {
        // namespace binding attribute. push the binding into scope
        if (local === 'xml' && parser.attribValue !== XML_NAMESPACE) {
          strictFail(parser,
            'xml: prefix must be bound to ' + XML_NAMESPACE + '\n' +
            'Actual: ' + parser.attribValue)
        } else if (local === 'xmlns' && parser.attribValue !== XMLNS_NAMESPACE) {
          strictFail(parser,
            'xmlns: prefix must be bound to ' + XMLNS_NAMESPACE + '\n' +
            'Actual: ' + parser.attribValue)
        } else {
          var tag = parser.tag
          var parent = parser.tags[parser.tags.length - 1] || parser
          if (tag.ns === parent.ns) {
            tag.ns = Object.create(parent.ns)
          }
          tag.ns[local] = parser.attribValue
        }
      }

      // defer onattribute events until all attributes have been seen
      // so any new bindings can take effect. preserve attribute order
      // so deferred events can be emitted in document order
      parser.attribList.push([parser.attribName, parser.attribValue])
    } else {
      // in non-xmlns mode, we can emit the event right away
      parser.tag.attributes[parser.attribName] = parser.attribValue
      emitNode(parser, 'onattribute', {
        name: parser.attribName,
        value: parser.attribValue
      })
    }

    parser.attribName = parser.attribValue = ''
  }

  function openTag (parser, selfClosing) {
    if (parser.opt.xmlns) {
      // emit namespace binding events
      var tag = parser.tag

      // add namespace info to tag
      var qn = qname(parser.tagName)
      tag.prefix = qn.prefix
      tag.local = qn.local
      tag.uri = tag.ns[qn.prefix] || ''

      if (tag.prefix && !tag.uri) {
        strictFail(parser, 'Unbound namespace prefix: ' +
          JSON.stringify(parser.tagName))
        tag.uri = qn.prefix
      }

      var parent = parser.tags[parser.tags.length - 1] || parser
      if (tag.ns && parent.ns !== tag.ns) {
        Object.keys(tag.ns).forEach(function (p) {
          emitNode(parser, 'onopennamespace', {
            prefix: p,
            uri: tag.ns[p]
          })
        })
      }

      // handle deferred onattribute events
      // Note: do not apply default ns to attributes:
      //   http://www.w3.org/TR/REC-xml-names/#defaulting
      for (var i = 0, l = parser.attribList.length; i < l; i++) {
        var nv = parser.attribList[i]
        var name = nv[0]
        var value = nv[1]
        var qualName = qname(name, true)
        var prefix = qualName.prefix
        var local = qualName.local
        var uri = prefix === '' ? '' : (tag.ns[prefix] || '')
        var a = {
          name: name,
          value: value,
          prefix: prefix,
          local: local,
          uri: uri
        }

        // if there's any attributes with an undefined namespace,
        // then fail on them now.
        if (prefix && prefix !== 'xmlns' && !uri) {
          strictFail(parser, 'Unbound namespace prefix: ' +
            JSON.stringify(prefix))
          a.uri = prefix
        }
        parser.tag.attributes[name] = a
        emitNode(parser, 'onattribute', a)
      }
      parser.attribList.length = 0
    }

    parser.tag.isSelfClosing = !!selfClosing

    // process the tag
    parser.sawRoot = true
    parser.tags.push(parser.tag)
    emitNode(parser, 'onopentag', parser.tag)
    if (!selfClosing) {
      // special case for <script> in non-strict mode.
      if (!parser.noscript && parser.tagName.toLowerCase() === 'script') {
        parser.state = S.SCRIPT
      } else {
        parser.state = S.TEXT
      }
      parser.tag = null
      parser.tagName = ''
    }
    parser.attribName = parser.attribValue = ''
    parser.attribList.length = 0
  }

  function closeTag (parser) {
    if (!parser.tagName) {
      strictFail(parser, 'Weird empty close tag.')
      parser.textNode += '</>'
      parser.state = S.TEXT
      return
    }

    if (parser.script) {
      if (parser.tagName !== 'script') {
        parser.script += '</' + parser.tagName + '>'
        parser.tagName = ''
        parser.state = S.SCRIPT
        return
      }
      emitNode(parser, 'onscript', parser.script)
      parser.script = ''
    }

    // first make sure that the closing tag actually exists.
    // <a><b></c></b></a> will close everything, otherwise.
    var t = parser.tags.length
    var tagName = parser.tagName
    if (!parser.strict) {
      tagName = tagName[parser.looseCase]()
    }
    var closeTo = tagName
    while (t--) {
      var close = parser.tags[t]
      if (close.name !== closeTo) {
        // fail the first time in strict mode
        strictFail(parser, 'Unexpected close tag')
      } else {
        break
      }
    }

    // didn't find it.  we already failed for strict, so just abort.
    if (t < 0) {
      strictFail(parser, 'Unmatched closing tag: ' + parser.tagName)
      parser.textNode += '</' + parser.tagName + '>'
      parser.state = S.TEXT
      return
    }
    parser.tagName = tagName
    var s = parser.tags.length
    while (s-- > t) {
      var tag = parser.tag = parser.tags.pop()
      parser.tagName = parser.tag.name
      emitNode(parser, 'onclosetag', parser.tagName)

      var x = {}
      for (var i in tag.ns) {
        x[i] = tag.ns[i]
      }

      var parent = parser.tags[parser.tags.length - 1] || parser
      if (parser.opt.xmlns && tag.ns !== parent.ns) {
        // remove namespace bindings introduced by tag
        Object.keys(tag.ns).forEach(function (p) {
          var n = tag.ns[p]
          emitNode(parser, 'onclosenamespace', { prefix: p, uri: n })
        })
      }
    }
    if (t === 0) parser.closedRoot = true
    parser.tagName = parser.attribValue = parser.attribName = ''
    parser.attribList.length = 0
    parser.state = S.TEXT
  }

  function parseEntity (parser) {
    var entity = parser.entity
    var entityLC = entity.toLowerCase()
    var num
    var numStr = ''

    if (parser.ENTITIES[entity]) {
      return parser.ENTITIES[entity]
    }
    if (parser.ENTITIES[entityLC]) {
      return parser.ENTITIES[entityLC]
    }
    entity = entityLC
    if (entity.charAt(0) === '#') {
      if (entity.charAt(1) === 'x') {
        entity = entity.slice(2)
        num = parseInt(entity, 16)
        numStr = num.toString(16)
      } else {
        entity = entity.slice(1)
        num = parseInt(entity, 10)
        numStr = num.toString(10)
      }
    }
    entity = entity.replace(/^0+/, '')
    if (isNaN(num) || numStr.toLowerCase() !== entity) {
      strictFail(parser, 'Invalid character entity')
      return '&' + parser.entity + ';'
    }

    return String.fromCodePoint(num)
  }

  function beginWhiteSpace (parser, c) {
    if (c === '<') {
      parser.state = S.OPEN_WAKA
      parser.startTagPosition = parser.position
    } else if (!isWhitespace(c)) {
      // have to process this as a text node.
      // weird, but happens.
      strictFail(parser, 'Non-whitespace before first tag.')
      parser.textNode = c
      parser.state = S.TEXT
    }
  }

  function charAt (chunk, i) {
    var result = ''
    if (i < chunk.length) {
      result = chunk.charAt(i)
    }
    return result
  }

  function write (chunk) {
    var parser = this
    if (this.error) {
      throw this.error
    }
    if (parser.closed) {
      return error(parser,
        'Cannot write after close. Assign an onready handler.')
    }
    if (chunk === null) {
      return end(parser)
    }
    if (typeof chunk === 'object') {
      chunk = chunk.toString()
    }
    var i = 0
    var c = ''
    while (true) {
      c = charAt(chunk, i++)
      parser.c = c

      if (!c) {
        break
      }

      if (parser.trackPosition) {
        parser.position++
        if (c === '\n') {
          parser.line++
          parser.column = 0
        } else {
          parser.column++
        }
      }

      switch (parser.state) {
        case S.BEGIN:
          parser.state = S.BEGIN_WHITESPACE
          if (c === '\uFEFF') {
            continue
          }
          beginWhiteSpace(parser, c)
          continue

        case S.BEGIN_WHITESPACE:
          beginWhiteSpace(parser, c)
          continue

        case S.TEXT:
          if (parser.sawRoot && !parser.closedRoot) {
            var starti = i - 1
            while (c && c !== '<' && c !== '&') {
              c = charAt(chunk, i++)
              if (c && parser.trackPosition) {
                parser.position++
                if (c === '\n') {
                  parser.line++
                  parser.column = 0
                } else {
                  parser.column++
                }
              }
            }
            parser.textNode += chunk.substring(starti, i - 1)
          }
          if (c === '<' && !(parser.sawRoot && parser.closedRoot && !parser.strict)) {
            parser.state = S.OPEN_WAKA
            parser.startTagPosition = parser.position
          } else {
            if (!isWhitespace(c) && (!parser.sawRoot || parser.closedRoot)) {
              strictFail(parser, 'Text data outside of root node.')
            }
            if (c === '&') {
              parser.state = S.TEXT_ENTITY
            } else {
              parser.textNode += c
            }
          }
          continue

        case S.SCRIPT:
          // only non-strict
          if (c === '<') {
            parser.state = S.SCRIPT_ENDING
          } else {
            parser.script += c
          }
          continue

        case S.SCRIPT_ENDING:
          if (c === '/') {
            parser.state = S.CLOSE_TAG
          } else {
            parser.script += '<' + c
            parser.state = S.SCRIPT
          }
          continue

        case S.OPEN_WAKA:
          // either a /, ?, !, or text is coming next.
          if (c === '!') {
            parser.state = S.SGML_DECL
            parser.sgmlDecl = ''
          } else if (isWhitespace(c)) {
            // wait for it...
          } else if (isMatch(nameStart, c)) {
            parser.state = S.OPEN_TAG
            parser.tagName = c
          } else if (c === '/') {
            parser.state = S.CLOSE_TAG
            parser.tagName = ''
          } else if (c === '?') {
            parser.state = S.PROC_INST
            parser.procInstName = parser.procInstBody = ''
          } else {
            strictFail(parser, 'Unencoded <')
            // if there was some whitespace, then add that in.
            if (parser.startTagPosition + 1 < parser.position) {
              var pad = parser.position - parser.startTagPosition
              c = new Array(pad).join(' ') + c
            }
            parser.textNode += '<' + c
            parser.state = S.TEXT
          }
          continue

        case S.SGML_DECL:
          if (parser.sgmlDecl + c === '--') {
            parser.state = S.COMMENT
            parser.comment = ''
            parser.sgmlDecl = ''
            continue;
          }

          if (parser.doctype && parser.doctype !== true && parser.sgmlDecl) {
            parser.state = S.DOCTYPE_DTD
            parser.doctype += '<!' + parser.sgmlDecl + c
            parser.sgmlDecl = ''
          } else if ((parser.sgmlDecl + c).toUpperCase() === CDATA) {
            emitNode(parser, 'onopencdata')
            parser.state = S.CDATA
            parser.sgmlDecl = ''
            parser.cdata = ''
          } else if ((parser.sgmlDecl + c).toUpperCase() === DOCTYPE) {
            parser.state = S.DOCTYPE
            if (parser.doctype || parser.sawRoot) {
              strictFail(parser,
                'Inappropriately located doctype declaration')
            }
            parser.doctype = ''
            parser.sgmlDecl = ''
          } else if (c === '>') {
            emitNode(parser, 'onsgmldeclaration', parser.sgmlDecl)
            parser.sgmlDecl = ''
            parser.state = S.TEXT
          } else if (isQuote(c)) {
            parser.state = S.SGML_DECL_QUOTED
            parser.sgmlDecl += c
          } else {
            parser.sgmlDecl += c
          }
          continue

        case S.SGML_DECL_QUOTED:
          if (c === parser.q) {
            parser.state = S.SGML_DECL
            parser.q = ''
          }
          parser.sgmlDecl += c
          continue

        case S.DOCTYPE:
          if (c === '>') {
            parser.state = S.TEXT
            emitNode(parser, 'ondoctype', parser.doctype)
            parser.doctype = true // just remember that we saw it.
          } else {
            parser.doctype += c
            if (c === '[') {
              parser.state = S.DOCTYPE_DTD
            } else if (isQuote(c)) {
              parser.state = S.DOCTYPE_QUOTED
              parser.q = c
            }
          }
          continue

        case S.DOCTYPE_QUOTED:
          parser.doctype += c
          if (c === parser.q) {
            parser.q = ''
            parser.state = S.DOCTYPE
          }
          continue

        case S.DOCTYPE_DTD:
          if (c === ']') {
            parser.doctype += c
            parser.state = S.DOCTYPE
          } else if (c === '<') {
            parser.state = S.OPEN_WAKA
            parser.startTagPosition = parser.position
          } else if (isQuote(c)) {
            parser.doctype += c
            parser.state = S.DOCTYPE_DTD_QUOTED
            parser.q = c
          } else {
            parser.doctype += c
          }
          continue

        case S.DOCTYPE_DTD_QUOTED:
          parser.doctype += c
          if (c === parser.q) {
            parser.state = S.DOCTYPE_DTD
            parser.q = ''
          }
          continue

        case S.COMMENT:
          if (c === '-') {
            parser.state = S.COMMENT_ENDING
          } else {
            parser.comment += c
          }
          continue

        case S.COMMENT_ENDING:
          if (c === '-') {
            parser.state = S.COMMENT_ENDED
            parser.comment = textopts(parser.opt, parser.comment)
            if (parser.comment) {
              emitNode(parser, 'oncomment', parser.comment)
            }
            parser.comment = ''
          } else {
            parser.comment += '-' + c
            parser.state = S.COMMENT
          }
          continue

        case S.COMMENT_ENDED:
          if (c !== '>') {
            strictFail(parser, 'Malformed comment')
            // allow <!-- blah -- bloo --> in non-strict mode,
            // which is a comment of " blah -- bloo "
            parser.comment += '--' + c
            parser.state = S.COMMENT
          } else if (parser.doctype && parser.doctype !== true) {
            parser.state = S.DOCTYPE_DTD
          } else {
            parser.state = S.TEXT
          }
          continue

        case S.CDATA:
          if (c === ']') {
            parser.state = S.CDATA_ENDING
          } else {
            parser.cdata += c
          }
          continue

        case S.CDATA_ENDING:
          if (c === ']') {
            parser.state = S.CDATA_ENDING_2
          } else {
            parser.cdata += ']' + c
            parser.state = S.CDATA
          }
          continue

        case S.CDATA_ENDING_2:
          if (c === '>') {
            if (parser.cdata) {
              emitNode(parser, 'oncdata', parser.cdata)
            }
            emitNode(parser, 'onclosecdata')
            parser.cdata = ''
            parser.state = S.TEXT
          } else if (c === ']') {
            parser.cdata += ']'
          } else {
            parser.cdata += ']]' + c
            parser.state = S.CDATA
          }
          continue

        case S.PROC_INST:
          if (c === '?') {
            parser.state = S.PROC_INST_ENDING
          } else if (isWhitespace(c)) {
            parser.state = S.PROC_INST_BODY
          } else {
            parser.procInstName += c
          }
          continue

        case S.PROC_INST_BODY:
          if (!parser.procInstBody && isWhitespace(c)) {
            continue
          } else if (c === '?') {
            parser.state = S.PROC_INST_ENDING
          } else {
            parser.procInstBody += c
          }
          continue

        case S.PROC_INST_ENDING:
          if (c === '>') {
            emitNode(parser, 'onprocessinginstruction', {
              name: parser.procInstName,
              body: parser.procInstBody
            })
            parser.procInstName = parser.procInstBody = ''
            parser.state = S.TEXT
          } else {
            parser.procInstBody += '?' + c
            parser.state = S.PROC_INST_BODY
          }
          continue

        case S.OPEN_TAG:
          if (isMatch(nameBody, c)) {
            parser.tagName += c
          } else {
            newTag(parser)
            if (c === '>') {
              openTag(parser)
            } else if (c === '/') {
              parser.state = S.OPEN_TAG_SLASH
            } else {
              if (!isWhitespace(c)) {
                strictFail(parser, 'Invalid character in tag name')
              }
              parser.state = S.ATTRIB
            }
          }
          continue

        case S.OPEN_TAG_SLASH:
          if (c === '>') {
            openTag(parser, true)
            closeTag(parser)
          } else {
            strictFail(parser, 'Forward-slash in opening tag not followed by >')
            parser.state = S.ATTRIB
          }
          continue

        case S.ATTRIB:
          // haven't read the attribute name yet.
          if (isWhitespace(c)) {
            continue
          } else if (c === '>') {
            openTag(parser)
          } else if (c === '/') {
            parser.state = S.OPEN_TAG_SLASH
          } else if (isMatch(nameStart, c)) {
            parser.attribName = c
            parser.attribValue = ''
            parser.state = S.ATTRIB_NAME
          } else {
            strictFail(parser, 'Invalid attribute name')
          }
          continue

        case S.ATTRIB_NAME:
          if (c === '=') {
            parser.state = S.ATTRIB_VALUE
          } else if (c === '>') {
            strictFail(parser, 'Attribute without value')
            parser.attribValue = parser.attribName
            attrib(parser)
            openTag(parser)
          } else if (isWhitespace(c)) {
            parser.state = S.ATTRIB_NAME_SAW_WHITE
          } else if (isMatch(nameBody, c)) {
            parser.attribName += c
          } else {
            strictFail(parser, 'Invalid attribute name')
          }
          continue

        case S.ATTRIB_NAME_SAW_WHITE:
          if (c === '=') {
            parser.state = S.ATTRIB_VALUE
          } else if (isWhitespace(c)) {
            continue
          } else {
            strictFail(parser, 'Attribute without value')
            parser.tag.attributes[parser.attribName] = ''
            parser.attribValue = ''
            emitNode(parser, 'onattribute', {
              name: parser.attribName,
              value: ''
            })
            parser.attribName = ''
            if (c === '>') {
              openTag(parser)
            } else if (isMatch(nameStart, c)) {
              parser.attribName = c
              parser.state = S.ATTRIB_NAME
            } else {
              strictFail(parser, 'Invalid attribute name')
              parser.state = S.ATTRIB
            }
          }
          continue

        case S.ATTRIB_VALUE:
          if (isWhitespace(c)) {
            continue
          } else if (isQuote(c)) {
            parser.q = c
            parser.state = S.ATTRIB_VALUE_QUOTED
          } else {
            if (!parser.opt.unquotedAttributeValues) {
              error(parser, 'Unquoted attribute value')
            }
            parser.state = S.ATTRIB_VALUE_UNQUOTED
            parser.attribValue = c
          }
          continue

        case S.ATTRIB_VALUE_QUOTED:
          if (c !== parser.q) {
            if (c === '&') {
              parser.state = S.ATTRIB_VALUE_ENTITY_Q
            } else {
              parser.attribValue += c
            }
            continue
          }
          attrib(parser)
          parser.q = ''
          parser.state = S.ATTRIB_VALUE_CLOSED
          continue

        case S.ATTRIB_VALUE_CLOSED:
          if (isWhitespace(c)) {
            parser.state = S.ATTRIB
          } else if (c === '>') {
            openTag(parser)
          } else if (c === '/') {
            parser.state = S.OPEN_TAG_SLASH
          } else if (isMatch(nameStart, c)) {
            strictFail(parser, 'No whitespace between attributes')
            parser.attribName = c
            parser.attribValue = ''
            parser.state = S.ATTRIB_NAME
          } else {
            strictFail(parser, 'Invalid attribute name')
          }
          continue

        case S.ATTRIB_VALUE_UNQUOTED:
          if (!isAttribEnd(c)) {
            if (c === '&') {
              parser.state = S.ATTRIB_VALUE_ENTITY_U
            } else {
              parser.attribValue += c
            }
            continue
          }
          attrib(parser)
          if (c === '>') {
            openTag(parser)
          } else {
            parser.state = S.ATTRIB
          }
          continue

        case S.CLOSE_TAG:
          if (!parser.tagName) {
            if (isWhitespace(c)) {
              continue
            } else if (notMatch(nameStart, c)) {
              if (parser.script) {
                parser.script += '</' + c
                parser.state = S.SCRIPT
              } else {
                strictFail(parser, 'Invalid tagname in closing tag.')
              }
            } else {
              parser.tagName = c
            }
          } else if (c === '>') {
            closeTag(parser)
          } else if (isMatch(nameBody, c)) {
            parser.tagName += c
          } else if (parser.script) {
            parser.script += '</' + parser.tagName
            parser.tagName = ''
            parser.state = S.SCRIPT
          } else {
            if (!isWhitespace(c)) {
              strictFail(parser, 'Invalid tagname in closing tag')
            }
            parser.state = S.CLOSE_TAG_SAW_WHITE
          }
          continue

        case S.CLOSE_TAG_SAW_WHITE:
          if (isWhitespace(c)) {
            continue
          }
          if (c === '>') {
            closeTag(parser)
          } else {
            strictFail(parser, 'Invalid characters in closing tag')
          }
          continue

        case S.TEXT_ENTITY:
        case S.ATTRIB_VALUE_ENTITY_Q:
        case S.ATTRIB_VALUE_ENTITY_U:
          var returnState
          var buffer
          switch (parser.state) {
            case S.TEXT_ENTITY:
              returnState = S.TEXT
              buffer = 'textNode'
              break

            case S.ATTRIB_VALUE_ENTITY_Q:
              returnState = S.ATTRIB_VALUE_QUOTED
              buffer = 'attribValue'
              break

            case S.ATTRIB_VALUE_ENTITY_U:
              returnState = S.ATTRIB_VALUE_UNQUOTED
              buffer = 'attribValue'
              break
          }

          if (c === ';') {
            var parsedEntity = parseEntity(parser)
            if (parser.opt.unparsedEntities && !Object.values(sax.XML_ENTITIES).includes(parsedEntity)) {
              parser.entity = ''
              parser.state = returnState
              parser.write(parsedEntity)
            } else {
              parser[buffer] += parsedEntity
              parser.entity = ''
              parser.state = returnState
            }
          } else if (isMatch(parser.entity.length ? entityBody : entityStart, c)) {
            parser.entity += c
          } else {
            strictFail(parser, 'Invalid character in entity name')
            parser[buffer] += '&' + parser.entity + c
            parser.entity = ''
            parser.state = returnState
          }

          continue

        default: /* istanbul ignore next */ {
          throw new Error(parser, 'Unknown state: ' + parser.state)
        }
      }
    } // while

    if (parser.position >= parser.bufferCheckPosition) {
      checkBufferLength(parser)
    }
    return parser
  }

  /*! http://mths.be/fromcodepoint v0.1.0 by @mathias */
  /* istanbul ignore next */
  if (!String.fromCodePoint) {
    (function () {
      var stringFromCharCode = String.fromCharCode
      var floor = Math.floor
      var fromCodePoint = function () {
        var MAX_SIZE = 0x4000
        var codeUnits = []
        var highSurrogate
        var lowSurrogate
        var index = -1
        var length = arguments.length
        if (!length) {
          return ''
        }
        var result = ''
        while (++index < length) {
          var codePoint = Number(arguments[index])
          if (
            !isFinite(codePoint) || // `NaN`, `+Infinity`, or `-Infinity`
            codePoint < 0 || // not a valid Unicode code point
            codePoint > 0x10FFFF || // not a valid Unicode code point
            floor(codePoint) !== codePoint // not an integer
          ) {
            throw RangeError('Invalid code point: ' + codePoint)
          }
          if (codePoint <= 0xFFFF) { // BMP code point
            codeUnits.push(codePoint)
          } else { // Astral code point; split in surrogate halves
            // http://mathiasbynens.be/notes/javascript-encoding#surrogate-formulae
            codePoint -= 0x10000
            highSurrogate = (codePoint >> 10) + 0xD800
            lowSurrogate = (codePoint % 0x400) + 0xDC00
            codeUnits.push(highSurrogate, lowSurrogate)
          }
          if (index + 1 === length || codeUnits.length > MAX_SIZE) {
            result += stringFromCharCode.apply(null, codeUnits)
            codeUnits.length = 0
          }
        }
        return result
      }
      /* istanbul ignore next */
      if (Object.defineProperty) {
        Object.defineProperty(String, 'fromCodePoint', {
          value: fromCodePoint,
          configurable: true,
          writable: true
        })
      } else {
        String.fromCodePoint = fromCodePoint
      }
    }())
  }
})( false ? 0 : exports)


/***/ }),
/* 58 */
/***/ ((module) => {

"use strict";
module.exports = require("stream");

/***/ }),
/* 59 */
/***/ ((module) => {

"use strict";
module.exports = require("string_decoder");

/***/ }),
/* 60 */
/***/ ((module) => {

"use strict";
module.exports = require("events");

/***/ }),
/* 61 */
/***/ (function(__unused_webpack_module, exports) {

// Generated by CoffeeScript 1.12.7
(function() {
  "use strict";
  exports.stripBOM = function(str) {
    if (str[0] === '\uFEFF') {
      return str.substring(1);
    } else {
      return str;
    }
  };

}).call(this);


/***/ }),
/* 62 */
/***/ (function(__unused_webpack_module, exports) {

// Generated by CoffeeScript 1.12.7
(function() {
  "use strict";
  var prefixMatch;

  prefixMatch = new RegExp(/(?!xmlns)^.*:/);

  exports.normalize = function(str) {
    return str.toLowerCase();
  };

  exports.firstCharLowerCase = function(str) {
    return str.charAt(0).toLowerCase() + str.slice(1);
  };

  exports.stripPrefix = function(str) {
    return str.replace(prefixMatch, '');
  };

  exports.parseNumbers = function(str) {
    if (!isNaN(str)) {
      str = str % 1 === 0 ? parseInt(str, 10) : parseFloat(str);
    }
    return str;
  };

  exports.parseBooleans = function(str) {
    if (/^(?:true|false)$/i.test(str)) {
      str = str.toLowerCase() === 'true';
    }
    return str;
  };

}).call(this);


/***/ }),
/* 63 */
/***/ ((module) => {

"use strict";
module.exports = require("timers");

/***/ }),
/* 64 */
/***/ ((__unused_webpack_module, exports) => {

"use strict";

Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.FlowDiagramGenerator = void 0;
class FlowDiagramGenerator {
    /**
     * Generate Mermaid flowchart diagram
     */
    generateMermaidDiagram(flow) {
        let diagram = 'flowchart TD\n';
        // Generate nodes for all elements
        flow.elements.forEach(element => {
            const nodeId = this.sanitizeId(element.name);
            const nodeLabel = this.escapeLabel(element.label);
            // Different shapes for different element types
            switch (element.type) {
                case 'start':
                    diagram += `    ${nodeId}([${nodeLabel}])\n`;
                    break;
                case 'screen':
                    diagram += `    ${nodeId}["  ${nodeLabel}  "]\n`; // Rectangular box with padding
                    break;
                case 'decision':
                    diagram += `    ${nodeId}{${nodeLabel}}\n`;
                    break;
                case 'recordCreate':
                    diagram += `    ${nodeId}["📝 Create: ${nodeLabel}"]\n`; // Changed from cylinder to rectangle with icon
                    break;
                case 'recordUpdate':
                    diagram += `    ${nodeId}["✏️ Update: ${nodeLabel}"]\n`; // Changed from cylinder to rectangle with icon
                    break;
                case 'recordLookup':
                    diagram += `    ${nodeId}["🔍 Lookup: ${nodeLabel}"]\n`; // Changed from cylinder to rectangle with icon
                    break;
                case 'assignment':
                    diagram += `    ${nodeId}[==${nodeLabel}==]\n`;
                    break;
                default:
                    diagram += `    ${nodeId}[${nodeLabel}]\n`;
            }
        });
        diagram += '\n';
        // Generate connections
        flow.elements.forEach(element => {
            const fromId = this.sanitizeId(element.name);
            if (element.type === 'decision' && element.rules) {
                // Decision with multiple paths
                element.rules.forEach(rule => {
                    if (rule.connector) {
                        const toId = this.sanitizeId(rule.connector);
                        const ruleLabel = this.escapeLabel(rule.label);
                        diagram += `    ${fromId} -->|${ruleLabel}| ${toId}\n`;
                    }
                });
                // Default connector
                if (element.defaultConnector) {
                    const toId = this.sanitizeId(element.defaultConnector);
                    diagram += `    ${fromId} -.->|Default| ${toId}\n`;
                }
            }
            else if (element.connector) {
                // Simple connector
                const toId = this.sanitizeId(element.connector);
                diagram += `    ${fromId} --> ${toId}\n`;
            }
        });
        // Professional styling - colors will be applied by JavaScript for borders
        diagram += '\n';
        diagram += '    classDef startClass fill:#2d3748,stroke:#10b981,color:#fff,font-weight:600,font-size:15px\n';
        diagram += '    classDef screenClass fill:#2d3748,stroke:#3b82f6,color:#fff,font-weight:600,font-size:15px\n';
        diagram += '    classDef decisionClass fill:#2d3748,stroke:#f59e0b,color:#fff,font-weight:600,font-size:12px\n';
        diagram += '    classDef recordClass fill:#2d3748,stroke:#8b5cf6,color:#fff,font-weight:600,font-size:14px\n';
        diagram += '    classDef assignmentClass fill:#2d3748,stroke:#06b6d4,color:#fff,font-weight:600,font-size:14px\n';
        diagram += '\n';
        diagram += '    linkStyle default stroke:#64748b,fill:none\n';
        diagram += '\n';
        // Apply classes
        flow.elements.forEach(element => {
            const nodeId = this.sanitizeId(element.name);
            switch (element.type) {
                case 'start':
                    diagram += `    class ${nodeId} startClass\n`;
                    break;
                case 'screen':
                    diagram += `    class ${nodeId} screenClass\n`;
                    break;
                case 'decision':
                    diagram += `    class ${nodeId} decisionClass\n`;
                    break;
                case 'recordCreate':
                case 'recordUpdate':
                case 'recordLookup':
                    diagram += `    class ${nodeId} recordClass\n`;
                    break;
                case 'assignment':
                    diagram += `    class ${nodeId} assignmentClass\n`;
                    break;
            }
        });
        return diagram;
    }
    /**
     * Generate complete HTML for flow visualization
     */
    generateHTML(flow, flowFileName) {
        const mermaidDiagram = this.generateMermaidDiagram(flow);
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Flow Diagram - ${flowFileName}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
    <script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            height: 100%;
            overflow: hidden;
        }
        
        body {
            font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
            color: #e0e0e0;
            display: flex;
            flex-direction: column;
        }
        
        #main-container {
            width: 100vw;
            height: 100vh;
            flex: 1;
            position: relative;
            overflow: hidden;
            display: flex;
            flex-direction: column;
        }
        
        #flow-header {
            display: flex;
            flex-direction: column;
            gap: 12px;
            padding: 16px 24px;
            background: linear-gradient(180deg, rgba(26, 32, 44, 0.98) 0%, rgba(20, 26, 38, 0.98) 100%);
            border-bottom: 1px solid rgba(102, 126, 234, 0.2);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
            z-index: 10;
            flex-shrink: 0;
            backdrop-filter: blur(10px);
        }
        
        .interaction-hint {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 4px 10px;
            background: rgba(102, 126, 234, 0.15);
            border: 1px solid rgba(102, 126, 234, 0.3);
            border-radius: 6px;
            color: #94a3b8;
            font-size: 11px;
            font-weight: 600;
            animation: pulse 2s infinite;
        }
        
        @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.6; }
        }
        
        #flow-header h1 {
            font-size: 18px;
            font-weight: 700;
            margin: 0;
            display: flex;
            align-items: center;
            gap: 10px;
            color: #e2e8f0;
        }
        
        .flow-icon {
            width: 32px;
            height: 32px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 16px;
        }
        
        .metadata {
            display: flex;
            gap: 16px;
            flex-wrap: wrap;
            margin-top: 8px;
        }
        
        .metadata-item {
            display: flex;
            flex-direction: column;
            gap: 2px;
        }
        
        .metadata-label {
            font-size: 10px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: #94a3b8;
        }
        
        .metadata-value {
            font-size: 13px;
            font-weight: 600;
            color: #e2e8f0;
        }
        
        .status-badge {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 3px 10px;
            border-radius: 12px;
            font-size: 11px;
            font-weight: 600;
            letter-spacing: 0.3px;
            text-transform: uppercase;
        }
        
        .status-active {
            background: rgba(16, 185, 129, 0.2);
            color: #10b981;
            border: 1px solid rgba(16, 185, 129, 0.3);
        }
        
        .status-draft {
            background: rgba(245, 158, 11, 0.2);
            color: #f59e0b;
            border: 1px solid rgba(245, 158, 11, 0.3);
        }
        
        #diagram-container {
            flex: 1;
            overflow: hidden;
            width: 100%;
            display: flex;
            justify-content: center;
            align-items: flex-start;
            padding: 40px;
            transition: width 0.3s ease;
            position: relative;
            cursor: grab;
        }
        
        #diagram-container.panning {
            cursor: grabbing;
        }

        #diagram-container.with-panel {
            width: calc(100% - 450px);
        }
        
        #flow-diagram {
            width: 100%;
            display: flex;
            justify-content: center;
            align-items: center;
            padding: 20px 20px 100px 20px;
            box-sizing: border-box;
            transition: transform 0.2s ease;
            transform-origin: center center;
        }
        
        .mermaid {
            width: 100%;
            display: flex;
            justify-content: center;
            align-items: center;
        }
        
        /* Enhanced SVG styling for Mermaid nodes */
        .mermaid svg {
            font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif !important;
            max-width: 100%;
            height: auto;
            display: block;
            margin: 0 auto;
        }
        
        .mermaid .node rect,
        .mermaid .node circle,
        .mermaid .node ellipse,
        .mermaid .node polygon,
        .mermaid .node path {
            filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2));
            transition: filter 0.2s ease;
            stroke-width: 1.5px;
        }
        
        .mermaid .node:hover rect,
        .mermaid .node:hover circle,
        .mermaid .node:hover ellipse,
        .mermaid .node:hover polygon,
        .mermaid .node:hover path {
            filter: drop-shadow(0 4px 8px rgba(102, 126, 234, 0.4));
        }
        
        /* Ensure proper padding inside nodes */
        .mermaid .nodeLabel {
            padding: 18px 24px !important;
        }
        
        .mermaid .edgeLabel {
            background-color: rgba(26, 26, 46, 0.9) !important;
            color: #e2e8f0 !important;
            padding: 4px 8px !important;
            border-radius: 6px !important;
            font-weight: 600 !important;
            font-size: 11px !important;
            border: 1px solid rgba(102, 126, 234, 0.3) !important;
        }
        
        .mermaid .flowchart-link,
        .mermaid path.path {
            stroke-width: 1.5px;
            stroke: #64748b;
        }
        
        /* Zoom Controls */
        #zoom-controls {
            position: fixed;
            top: 50%;
            right: 20px;
            transform: translateY(-50%);
            display: flex;
            flex-direction: column;
            gap: 8px;
            z-index: 1000;
        }
        
        .zoom-btn {
            width: 44px;
            height: 44px;
            background: rgba(26, 26, 46, 0.95);
            border: 1px solid rgba(102, 126, 234, 0.3);
            border-radius: 8px;
            color: #e2e8f0;
            font-size: 20px;
            font-weight: 600;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.2s ease;
            backdrop-filter: blur(10px);
        }
        
        .zoom-btn:hover {
            background: rgba(102, 126, 234, 0.3);
            border-color: rgba(102, 126, 234, 0.5);
            transform: scale(1.1);
        }
        
        .zoom-btn:active {
            transform: scale(0.95);
        }
        
        .zoom-level {
            width: 44px;
            height: 32px;
            background: rgba(26, 26, 46, 0.95);
            border: 1px solid rgba(102, 126, 234, 0.3);
            border-radius: 8px;
            color: #667eea;
            font-size: 11px;
            font-weight: 700;
            display: flex;
            align-items: center;
            justify-content: center;
            backdrop-filter: blur(10px);
        }
        
        #legend {
            position: fixed;
            bottom: 0;
            left: 10px;
            right: 10px;
            display: flex;
            gap: 20px;
            flex-wrap: wrap;
            justify-content: center;
            align-items: center;
            padding: 10px 15px;
            background: rgba(255, 255, 255, 0.05);
            backdrop-filter: blur(10px);
            border-radius: 8px 8px 0 0;
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-bottom: none;
            z-index: 100;
        }
        
        .legend-item {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 12px;
            font-weight: 600;
            color: #cbd5e1;
        }
        
        .legend-icon {
            width: 24px;
            height: 20px;
            border-radius: 4px;
            border: 2px solid;
        }
        
        .legend-start {
            background: #2d3748;
            border-color: #10b981;
        }
        
        .legend-screen {
            background: #2d3748;
            border-color: #3b82f6;
        }
        
        .legend-decision {
            background: #2d3748;
            border-color: #f59e0b;
        }
        
        .legend-record {
            background: #2d3748;
            border-color: #8b5cf6;
        }
        
        .legend-assignment {
            background: #2d3748;
            border-color: #06b6d4;
        }
        
        /* Details Panel */
        #details-panel {
            position: fixed;
            top: 0;
            right: -450px;
            width: 450px;
            height: 100vh;
            background: rgba(26, 26, 46, 0.95);
            backdrop-filter: blur(20px);
            border-left: 1px solid rgba(102, 126, 234, 0.3);
            overflow-y: auto;
            transition: right 0.3s ease, opacity 0.3s ease;
            padding: 0;
            opacity: 0;
            z-index: 50;
            box-shadow: -4px 0 24px rgba(0, 0, 0, 0.5);
        }

        #details-panel.open {
            right: 0;
            padding: 24px;
            opacity: 1;
        }

        #details-panel .close-button {
            position: sticky;
            top: 0;
            float: right;
            background: rgba(239, 68, 68, 0.2);
            border: 1px solid #ef4444;
            color: #ef4444;
            padding: 8px 16px;
            border-radius: 6px;
            cursor: pointer;
            font-size: 13px;
            font-weight: 600;
            transition: all 0.2s;
            margin-bottom: 16px;
        }

        #details-panel .close-button:hover {
            background: rgba(239, 68, 68, 0.3);
            transform: scale(1.05);
        }

        #details-panel h2 {
            color: #e2e8f0;
            font-size: 18px;
            font-weight: 700;
            margin-bottom: 16px;
            padding-bottom: 12px;
            border-bottom: 2px solid rgba(102, 126, 234, 0.3);
            clear: both;
        }

        #details-panel .element-type-badge {
            display: inline-block;
            padding: 4px 10px;
            border-radius: 6px;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-left: 8px;
        }

        #details-panel .detail-section {
            margin-bottom: 20px;
        }

        #details-panel .detail-label {
            color: #94a3b8;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 6px;
        }

        #details-panel .detail-value {
            color: #e2e8f0;
            font-size: 13px;
            line-height: 1.6;
            background: rgba(102, 126, 234, 0.1);
            padding: 8px 12px;
            border-radius: 6px;
            border: 1px solid rgba(102, 126, 234, 0.2);
            word-wrap: break-word;
        }

        #details-panel .field-item {
            background: rgba(59, 130, 246, 0.1);
            padding: 10px;
            border-radius: 6px;
            margin-bottom: 8px;
            border: 1px solid rgba(59, 130, 246, 0.2);
        }

        #details-panel .field-name {
            color: #60a5fa;
            font-weight: 600;
            font-size: 13px;
            margin-bottom: 4px;
        }

        #details-panel .field-type {
            color: #94a3b8;
            font-size: 11px;
            font-weight: 600;
        }

        #details-panel .condition-item {
            background: rgba(245, 158, 11, 0.1);
            padding: 10px;
            border-radius: 6px;
            margin-bottom: 8px;
            border: 1px solid rgba(245, 158, 11, 0.2);
        }

        #details-panel .rule-item {
            background: rgba(16, 185, 129, 0.1);
            padding: 10px;
            border-radius: 6px;
            margin-bottom: 8px;
            border: 1px solid rgba(16, 185, 129, 0.2);
        }

        #details-panel .rule-label {
            color: #10b981;
            font-weight: 600;
            font-size: 13px;
            margin-bottom: 6px;
        }
        
        .mermaid .node {
            cursor: pointer !important;
        }
        
        .mermaid .node rect {
            transition: stroke-width 0.2s ease, filter 0.2s ease;
        }
        
        .mermaid .node polygon {
            transition: stroke-width 0.2s ease, filter 0.2s ease;
        }
        
        .mermaid .node:hover rect {
            stroke-width: 3px;
            filter: drop-shadow(0 6px 16px rgba(102, 126, 234, 0.6));
        }
        
        .mermaid .node:hover polygon {
            stroke-width: 3px;
            filter: drop-shadow(0 6px 16px rgba(102, 126, 234, 0.6));
        }
        
        .description {
            background: rgba(59, 130, 246, 0.1);
            border-left: 2px solid #3b82f6;
            padding: 8px 12px;
            border-radius: 6px;
            margin: 8px 0;
        }
        
        .description p {
            color: #94a3b8;
            font-size: 12px;
            line-height: 1.4;
            margin: 0;
        }
        
        .stats {
            display: inline-flex;
            gap: 8px;
            flex-wrap: wrap;
            margin-top: 8px;
        }
        
        .stat-card {
            background: rgba(102, 126, 234, 0.15);
            padding: 6px 12px;
            border-radius: 6px;
            border: 1px solid rgba(102, 126, 234, 0.3);
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        
        .stat-value {
            font-size: 16px;
            font-weight: 700;
            color: #667eea;
        }
        
        .stat-label {
            font-size: 11px;
            font-weight: 600;
            color: #cbd5e1;
        }
    </style>
</head>
<body>
    <div id="main-container">
        <div id="flow-header">
            <h1>
                <div class="flow-icon">⚡</div>
                ${this.escapeHtml(flow.metadata.label)}
            </h1>
            
            ${flow.metadata.description ? `
            <div class="description">
                <p>${this.escapeHtml(flow.metadata.description)}</p>
            </div>
            ` : ''}
            
            <div class="metadata">
                <div class="metadata-item">
                    <span class="metadata-label">Status</span>
                    <span class="metadata-value">
                        <span class="status-badge status-${flow.metadata.status.toLowerCase()}">
                            ${flow.metadata.status === 'Active' ? '✓' : '○'} ${flow.metadata.status}
                        </span>
                    </span>
                </div>
                <div class="metadata-item">
                    <span class="metadata-label">Process Type</span>
                    <span class="metadata-value">${this.escapeHtml(flow.metadata.processType)}</span>
                </div>
                <div class="metadata-item">
                    <span class="metadata-label">API Version</span>
                    <span class="metadata-value">${this.escapeHtml(flow.metadata.apiVersion)}</span>
                </div>
                <div class="metadata-item">
                    <span class="metadata-label">File Name</span>
                    <span class="metadata-value">${this.escapeHtml(flowFileName)}</span>
                </div>
            </div>
            
            <div class="stats">
                <div class="stat-card">
                    <div class="stat-value">${this.countElementsByType(flow, 'screen')}</div>
                    <div class="stat-label">Screens</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${this.countElementsByType(flow, 'decision')}</div>
                    <div class="stat-label">Decisions</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${this.countRecordOperations(flow)}</div>
                    <div class="stat-label">Ops</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${flow.variables.length}</div>
                    <div class="stat-label">Vars</div>
                </div>
                <div class="interaction-hint">
                    👆 Click any element to see details
                </div>
            </div>
        </div>
        
        <div id="diagram-container">
            <div id="flow-diagram">
                <pre class="mermaid">
${mermaidDiagram}
                </pre>
            </div>
        </div>
    </div>
    
    <!-- Zoom Controls -->
    <div id="zoom-controls">
        <button class="zoom-btn" onclick="zoomIn()" title="Zoom In">+</button>
        <div class="zoom-level" id="zoom-level">100%</div>
        <button class="zoom-btn" onclick="zoomOut()" title="Zoom Out">−</button>
        <button class="zoom-btn" onclick="resetZoom()" title="Reset Zoom" style="font-size: 16px;">⟲</button>
    </div>
    
    <div id="legend">
        <div class="legend-item">
            <div class="legend-icon legend-start"></div>
            <span>Start</span>
        </div>
        <div class="legend-item">
            <div class="legend-icon legend-screen"></div>
            <span>Screen</span>
        </div>
        <div class="legend-item">
            <div class="legend-icon legend-decision"></div>
            <span>Decision</span>
        </div>
        <div class="legend-item">
            <div class="legend-icon legend-record"></div>
            <span>Record Operations</span>
        </div>
        <div class="legend-item">
            <div class="legend-icon legend-assignment"></div>
            <span>Assignment</span>
        </div>
    </div>
    
    <!-- Details Panel -->
    <div id="details-panel">
        <button class="close-button" onclick="closeDetails()">✕ Close</button>
        <div id="details-content"></div>
    </div>
    
    <script>
        // Store flow data for JavaScript access
        const flowData = ${JSON.stringify(flow)};
        
        // Create a mapping of sanitized IDs to element names
        const idToElementMap = {};
        flowData.elements.forEach(el => {
            const sanitizedId = el.name.replace(/[^a-zA-Z0-9_]/g, '_');
            idToElementMap[sanitizedId] = el.name;
        });
        
        console.log('ID to Element Map:', idToElementMap);
        console.log('Flow elements:', flowData.elements.map(e => e.name));
        
        mermaid.initialize({ 
            startOnLoad: false,
            theme: 'base',
            themeVariables: {
                primaryColor: '#2d3748',
                primaryTextColor: '#fff',
                primaryBorderColor: '#4a5568',
                lineColor: '#64748b',
                secondaryColor: '#2d3748',
                tertiaryColor: '#2d3748',
                nodeSpacing: 50,
                nodePadding: 20,
                rankSpacing: 50
            },
            flowchart: {
                useMaxWidth: true,
                htmlLabels: true,
                curve: 'basis',
                padding: 20,
                nodeSpacing: 80,
                rankSpacing: 80,
                diagramPadding: 20
            }
        });
        
        // Render the diagram and set up handlers
        mermaid.run().then(() => {
            console.log('Mermaid rendering complete');
            setupClickHandlers();
        });
        
        // Zoom and Pan functionality
        let scale = 1;
        let translateX = 0;
        let translateY = 0;
        let isPanning = false;
        let startX = 0;
        let startY = 0;
        
        const flowDiagram = document.getElementById('flow-diagram');
        const container = document.getElementById('diagram-container');
        const zoomLevelDisplay = document.getElementById('zoom-level');
        
        function updateTransform() {
            flowDiagram.style.transform = 'translate(' + translateX + 'px, ' + translateY + 'px) scale(' + scale + ')';
            zoomLevelDisplay.textContent = Math.round(scale * 100) + '%';
        }
        
        function zoomIn() {
            scale = Math.min(scale + 0.2, 3);
            updateTransform();
        }
        
        function zoomOut() {
            scale = Math.max(scale - 0.2, 0.3);
            updateTransform();
        }
        
        function resetZoom() {
            scale = 1;
            translateX = 0;
            translateY = 0;
            updateTransform();
        }
        
        // Mouse wheel zoom
        container.addEventListener('wheel', (e) => {
            e.preventDefault();
            const delta = e.deltaY > 0 ? -0.1 : 0.1;
            scale = Math.max(0.3, Math.min(3, scale + delta));
            updateTransform();
        }, { passive: false });
        
        // Pan functionality
        container.addEventListener('mousedown', (e) => {
            if (e.target.closest('.node')) return; // Don't pan when clicking on nodes
            isPanning = true;
            startX = e.clientX - translateX;
            startY = e.clientY - translateY;
            container.classList.add('panning');
        });
        
        document.addEventListener('mousemove', (e) => {
            if (!isPanning) return;
            translateX = e.clientX - startX;
            translateY = e.clientY - startY;
            updateTransform();
        });
        
        document.addEventListener('mouseup', () => {
            isPanning = false;
            container.classList.remove('panning');
        });
        
        // Add click handlers after Mermaid renders
        function setupClickHandlers() {
            console.log('=== Setting up click handlers ===');
            
            // Try multiple selectors to find nodes
            const svgElement = document.querySelector('.mermaid svg');
            if (!svgElement) {
                console.error('SVG element not found!');
                return;
            }
            
            console.log('SVG found:', svgElement);
            
            // Get all node groups - try different selectors
            let nodeGroups = svgElement.querySelectorAll('g.node');
            
            if (nodeGroups.length === 0) {
                // Try alternative selector
                nodeGroups = svgElement.querySelectorAll('g[class*="flowchart-"]');
                console.log('Using alternative selector, found:', nodeGroups.length, 'nodes');
            } else {
                console.log('Found', nodeGroups.length, 'nodes with .node selector');
            }
            
            if (nodeGroups.length === 0) {
                console.error('No node groups found in SVG!');
                console.log('SVG innerHTML preview:', svgElement.innerHTML.substring(0, 500));
                return;
            }
            
            let handlersAdded = 0;
            
            nodeGroups.forEach((group, index) => {
                // Make it visually obvious it's clickable
                group.style.cursor = 'pointer';
                
                // Try to get the ID from the group element
                const groupId = group.getAttribute('id');
                console.log('Node ' + index + ': id="' + groupId + '", classes="' + group.className.baseVal + '"');
                
                // Add click handler
                group.addEventListener('click', function(e) {
                    e.stopPropagation();
                    e.preventDefault();
                    
                    console.log('=== CLICK DETECTED ===');
                    console.log('Group ID:', groupId);
                    console.log('Group classes:', this.className.baseVal);
                    
                    // Extract node ID from the id attribute or class
                    let nodeId = null;
                    
                    // Method 1: From id attribute (e.g., "flowchart-Start-123")
                    if (groupId) {
                        const match = groupId.match(/flowchart-(.+?)-\\d+$/);
                        if (match) {
                            nodeId = match[1];
                        }
                    }
                    
                    // Method 2: From class attribute
                    if (!nodeId) {
                        const classes = this.className.baseVal.split(' ');
                        for (const cls of classes) {
                            if (cls.startsWith('flowchart-')) {
                                const match = cls.match(/flowchart-(.+?)-\\d+$/);
                                if (match) {
                                    nodeId = match[1];
                                    break;
                                }
                            }
                        }
                    }
                    
                    console.log('Extracted node ID:', nodeId);
                    
                    if (nodeId && idToElementMap[nodeId]) {
                        const elementName = idToElementMap[nodeId];
                        console.log('Mapped to element:', elementName);
                        showElementDetails(elementName);
                    } else {
                        console.error('Could not map node ID to element');
                        console.log('Node ID:', nodeId);
                        console.log('Available mappings:', idToElementMap);
                    }
                });
                
                handlersAdded++;
            });
            
            console.log('Successfully added ' + handlersAdded + ' click handlers');
        }
        
        function showElementDetails(elementName) {
            console.log('showElementDetails called with:', elementName);
            
            // Find the element by name (exact match)
            const element = flowData.elements.find(el => el.name === elementName);
            
            if (!element) {
                console.error('Element not found for name:', elementName);
                console.error('Available elements:', flowData.elements.map(el => el.name));
                return;
            }
            
            console.log('Found element:', element);
            
            const panel = document.getElementById('details-panel');
            const content = document.getElementById('details-content');
            
            // Build details HTML
            let html = '<h2>' + escapeHtml(element.label);
            
            // Add type badge
            const typeColors = {
                'start': 'background:#10b981;color:#fff',
                'screen': 'background:#3b82f6;color:#fff',
                'decision': 'background:#f59e0b;color:#fff',
                'recordCreate': 'background:#8b5cf6;color:#fff',
                'recordUpdate': 'background:#8b5cf6;color:#fff',
                'recordLookup': 'background:#8b5cf6;color:#fff',
                'assignment': 'background:#06b6d4;color:#fff'
            };
            const typeStyle = typeColors[element.type] || 'background:#64748b;color:#fff';
            html += '<span class="element-type-badge" style="' + typeStyle + '">' + element.type + '</span>';
            html += '</h2>';
            
            // Element Name
            html += '<div class="detail-section">';
            html += '<div class="detail-label">Element Name</div>';
            html += '<div class="detail-value">' + escapeHtml(element.name) + '</div>';
            html += '</div>';
            
            // Description
            if (element.description) {
                html += '<div class="detail-section">';
                html += '<div class="detail-label">Description</div>';
                html += '<div class="detail-value" style="color:#94a3b8;font-style:italic">' + escapeHtml(element.description) + '</div>';
                html += '</div>';
            }
            
            // Object Type (for record operations)
            if (element.object) {
                html += '<div class="detail-section">';
                html += '<div class="detail-label">Salesforce Object</div>';
                html += '<div class="detail-value" style="color:#3b82f6;font-weight:600">' + escapeHtml(element.object) + '</div>';
                html += '</div>';
            }
            
            // Connector
            if (element.connector) {
                html += '<div class="detail-section">';
                html += '<div class="detail-label">Next Element</div>';
                html += '<div class="detail-value">' + escapeHtml(element.connector) + '</div>';
                html += '</div>';
            }
            
            // Screen Fields
            if (element.fields && element.fields.length > 0) {
                html += '<div class="detail-section">';
                html += '<div class="detail-label">Fields (' + element.fields.length + ')</div>';
                element.fields.forEach(field => {
                    html += '<div class="field-item">';
                    html += '<div class="field-name">' + escapeHtml(field.name) + '</div>';
                    
                    // Field Text (Label/Description)
                    if (field.fieldText) {
                        html += '<div class="field-type" style="color:#94a3b8;font-style:italic">' + escapeHtml(field.fieldText) + '</div>';
                    }
                    
                    // Field Type
                    if (field.fieldType) {
                        html += '<div class="field-type">Type: ' + escapeHtml(field.fieldType) + '</div>';
                    }
                    
                    // Data Type
                    if (field.dataType) {
                        html += '<div class="field-type">Data Type: ' + escapeHtml(field.dataType) + '</div>';
                    }
                    
                    // Object Type (for object fields)
                    if (field.objectType) {
                        html += '<div class="field-type">Object: ' + escapeHtml(field.objectType) + '</div>';
                    }
                    
                    // Required Status
                    if (field.isRequired || field.required) {
                        html += '<div class="field-type" style="color:#ef4444;font-weight:600">✓ Required</div>';
                    }
                    
                    // Default Value
                    if (field.defaultValue) {
                        html += '<div class="field-type">Default: ' + escapeHtml(field.defaultValue) + '</div>';
                    }
                    
                    html += '</div>';
                });
                html += '</div>';
            }
            
            // Decision Rules
            if (element.rules && element.rules.length > 0) {
                html += '<div class="detail-section">';
                html += '<div class="detail-label">Decision Rules (' + element.rules.length + ')</div>';
                element.rules.forEach((rule, index) => {
                    html += '<div class="rule-item">';
                    html += '<div class="rule-label">Rule ' + (index + 1) + ': ' + escapeHtml(rule.label) + '</div>';
                    
                    if (rule.conditions && rule.conditions.length > 0) {
                        html += '<div style="margin-top:8px;color:#94a3b8;font-size:11px;font-weight:600">CONDITIONS:</div>';
                        rule.conditions.forEach(cond => {
                            html += '<div class="condition-item" style="margin-top:4px;margin-left:8px">';
                            html += '<div style="font-size:12px;color:#cbd5e1">';
                            html += escapeHtml(cond.leftValue || '') + ' ';
                            html += '<span style="color:#f59e0b;font-weight:600">' + escapeHtml(cond.operator || '') + '</span> ';
                            html += escapeHtml(cond.rightValue || '');
                            html += '</div>';
                            html += '</div>';
                        });
                    }
                    
                    if (rule.connector) {
                        html += '<div style="margin-top:8px;color:#10b981;font-size:11px">→ Next: ' + escapeHtml(rule.connector) + '</div>';
                    }
                    html += '</div>';
                });
                html += '</div>';
            }
            
            // Default Connector for Decisions
            if (element.defaultConnector) {
                html += '<div class="detail-section">';
                html += '<div class="detail-label">Default Path</div>';
                html += '<div class="detail-value">' + escapeHtml(element.defaultConnector) + '</div>';
                html += '</div>';
            }
            
            // Record Create/Update Details
            if (element.inputAssignments && element.inputAssignments.length > 0) {
                html += '<div class="detail-section">';
                html += '<div class="detail-label">Field Assignments (' + element.inputAssignments.length + ')</div>';
                element.inputAssignments.forEach(assignment => {
                    html += '<div class="field-item" style="border-left:3px solid #8b5cf6;padding-left:12px;margin-top:8px">';
                    html += '<div class="field-name" style="color:#e2e8f0;font-weight:600">' + escapeHtml(assignment.field || '') + '</div>';
                    html += '<div class="field-type" style="color:#94a3b8">= ' + escapeHtml(assignment.value || '') + '</div>';
                    html += '</div>';
                });
                html += '</div>';
            }
            
            // Record Lookup Filters
            if (element.filters && element.filters.length > 0) {
                html += '<div class="detail-section">';
                html += '<div class="detail-label">Filters (' + element.filters.length + ')</div>';
                element.filters.forEach(filter => {
                    html += '<div class="condition-item" style="border-left:3px solid #06b6d4;padding-left:12px;margin-top:8px">';
                    html += '<div style="font-size:13px;color:#e2e8f0;font-weight:600">';
                    html += escapeHtml(filter.field || '');
                    html += '</div>';
                    html += '<div style="font-size:12px;color:#94a3b8;margin-top:2px">';
                    html += '<span style="color:#f59e0b;font-weight:600">' + escapeHtml(filter.operator || '') + '</span> ';
                    html += escapeHtml(filter.value || '');
                    html += '</div>';
                    html += '</div>';
                });
                html += '</div>';
            }
            
            content.innerHTML = html;
            panel.classList.add('open');
            document.getElementById('diagram-container').classList.add('with-panel');
        }
        
        function closeDetails() {
            document.getElementById('details-panel').classList.remove('open');
            document.getElementById('diagram-container').classList.remove('with-panel');
        }
        
        function escapeHtml(text) {
            const map = {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#039;'
            };
            return String(text || '').replace(/[&<>"']/g, m => map[m]);
        }
    </script>
</body>
</html>`;
    }
    /**
     * Sanitize node IDs for Mermaid
     */
    sanitizeId(id) {
        return id.replace(/[^a-zA-Z0-9_]/g, '_');
    }
    /**
     * Escape labels for Mermaid
     */
    escapeLabel(label) {
        return label.replace(/"/g, '&quot;');
    }
    /**
     * Escape HTML
     */
    escapeHtml(text) {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
    /**
     * Count elements by type
     */
    countElementsByType(flow, type) {
        return flow.elements.filter(e => e.type === type).length;
    }
    /**
     * Count record operations
     */
    countRecordOperations(flow) {
        return flow.elements.filter(e => e.type === 'recordCreate' ||
            e.type === 'recordUpdate' ||
            e.type === 'recordLookup').length;
    }
}
exports.FlowDiagramGenerator = FlowDiagramGenerator;


/***/ }),
/* 65 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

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
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.FlexipageParser = void 0;
const fs = __importStar(__webpack_require__(4));
const xml2js = __importStar(__webpack_require__(20));
class FlexipageParser {
    /** Check if a file is a Salesforce FlexiPage file */
    isFlexipageFile(filePath) {
        return filePath.endsWith('.flexipage-meta.xml');
    }
    /** Parse a Salesforce FlexiPage XML file into a structured model */
    async parseFlexipageFile(filePath) {
        try {
            const xmlContent = fs.readFileSync(filePath, 'utf-8');
            const parser = new xml2js.Parser({
                explicitArray: false,
                trim: true,
                normalize: true,
                attrkey: 'attr',
                charkey: 'value',
                explicitCharkey: false
            });
            const result = await parser.parseStringPromise(xmlContent);
            const flexi = result.FlexiPage || result.flexipage || result.flexiPage;
            if (!flexi) {
                throw new Error('Invalid FlexiPage XML: Root FlexiPage element not found');
            }
            const metadata = {
                label: flexi.label || flexi.masterLabel || 'Untitled FlexiPage',
                masterLabel: flexi.masterLabel || flexi.label || 'Untitled FlexiPage',
                type: flexi.type || flexi.flexiPageType || 'FlexiPage',
                apiVersion: flexi.apiVersion || '61.0',
                template: this.parseTemplate(flexi.template || flexi.templateName || {}),
                sobjectType: flexi.sobjectType,
                flexiPageRegions: []
            };
            const regions = this.parseRegions(flexi);
            metadata.flexiPageRegions = regions;
            return { metadata, regions };
        }
        catch (error) {
            console.error('Error parsing FlexiPage file:', error);
            throw new Error(`Failed to parse FlexiPage file: ${error}`);
        }
    }
    parseRegions(flexi) {
        const regions = [];
        // Common containers that may hold region definitions
        // Examples seen in the wild:
        // - flexiPageRegions.flexiPageRegion
        // - regions.region
        // - region (direct)
        // Normalize to an array of raw region nodes, then map
        let rawRegions = [];
        const candidateContainers = [
            flexi.flexiPageRegions?.flexiPageRegion || flexi.flexiPageRegions,
            flexi.regions?.region || flexi.regions,
            flexi.region
        ].filter(Boolean);
        if (candidateContainers.length > 0) {
            const first = candidateContainers[0];
            rawRegions = Array.isArray(first) ? first : [first];
        }
        rawRegions.forEach((raw) => {
            const regionName = raw.name || raw.regionName || raw.id || 'Region';
            const mode = raw.mode;
            const type = raw.type || raw.regionType || '';
            const componentInstances = this.parseRegionComponents(raw);
            const itemInstances = this.parseRegionItemInstances(raw);
            regions.push({
                name: regionName,
                mode,
                type,
                itemInstances,
                componentInstances
            });
        });
        return regions;
    }
    parseRegionComponents(region) {
        const components = [];
        // Components may be under componentInstances, components, or items
        // Each item might directly be a componentInstance or wrap it
        let rawItems = [];
        const containers = [
            region.componentInstances?.componentInstance || region.componentInstances,
            region.components?.component || region.components,
            region.items?.item || region.items
        ].filter(Boolean);
        if (containers.length > 0) {
            const first = containers[0];
            rawItems = Array.isArray(first) ? first : [first];
        }
        rawItems.forEach((ri) => {
            const comp = ri.componentInstance || ri.component || ri;
            const componentName = comp.componentName || comp.name || comp.component || '';
            const identifier = comp.identifier || comp.id || comp.componentId || componentName;
            const componentInstanceProperties = this.parseComponentProperties(comp);
            const visibility = this.parseComponentVisibility(comp);
            components.push({ componentName, identifier, componentInstanceProperties, visibility });
        });
        return components;
    }
    parseComponentProperties(comp) {
        const props = [];
        // Known shapes:
        // - componentInstanceProperties.componentInstanceProperty[] with name/value
        // - properties.nameValuePair[] with name/value
        // - properties.property[] or properties[] with key/value
        const pairs = comp.componentInstanceProperties?.componentInstanceProperty
            || comp.componentInstanceProperties
            || comp.properties?.nameValuePair
            || comp.properties?.property
            || comp.properties
            || [];
        const arr = Array.isArray(pairs) ? pairs : [pairs];
        arr.forEach((p) => {
            if (!p)
                return;
            const name = p.name || p.key || p.propertyName || '';
            const type = p.type || p.valueType || undefined;
            const value = this.extractTextValue(p.value?.stringValue || p.value?.value || p.value || p.propertyValue || p.defaultValue || '');
            if (name || value) {
                props.push({ name: String(name), type: type ? String(type) : undefined, value: String(value) });
            }
        });
        return props;
    }
    extractTextValue(value) {
        if (!value)
            return '';
        if (typeof value === 'string')
            return value;
        if (typeof value === 'object') {
            if (value.value)
                return String(value.value);
            if (value._)
                return String(value._);
        }
        return String(value);
    }
    parseTemplate(templateData) {
        if (!templateData) {
            return { name: '', properties: [] };
        }
        const name = typeof templateData === 'string' ? templateData : (templateData.name || templateData.templateName || '');
        const properties = this.parseComponentProperties(templateData.properties || templateData.templateProperties || []);
        return { name, properties };
    }
    parseRegionItemInstances(region) {
        const items = [];
        const container = region.itemInstances?.itemInstance || region.itemInstances || region.items?.item || region.items;
        if (!container)
            return items;
        const arr = Array.isArray(container) ? container : [container];
        arr.forEach((it) => {
            let componentInstance = undefined;
            let fieldInstance = undefined;
            if (it.componentInstance) {
                const comp = it.componentInstance;
                componentInstance = {
                    componentName: comp.componentName || comp.name || comp.component || '',
                    identifier: comp.identifier || comp.id || comp.componentId || (comp.componentName || ''),
                    componentInstanceProperties: this.parseComponentProperties(comp),
                    visibility: this.parseComponentVisibility(comp)
                };
            }
            if (it.fieldInstance) {
                const fi = it.fieldInstance;
                const fieldInstanceProperties = this.parseFieldInstanceProperties(fi.fieldInstanceProperties || fi.properties || []);
                fieldInstance = {
                    fieldInstanceProperties,
                    fieldItem: fi.fieldItem || fi.field || '',
                    identifier: fi.identifier || fi.id || ''
                };
            }
            items.push({
                componentInstance: componentInstance,
                fieldInstance: fieldInstance
            });
        });
        return items;
    }
    parseFieldInstanceProperties(data) {
        const props = [];
        const pairs = data?.fieldInstanceProperty || data || [];
        const arr = Array.isArray(pairs) ? pairs : [pairs];
        arr.forEach((p) => {
            if (!p)
                return;
            const name = p.name || p.key || '';
            const value = this.extractTextValue(p.value?.stringValue || p.value?.value || p.value || p.defaultValue || '');
            if (name || value) {
                props.push({ name: String(name), value: String(value) });
            }
        });
        return props;
    }
    parseComponentVisibility(comp) {
        const vr = comp.visibilityRule || comp.componentVisibility || comp.componentVisibilityRule;
        if (!vr)
            return undefined;
        const conditionsContainer = vr.conditions?.condition || vr.conditions || vr.condition || [];
        const conditionsArr = Array.isArray(conditionsContainer) ? conditionsContainer : [conditionsContainer];
        const conditions = conditionsArr.filter(Boolean).map((c) => ({
            leftValue: this.extractTextValue(c.leftValue || c.leftValueReference || c.left || c.field || ''),
            operator: c.operator || '',
            rightValue: this.extractTextValue(c.rightValue || c.value?.stringValue || c.value || '')
        }));
        const logic = vr.conditionLogic || vr.booleanFilter || vr.logic;
        return { conditionLogic: logic, conditions };
    }
}
exports.FlexipageParser = FlexipageParser;


/***/ }),
/* 66 */
/***/ ((__unused_webpack_module, exports) => {

"use strict";

Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.FlexipagePreviewGenerator = void 0;
class FlexipagePreviewGenerator {
    generateHTML(flexi, fileName) {
        const regionsHTML = flexi.regions.map(region => {
            const comps = (region.componentInstances || []).map(comp => {
                const props = (comp.componentInstanceProperties || []).map(p => `
            <div class=\"prop\"><span class=\"k\">${this.escapeHtml(p.name)}${p.type ? ` <span class=\\\"type\\\">(${this.escapeHtml(p.type)})</span>` : ''}</span><span class=\"v\">${this.escapeHtml(p.value)}</span></div>
        `).join('');
                const vis = comp.visibility && comp.visibility.conditions && comp.visibility.conditions.length > 0 ? `
            <div class=\"visibility\">
              <div class=\"vis-title\">Visibility</div>
              ${comp.visibility.conditionLogic ? `<div class=\\\"logic\\\">${this.escapeHtml(comp.visibility.conditionLogic)}</div>` : ''}
              ${comp.visibility.conditions.map(c => `<div class=\\\"cond\\\">${this.escapeHtml(c.leftValue || '')} <span class=\\\"op\\\">${this.escapeHtml(c.operator || '')}</span> ${this.escapeHtml(c.rightValue || '')}</div>`).join('')}
            </div>
        ` : '';
                return `
          <div class=\"component\">
            <div class=\"component-header\">
              <div class=\"component-name\">${this.escapeHtml(comp.componentName || comp.identifier)}</div>
              ${comp.identifier ? `<div class=\\\"component-type\\\">${this.escapeHtml(comp.identifier)}</div>` : ''}
            </div>
            <div class=\"properties\">${props || '<div class=\"prop empty\">No properties</div>'}</div>
            ${vis}
          </div>
        `;
            }).join('');
            const itemInst = (region.itemInstances || []).map(ii => {
                const field = ii.fieldInstance;
                const comp = ii.componentInstance;
                const fieldProps = (field?.fieldInstanceProperties || []).map(p => `
            <div class=\"prop\"><span class=\"k\">${this.escapeHtml(p.name)}</span><span class=\"v\">${this.escapeHtml(p.value)}</span></div>
        `).join('');
                const compHtml = comp ? `
          <div class=\"component\">
            <div class=\"component-header\">
              <div class=\"component-name\">${this.escapeHtml(comp.componentName || comp.identifier)}</div>
              ${comp.identifier ? `<div class=\\\"component-type\\\">${this.escapeHtml(comp.identifier)}</div>` : ''}
            </div>
            <div class=\"properties\">${(comp.componentInstanceProperties || []).map(p => `
                <div class=\"prop\"><span class=\"k\">${this.escapeHtml(p.name)}${p.type ? ` <span class=\\\"type\\\">(${this.escapeHtml(p.type)})</span>` : ''}</span><span class=\"v\">${this.escapeHtml(p.value)}</span></div>
            `).join('') || '<div class=\"prop empty\">No properties</div>'}</div>
          </div>
        ` : '';
                return `
          <div class=\"item-instance\">
            <div class=\"item-title\">Item Instance</div>
            ${field ? `<div class=\\\"field-block\\\"><div class=\\\"field-title\\\">Field: ${this.escapeHtml(field.fieldItem || '')}</div>${fieldProps || '<div class=\\\"prop empty\\\">No field properties</div>'}</div>` : ''}
            ${compHtml}
          </div>
        `;
            }).join('');
            return `
        <section class=\"region\">
          <div class=\"region-title\">${this.escapeHtml(region.name)}${region.type ? ` <span class=\\\"region-type\\\">(${this.escapeHtml(region.type)})</span>` : ''}</div>
          ${region.mode ? `<div class=\\\"region-sub\\\">Mode: ${this.escapeHtml(region.mode)}</div>` : ''}
          <div class=\"components\">${comps || '<div class=\"empty\">No component instances in this region</div>'}</div>
          ${itemInst}
        </section>
      `;
        }).join('');
        const objectBadge = flexi.metadata.sobjectType ? `
      <div class="meta-item"><span class="label">Object</span><span class="value">${this.escapeHtml(flexi.metadata.sobjectType)}</span></div>
    ` : '';
        const templateBadge = flexi.metadata.template?.name ? `
      <div class="meta-item"><span class="label">Template</span><span class="value">${this.escapeHtml(flexi.metadata.template.name)}</span></div>
    ` : '';
        return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>FlexiPage - ${this.escapeHtml(fileName)}</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; height: 100%; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
      color: #e2e8f0;
    }
    .container { padding: 20px 24px 120px; max-width: 1200px; margin: 0 auto; }
    .header {
      display: flex; flex-direction: column; gap: 10px; margin-bottom: 20px;
      padding: 16px 20px; border: 1px solid rgba(102,126,234,.25); border-radius: 10px;
      background: rgba(255,255,255,0.04); backdrop-filter: blur(8px);
    }
    .title { display: flex; align-items: center; gap: 10px; font-size: 18px; font-weight: 800; }
    .icon { width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg,#22c1c3,#667eea); }
    .subtitle { color: #94a3b8; font-size: 12px; }
    .meta { display: flex; flex-wrap: wrap; gap: 12px; }
    .meta-item { display: flex; gap: 8px; align-items: center; background: rgba(255,255,255,0.05); border: 1px solid rgba(102,126,234,.25); border-radius: 8px; padding: 6px 10px; }
    .label { color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: .4px; }
    .value { color: #e2e8f0; font-size: 13px; font-weight: 700; }
    .grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px;
    }
    .region { border: 1px solid rgba(102,126,234,.25); background: rgba(255,255,255,0.04); border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; }
    .region-title { padding: 12px 14px; font-weight: 700; background: rgba(102,126,234,0.12); border-bottom: 1px solid rgba(102,126,234,.25); }
    .region-sub { padding: 8px 14px; color: #94a3b8; font-size: 12px; border-bottom: 1px dashed rgba(102,126,234,.2); }
    .components { display: flex; flex-direction: column; gap: 10px; padding: 12px; }
    .component { border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 10px; background: rgba(255,255,255,0.03); }
    .component-header { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 8px; }
    .component-name { font-weight: 700; color: #cbd5e1; }
    .component-type { font-size: 11px; color: #60a5fa; font-weight: 700; }
    .properties { display: flex; flex-direction: column; gap: 6px; }
    .prop { display: grid; grid-template-columns: 140px 1fr; gap: 10px; font-size: 12px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); padding: 6px 8px; border-radius: 6px; }
    .prop .k { color: #94a3b8; font-weight: 700; }
    .prop .v { color: #e2e8f0; word-break: break-word; }
    .prop.empty { display: block; padding: 8px 10px; color: #94a3b8; background: rgba(255,255,255,0.03); border: 1px dashed rgba(255,255,255,0.08); text-align: center; }
    .empty { padding: 12px; color: #94a3b8; text-align: center; border: 1px dashed rgba(255,255,255,0.15); border-radius: 8px; background: rgba(255,255,255,0.02); }
    .footer { position: fixed; left: 0; right: 0; bottom: 0; padding: 8px 14px; background: rgba(255,255,255,0.05); border-top: 1px solid rgba(255,255,255,0.12); display: flex; justify-content: center; gap: 16px; font-size: 12px; color: #cbd5e1; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="title"><div class="icon">🧩</div>${this.escapeHtml(flexi.metadata.masterLabel || flexi.metadata.label)}</div>
      <div class="subtitle">${this.escapeHtml(fileName)}</div>
      <div class="meta">
        <div class="meta-item"><span class="label">Type</span><span class="value">${this.escapeHtml(flexi.metadata.type)}</span></div>
        ${objectBadge}
        ${templateBadge}
        <div class="meta-item"><span class="label">API</span><span class="value">${this.escapeHtml(flexi.metadata.apiVersion)}</span></div>
        <div class="meta-item"><span class="label">Regions</span><span class="value">${flexi.regions.length}</span></div>
        <div class="meta-item"><span class="label">Components</span><span class="value">${flexi.regions.reduce((n, r) => n + (r.componentInstances ? r.componentInstances.length : 0) + (r.itemInstances ? r.itemInstances.filter(i => i.componentInstance).length : 0), 0)}</span></div>
      </div>
    </div>

    <div class="grid">
      ${regionsHTML || '<div class="empty">No regions found in this FlexiPage</div>'}
    </div>
  </div>

  <div class="footer">
    <div>Tip: Open different FlexiPages to compare layouts</div>
  </div>
</body>
</html>`;
    }
    escapeHtml(text) {
        return String(text || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
}
exports.FlexipagePreviewGenerator = FlexipagePreviewGenerator;


/***/ }),
/* 67 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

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
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.CustomApplicationParser = void 0;
const fast_xml_parser_1 = __webpack_require__(6);
const fs = __importStar(__webpack_require__(4));
const vscode = __importStar(__webpack_require__(2));
const ObjectParser_1 = __webpack_require__(5);
class CustomApplicationParser {
    constructor() {
        this.parser = new fast_xml_parser_1.XMLParser({
            ignoreAttributes: false,
            attributeNamePrefix: '@_',
            textNodeName: '#text',
            parseTagValue: false,
            trimValues: true
        });
        this.objectParser = new ObjectParser_1.ObjectParser();
    }
    /**
     * Parse a .app-meta.xml file
     */
    async parseApplicationFile(filePath) {
        try {
            const content = fs.readFileSync(filePath, 'utf-8');
            const parsed = this.parser.parse(content);
            if (!parsed.CustomApplication) {
                console.warn(`No CustomApplication found in ${filePath}`);
                return null;
            }
            const app = parsed.CustomApplication;
            const label = app.label || 'Untitled App';
            const description = app.description;
            // Parse tabs
            let tabArray = app.tabs;
            if (!tabArray) {
                return {
                    label,
                    description,
                    tabs: [],
                    filePath
                };
            }
            // Normalize to array if single tab
            if (!Array.isArray(tabArray)) {
                tabArray = [tabArray];
            }
            // Process tabs
            const tabs = [];
            for (const tabName of tabArray) {
                const tab = await this.processTab(tabName);
                tabs.push(tab);
            }
            return {
                label,
                description,
                tabs,
                filePath
            };
        }
        catch (error) {
            console.error(`Error parsing ${filePath}:`, error);
            return null;
        }
    }
    /**
     * Process a single tab to get its display name
     */
    async processTab(tabName) {
        // Check if it's a standard tab
        if (tabName.startsWith('standard-')) {
            const suffix = tabName.substring('standard-'.length);
            return {
                name: tabName,
                displayName: this.formatStandardTabName(suffix),
                isStandard: true
            };
        }
        // It's a custom object tab (e.g., Expense_Submission__c)
        // Try to find the object metadata to get pluralLabel
        const displayName = await this.getObjectPluralLabel(tabName);
        return {
            name: tabName,
            displayName: displayName || this.formatObjectTabName(tabName),
            isStandard: false,
            objectName: tabName
        };
    }
    /**
     * Format standard tab name (e.g., "home" -> "Home")
     */
    formatStandardTabName(suffix) {
        // Capitalize first letter
        return suffix.charAt(0).toUpperCase() + suffix.slice(1);
    }
    /**
     * Format object tab name as fallback (e.g., "Expense_Submission__c" -> "Expense Submissions")
     */
    formatObjectTabName(objectName) {
        // Remove __c suffix and replace underscores with spaces
        let formatted = objectName.replace(/__c$/, '').replace(/_/g, ' ');
        // Simple pluralization (add 's' if doesn't end with 's')
        if (!formatted.endsWith('s')) {
            formatted += 's';
        }
        return formatted;
    }
    /**
     * Get plural label from object metadata
     */
    async getObjectPluralLabel(objectName) {
        try {
            // Find the object file in workspace
            const objectFiles = await vscode.workspace.findFiles(`**/${objectName}.object-meta.xml`, '**/node_modules/**');
            if (objectFiles.length === 0) {
                console.log(`Object file not found for: ${objectName}`);
                return null;
            }
            // Parse the first matching object file
            const objectData = this.objectParser.parseObjectFile(objectFiles[0].fsPath);
            return objectData?.pluralLabel || null;
        }
        catch (error) {
            console.error(`Error getting plural label for ${objectName}:`, error);
            return null;
        }
    }
}
exports.CustomApplicationParser = CustomApplicationParser;


/***/ }),
/* 68 */
/***/ ((__unused_webpack_module, exports) => {

"use strict";

Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.AppPreviewGenerator = void 0;
class AppPreviewGenerator {
    /**
     * Generate HTML for the custom app visualizer
     */
    generateHTML(app, fileName) {
        return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${app.label} - App Visualizer</title>
        <style>
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }

          body {
            font-family: 'Salesforce Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            background-color: #f3f2f2;
            overflow-x: hidden;
          }

          /* Global Header */
          .global-header {
            background-color: #ffffff;
            border-bottom: 1px solid #dddbda;
            box-shadow: 0 2px 2px 0 rgba(0, 0, 0, 0.1);
            height: 48px;
            display: flex;
            align-items: center;
            padding: 0 16px;
            position: sticky;
            top: 0;
            z-index: 1000;
            overflow: hidden;
          }

          .global-header-logo {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-right: 24px;
            min-width: 0;
            flex-shrink: 1;
          }

          .salesforce-logo {
            width: 32px;
            height: 32px;
            min-width: 32px;
            min-height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
          }

          .salesforce-logo img {
            width: 32px;
            height: 32px;
            object-fit: contain;
          }

          .app-launcher {
            display: grid;
            grid-template-columns: repeat(3, 6px);
            gap: 3px;
            cursor: pointer;
            flex-shrink: 0;
          }

          .app-launcher-dot {
            width: 6px;
            height: 6px;
            background-color: #706e6b;
            border-radius: 50%;
          }

          .app-name {
            font-size: 16px;
            font-weight: 400;
            color: #080707;
            margin-left: 12px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: default;
            min-width: 0;
            flex-shrink: 1;
          }

          .global-header-actions {
            margin-left: auto;
            display: flex;
            gap: 12px;
            align-items: center;
            flex-shrink: 0;
            min-width: 0;
          }

          .search-bar {
            position: relative;
            flex: 0 1 auto;
            max-width: 350px;
            min-width: 120px;
            width: 100%;
          }

          .search-input {
            width: 100%;
            height: 32px;
            padding: 0 32px 0 36px;
            border: 1px solid #dddbda;
            border-radius: 4px;
            background-color: #f3f2f2;
            font-size: 13px;
            outline: none;
          }

          .search-input:focus {
            background-color: #ffffff;
            border-color: #1589ee;
          }

          .search-icon {
            position: absolute;
            left: 12px;
            top: 50%;
            transform: translateY(-50%);
            color: #706e6b;
          }

          .header-icons {
            display: flex;
            gap: 8px;
            align-items: center;
            flex-shrink: 0;
          }

          .icon-button {
            width: 32px;
            height: 32px;
            border: none;
            background: transparent;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 4px;
            color: #706e6b;
            font-size: 16px;
          }

          .icon-button:hover {
            background-color: #f3f2f2;
          }

          /* Navigation Bar */
          .nav-bar {
            background-color: #ffffff;
            border-bottom: 1px solid #dddbda;
            display: flex;
            align-items: center;
            padding: 0;
            overflow-x: auto;
            overflow-y: hidden;
          }

          .nav-tabs {
            display: flex;
            height: 100%;
            margin: 0;
            padding: 0;
            list-style: none;
          }

          .nav-tab {
            position: relative;
            cursor: pointer;
            padding: 0 24px;
            height: 42px;
            display: flex;
            align-items: center;
            font-size: 13px;
            color: #3e3e3c;
            border-bottom: 2px solid transparent;
            white-space: nowrap;
            transition: all 0.2s ease;
          }

          .nav-tab:hover {
            background-color: #f3f2f2;
          }

          .nav-tab.active {
            color: #0176d3;
            border-bottom-color: #0176d3;
            font-weight: 600;
            background-color: transparent;
          }

          .nav-tab.active:after {
            content: '';
            position: absolute;
            bottom: -1px;
            left: 0;
            right: 0;
            height: 3px;
            background-color: #0176d3;
          }

          /* Main Content Area */
          .main-content {
            padding: 24px;
            max-width: 1600px;
            margin: 0 auto;
          }

          .content-header {
            margin-bottom: 24px;
          }

          .content-title {
            font-size: 18px;
            font-weight: 700;
            color: #080707;
            margin-bottom: 8px;
          }

          .content-description {
            font-size: 13px;
            color: #706e6b;
            line-height: 1.5;
          }

          /* Tab Content */
          .tab-content {
            display: none;
            animation: fadeIn 0.3s ease-in;
          }

          .tab-content.active {
            display: block;
          }

          @keyframes fadeIn {
            from {
              opacity: 0;
              transform: translateY(10px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }

          .placeholder-content {
            background: white;
            border: 1px solid #dddbda;
            border-radius: 4px;
            padding: 48px;
            text-align: center;
            color: #706e6b;
          }

          .placeholder-icon {
            font-size: 64px;
            margin-bottom: 16px;
            opacity: 0.5;
          }

          .placeholder-text {
            font-size: 14px;
          }

          /* Info Banner */
          .info-banner {
            background-color: #032d60;
            color: #ffffff;
            padding: 12px 24px;
            text-align: center;
            font-size: 12px;
            border-bottom: 1px solid #0176d3;
          }

          .info-banner strong {
            font-weight: 600;
          }

          /* Home Page Layout */
          .home-layout {
            display: grid;
            grid-template-columns: 1fr 2fr 1fr;
            gap: 16px;
            max-width: 1600px;
            margin: 0 auto;
          }

          .home-card {
            background: white;
            border: 1px solid #dddbda;
            border-radius: 4px;
            padding: 0;
            overflow: hidden;
          }

          .card-header {
            padding: 16px;
            border-bottom: 1px solid #dddbda;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }

          .card-title {
            font-size: 14px;
            font-weight: 700;
            color: #080707;
          }

          .card-body {
            padding: 24px;
            text-align: center;
          }

          .card-illustration {
            margin: 0 auto 16px;
            max-width: 300px;
          }

          .card-message {
            font-size: 14px;
            color: #706e6b;
            line-height: 1.5;
            margin-bottom: 16px;
          }

          .card-link {
            color: #0176d3;
            text-decoration: none;
            font-size: 13px;
            font-weight: 600;
          }

          .card-link:hover {
            text-decoration: underline;
          }

          .home-middle {
            grid-column: 2;
          }

          .recent-records-list {
            padding: 0;
            margin: 0;
            list-style: none;
          }

          .recent-record-item {
            padding: 12px 16px;
            border-bottom: 1px solid #f3f2f2;
            display: flex;
            align-items: center;
            gap: 12px;
          }

          .recent-record-item:last-child {
            border-bottom: none;
          }

          .record-icon {
            width: 32px;
            height: 32px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            font-size: 16px;
            background: #f3f2f2;
            color: #706e6b;
          }

          .record-name {
            font-size: 13px;
            color: #0176d3;
            text-decoration: none;
          }

          .record-name:hover {
            text-decoration: underline;
          }

          .empty-message {
            padding: 24px;
            text-align: center;
            color: #706e6b;
            font-size: 13px;
          }

          /* Scrollbar Styling */
          ::-webkit-scrollbar {
            height: 8px;
          }

          ::-webkit-scrollbar-track {
            background: #f1f1f1;
          }

          ::-webkit-scrollbar-thumb {
            background: #c9c7c5;
            border-radius: 4px;
          }

          ::-webkit-scrollbar-thumb:hover {
            background: #706e6b;
          }
        </style>
      </head>
      <body>
        <!-- Info Banner -->
        <div class="info-banner">
          <strong>App Preview:</strong> ${fileName} • This is a visualization of your Salesforce custom app metadata
        </div>

        <!-- Global Header -->
        <div class="global-header">
          <div class="global-header-logo">
            <div class="app-launcher">
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
              <div class="app-launcher-dot"></div>
            </div>
            <div class="salesforce-logo">
              <img src="https://a.sfdcstatic.com/shared/images/c360-nav/salesforce-no-type-logo.svg" alt="Salesforce" />
            </div>
            <span class="app-name" title="${app.label}">${app.label}</span>
          </div>

          <div class="global-header-actions">
            <div class="search-bar">
              <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>
              </svg>
              <input type="text" class="search-input" placeholder="Search..." />
            </div>
            <div class="header-icons">
              <button class="icon-button">➕</button>
              <button class="icon-button">❓</button>
              <button class="icon-button">🔔</button>
              <button class="icon-button">⚙️</button>
              <button class="icon-button">👤</button>
            </div>
          </div>
        </div>

        <!-- Navigation Bar with Tabs -->
        <nav class="nav-bar">
          <ul class="nav-tabs">
            ${this.generateTabsHTML(app.tabs)}
          </ul>
        </nav>

        <!-- Main Content -->
        <div class="main-content">
          ${this.generateTabContentsHTML(app)}
        </div>

        <script>
          // Tab switching functionality
          const tabs = document.querySelectorAll('.nav-tab');
          const tabContents = document.querySelectorAll('.tab-content');

          tabs.forEach((tab, index) => {
            tab.addEventListener('click', () => {
              // Remove active class from all tabs and contents
              tabs.forEach(t => t.classList.remove('active'));
              tabContents.forEach(c => c.classList.remove('active'));

              // Add active class to clicked tab and corresponding content
              tab.classList.add('active');
              tabContents[index].classList.add('active');
            });
          });
        </script>
      </body>
      </html>
    `;
    }
    /**
     * Generate HTML for navigation tabs
     */
    generateTabsHTML(tabs) {
        return tabs
            .map((tab, index) => {
            const activeClass = index === 0 ? 'active' : '';
            return `<li class="nav-tab ${activeClass}" data-tab="${index}">${tab.displayName}</li>`;
        })
            .join('');
    }
    /**
     * Generate HTML for tab contents
     */
    generateTabContentsHTML(app) {
        return app.tabs
            .map((tab, index) => {
            const activeClass = index === 0 ? 'active' : '';
            const content = this.getTabContentHTML(tab, app);
            return `
          <div class="tab-content ${activeClass}">
            ${content}
          </div>
        `;
        })
            .join('');
    }
    /**
     * Generate content for individual tab
     */
    getTabContentHTML(tab, app) {
        // For standard home tab, show home page layout
        if (tab.name === 'standard-home') {
            return `
        <div class="home-layout">
          <!-- Left Column -->
          <div>
            <!-- Recent Items Card -->
            <div class="home-card" style="margin-bottom: 16px;">
              <div class="card-header">
                <span class="card-title">Recent Items (0)</span>
              </div>
            </div>

            <!-- Today's Tasks Card -->
            <div class="home-card" style="margin-bottom: 16px;">
              <div class="card-header">
                <span class="card-title">Today's Tasks</span>
              </div>
              <div class="card-body">
                <div class="card-illustration">
                  <svg viewBox="0 0 380 200" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      <linearGradient id="skyGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" style="stop-color:#B3E5FC;stop-opacity:0.3" />
                        <stop offset="100%" style="stop-color:#E1F5FE;stop-opacity:0.1" />
                      </linearGradient>
                    </defs>
                    <rect width="380" height="200" fill="url(#skyGradient)"/>
                    <path d="M0 140 Q50 130 100 135 T200 140 T300 135 T380 140 L380 200 L0 200 Z" fill="#B3E5FC" opacity="0.2"/>
                    <circle cx="320" cy="40" r="25" fill="#81D4FA" opacity="0.4"/>
                    <circle cx="320" cy="40" r="18" fill="#4FC3F7" opacity="0.3"/>
                    <path d="M40 160 L40 120 L60 120 L60 160" fill="#64B5F6" opacity="0.6"/>
                    <path d="M45 140 L55 140 L50 135 Z" fill="#42A5F5"/>
                    <rect x="70" y="130" width="30" height="30" fill="#81D4FA" opacity="0.5"/>
                    <circle cx="85" cy="135" r="8" fill="#4FC3F7"/>
                    <path d="M120 160 L140 120 L160 160" fill="#90CAF9" opacity="0.6"/>
                    <circle cx="200" cy="100" r="15" fill="#64B5F6" opacity="0.4"/>
                    <path d="M240 160 L240 130 Q240 120 250 120 L260 120 L260 160" fill="#81D4FA" opacity="0.5"/>
                  </svg>
                </div>
                <p class="card-message">Nothing due today. Be a go-getter, and check back soon.</p>
                <a href="#" class="card-link">View All</a>
              </div>
            </div>

            <!-- Today's Events Card -->
            <div class="home-card">
              <div class="card-header">
                <span class="card-title">Today's Events</span>
              </div>
              <div class="card-body">
                <div class="card-illustration">
                  <svg viewBox="0 0 380 200" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      <linearGradient id="skyGradient2" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" style="stop-color:#B3E5FC;stop-opacity:0.3" />
                        <stop offset="100%" style="stop-color:#E1F5FE;stop-opacity:0.1" />
                      </linearGradient>
                    </defs>
                    <rect width="380" height="200" fill="url(#skyGradient2)"/>
                    <path d="M0 150 Q50 145 100 148 T200 150 T300 145 T380 150 L380 200 L0 200 Z" fill="#B3E5FC" opacity="0.2"/>
                    <circle cx="200" cy="50" r="30" fill="#81D4FA" opacity="0.3"/>
                    <circle cx="200" cy="50" r="20" fill="#4FC3F7" opacity="0.2"/>
                    <circle cx="200" cy="50" r="10" fill="#29B6F6" opacity="0.3"/>
                    <path d="M60 180 L70 140 L80 150 L90 130 L100 180" fill="#90CAF9" opacity="0.5"/>
                    <path d="M280 180 L290 150 L300 160 L310 145 L320 180" fill="#90CAF9" opacity="0.5"/>
                    <path d="M140 180 L140 160 L145 155 L150 160 L150 180" fill="#64B5F6" opacity="0.6"/>
                    <path d="M240 180 L240 155 L245 150 L250 155 L250 180" fill="#64B5F6" opacity="0.6"/>
                  </svg>
                </div>
                <p class="card-message">Looks like you're free and clear the rest of the day.</p>
                <a href="#" class="card-link">View Calendar</a>
              </div>
            </div>
          </div>

          <!-- Middle Column -->
          <div class="home-middle">
            <div class="home-card">
              <div class="card-header">
                <span class="card-title">All</span>
                <a href="#" class="card-link">More</a>
              </div>
              <div class="card-body">
                <div style="display: flex; align-items: center; gap: 12px; justify-content: center;">
                  <div style="width: 48px; height: 48px; background: #78C540; border-radius: 50%; display: flex; align-items: center; justify-content: center;">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                    </svg>
                  </div>
                  <div style="text-align: left; flex: 1;">
                    <div style="font-weight: 600; font-size: 14px; color: #080707;">All</div>
                    <div style="font-size: 13px; color: #706e6b;">0 items, sorted by Name</div>
                  </div>
                </div>
                <p style="margin-top: 24px; color: #706e6b; font-size: 13px;">There's nothing in All yet.<br>When records are added to this list view, you'll see them here.</p>
              </div>
            </div>
          </div>

          <!-- Right Column -->
          <div>
            <div class="home-card">
              <div class="card-header">
                <span class="card-title">Recent Records</span>
                <a href="#" class="card-link">View All</a>
              </div>
              <div class="empty-message">
                No recent records. Check back later.
              </div>
            </div>
          </div>
        </div>
      `;
        }
        // For object tabs
        if (tab.objectName) {
            return `
        <div class="content-header">
          <h1 class="content-title">${tab.displayName}</h1>
          <p class="content-description">Object: ${tab.objectName}</p>
        </div>
        <div class="placeholder-content">
          <div class="placeholder-icon">📋</div>
          <p class="placeholder-text">List view for ${tab.displayName} would appear here</p>
        </div>
      `;
        }
        // Default content
        return `
      <div class="content-header">
        <h1 class="content-title">${tab.displayName}</h1>
      </div>
      <div class="placeholder-content">
        <div class="placeholder-icon">📄</div>
        <p class="placeholder-text">Tab content would appear here</p>
      </div>
    `;
    }
}
exports.AppPreviewGenerator = AppPreviewGenerator;


/***/ }),
/* 69 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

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
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.PermissionSetParser = void 0;
const fast_xml_parser_1 = __webpack_require__(6);
const fs = __importStar(__webpack_require__(4));
const path = __importStar(__webpack_require__(3));
class PermissionSetParser {
    constructor() {
        this.parser = new fast_xml_parser_1.XMLParser({
            ignoreAttributes: false,
            attributeNamePrefix: '@_',
            textNodeName: '#text',
            parseTagValue: false,
            trimValues: true
        });
    }
    /**
     * Extract permission set name from filename
     * e.g., "Recruitment_Screening_Flow_Execute.permissionset-meta.xml" -> "Recruitment_Screening_Flow_Execute"
     */
    extractPermissionSetName(filePath) {
        const fileName = path.basename(filePath);
        return fileName.replace('.permissionset-meta.xml', '');
    }
    /**
     * Parse boolean value from XML (handles both string and boolean)
     */
    parseBoolean(value) {
        if (typeof value === 'boolean') {
            return value;
        }
        if (typeof value === 'string') {
            return value.toLowerCase() === 'true';
        }
        return false;
    }
    /**
     * Parse a single .permissionset-meta.xml file
     */
    parsePermissionSetFile(filePath) {
        try {
            const content = fs.readFileSync(filePath, 'utf-8');
            const parsed = this.parser.parse(content);
            if (!parsed.PermissionSet) {
                console.warn(`No PermissionSet found in ${filePath}`);
                return null;
            }
            const permSet = parsed.PermissionSet;
            const name = this.extractPermissionSetName(filePath);
            // Parse Flow Accesses
            const flowAccesses = [];
            if (permSet.flowAccesses) {
                const flowArray = Array.isArray(permSet.flowAccesses)
                    ? permSet.flowAccesses
                    : [permSet.flowAccesses];
                flowArray.forEach((flow) => {
                    flowAccesses.push({
                        enabled: this.parseBoolean(flow.enabled),
                        flow: flow.flow || ''
                    });
                });
            }
            // Parse Object Permissions
            const objectPermissions = [];
            if (permSet.objectPermissions) {
                const objArray = Array.isArray(permSet.objectPermissions)
                    ? permSet.objectPermissions
                    : [permSet.objectPermissions];
                objArray.forEach((obj) => {
                    objectPermissions.push({
                        object: obj.object || '',
                        allowCreate: this.parseBoolean(obj.allowCreate),
                        allowDelete: this.parseBoolean(obj.allowDelete),
                        allowEdit: this.parseBoolean(obj.allowEdit),
                        allowRead: this.parseBoolean(obj.allowRead),
                        modifyAllRecords: this.parseBoolean(obj.modifyAllRecords),
                        viewAllRecords: this.parseBoolean(obj.viewAllRecords)
                    });
                });
            }
            // Parse Field Permissions
            const fieldPermissions = [];
            if (permSet.fieldPermissions) {
                const fieldArray = Array.isArray(permSet.fieldPermissions)
                    ? permSet.fieldPermissions
                    : [permSet.fieldPermissions];
                fieldArray.forEach((field) => {
                    const fullFieldName = field.field || '';
                    const parts = fullFieldName.split('.');
                    fieldPermissions.push({
                        field: fullFieldName,
                        editable: this.parseBoolean(field.editable),
                        readable: this.parseBoolean(field.readable),
                        objectName: parts.length > 1 ? parts[0] : undefined,
                        fieldName: parts.length > 1 ? parts[1] : fullFieldName
                    });
                });
            }
            // Parse User Permissions
            const userPermissions = [];
            if (permSet.userPermissions) {
                const userArray = Array.isArray(permSet.userPermissions)
                    ? permSet.userPermissions
                    : [permSet.userPermissions];
                userArray.forEach((user) => {
                    userPermissions.push({
                        name: user.name || '',
                        enabled: this.parseBoolean(user.enabled)
                    });
                });
            }
            return {
                name,
                label: permSet.label || name,
                description: permSet.description,
                license: permSet.license,
                filePath,
                flowAccesses,
                objectPermissions,
                fieldPermissions,
                userPermissions,
                hasFlowPermissions: flowAccesses.length > 0,
                hasObjectPermissions: objectPermissions.length > 0,
                hasFieldPermissions: fieldPermissions.length > 0,
                hasUserPermissions: userPermissions.length > 0
            };
        }
        catch (error) {
            console.error(`Error parsing ${filePath}:`, error);
            return null;
        }
    }
    /**
     * Parse multiple permission set files
     */
    parsePermissionSets(filePaths) {
        const permissionSets = [];
        for (const filePath of filePaths) {
            const permSet = this.parsePermissionSetFile(filePath);
            if (permSet) {
                permissionSets.push(permSet);
            }
        }
        return permissionSets;
    }
    /**
     * Group field permissions by object
     */
    groupFieldPermissionsByObject(permSet) {
        const grouped = new Map();
        permSet.fieldPermissions.forEach(field => {
            const objectName = field.objectName || 'Unknown';
            if (!grouped.has(objectName)) {
                grouped.set(objectName, []);
            }
            grouped.get(objectName).push(field);
        });
        return grouped;
    }
}
exports.PermissionSetParser = PermissionSetParser;


/***/ }),
/* 70 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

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
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.MetadataVisualizerPanel = void 0;
const vscode = __importStar(__webpack_require__(2));
const fs = __importStar(__webpack_require__(4));
const ERDPanel_1 = __webpack_require__(71);
const PermissionSetPanel_1 = __webpack_require__(73);
const PermissionSetWriter_1 = __webpack_require__(74);
/**
 * Main panel for visualizing Salesforce metadata
 * Supports multiple visualization types (ERD, flows, validation rules, etc.)
 */
class MetadataVisualizerPanel {
    constructor(panel) {
        this._disposables = [];
        this._panel = panel;
        this._erdPanel = new ERDPanel_1.ERDPanel();
        this._permissionSetPanel = new PermissionSetPanel_1.PermissionSetPanel();
        // Handle panel disposal
        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);
        // Handle messages from the webview
        this._panel.webview.onDidReceiveMessage(async (message) => {
            switch (message.type) {
                case 'savePermissionSet':
                    await this.handleSavePermissionSet(message.data, message.filePath);
                    break;
            }
        }, null, this._disposables);
    }
    /**
     * Create or show the metadata visualizer panel
     * Always opens in ViewColumn.Two (right side) as a separate section
     */
    static createOrShow(extensionUri) {
        console.log('🔷 createOrShow called, currentPanel exists:', !!MetadataVisualizerPanel.currentPanel);
        // If we already have a panel, just reveal it (don't move it)
        if (MetadataVisualizerPanel.currentPanel) {
            console.log('🔷 Reusing existing panel, revealing it');
            // Reveal the panel in its current location without changing focus
            MetadataVisualizerPanel.currentPanel._panel.reveal(undefined, true);
            return MetadataVisualizerPanel.currentPanel;
        }
        console.log('🔷 Creating new panel');
        // Create a new panel in ViewColumn.Two (right side)
        // Use ViewColumn.Beside to open beside the active editor
        const panel = vscode.window.createWebviewPanel('salesforceMetadataVisualizer', '🔷 Metadata Visualizer', { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, {
            enableScripts: true,
            retainContextWhenHidden: true,
            localResourceRoots: [extensionUri]
        });
        MetadataVisualizerPanel.currentPanel = new MetadataVisualizerPanel(panel);
        console.log('🔷 New panel created and set as currentPanel');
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
    /**
     * Show LWC interactive preview
     */
    showLwcPreview(previewUrl, componentName) {
        this._panel.title = `⚡ ${componentName} - LWC Preview`;
        this._panel.webview.html = this.getLwcPreviewHTML(previewUrl, componentName);
    }
    /**
     * Show custom app preview
     */
    showApp(appHTML) {
        this._panel.webview.html = appHTML;
    }
    /**
     * Show Permission Set visualization
     */
    showPermissionSet(permSet, filePath) {
        // Keep the original panel title "Metadata Visualizer" like other metadata types
        const html = this._permissionSetPanel.generatePermissionSetView(permSet, filePath);
        this._panel.webview.html = html;
    }
    /**
     * Handle saving permission set changes
     */
    async handleSavePermissionSet(permSetData, filePath) {
        try {
            if (!filePath) {
                throw new Error('File path is required to save changes');
            }
            // Convert permission set data to XML
            const writer = new PermissionSetWriter_1.PermissionSetWriter();
            const xml = writer.generateXML(permSetData);
            // Write to file
            fs.writeFileSync(filePath, xml, 'utf-8');
            // Send success message to webview
            this._panel.webview.postMessage({
                type: 'saveDone'
            });
            // Show success notification
            vscode.window.showInformationMessage('✅ Permission Set saved successfully!');
            console.log('Permission set saved to:', filePath);
        }
        catch (error) {
            console.error('Error saving permission set:', error);
            // Send error message to webview
            this._panel.webview.postMessage({
                type: 'saveError',
                error: error instanceof Error ? error.message : 'Unknown error'
            });
            // Show error notification
            vscode.window.showErrorMessage(`Failed to save Permission Set: ${error instanceof Error ? error.message : error}`);
        }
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
    getLwcPreviewHTML(previewUrl, componentName) {
        return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>LWC Preview - ${componentName}</title>
        <style>
          body {
            margin: 0;
            padding: 0;
            background-color: #ffffff;
            height: 100vh;
            overflow: hidden;
          }
          iframe {
            width: 100%;
            height: 100%;
            border: none;
            display: block;
          }
        </style>
      </head>
      <body>
        <iframe id="preview-frame" src="${previewUrl}" title="LWC Preview"></iframe>
        <script>
          // Auto-reload on file changes
          const vscode = acquireVsCodeApi();
          window.addEventListener('message', (event) => {
            const message = event.data;
            if (message.type === 'reload') {
              document.getElementById('preview-frame').contentWindow.location.reload();
            }
          });
        </script>
      </body>
      </html>
    `;
    }
    dispose() {
        console.log('🔷 Disposing panel, clearing currentPanel');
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
MetadataVisualizerPanel.PANEL_VIEW_TYPE = 'salesforceMetadataVisualizer';


/***/ }),
/* 71 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {

"use strict";

Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ERDPanel = void 0;
const DiagramGenerator_1 = __webpack_require__(72);
/**
 * ERD Panel - Generates ERD (Entity Relationship Diagram) visualizations
 * This class is responsible for generating ERD-specific HTML content
 * and does not manage the webview panel lifecycle
 */
class ERDPanel {
    constructor() {
        this._diagramGenerator = new DiagramGenerator_1.DiagramGenerator();
    }
    /**
     * Generate ERD view HTML for Salesforce objects
     * @param objects All Salesforce objects to visualize
     * @param highlightedObject Optional object name to highlight
     * @returns HTML string for the ERD visualization
     */
    generateERDView(objects, highlightedObject) {
        const mermaidCode = this._diagramGenerator.generateMermaidERD(objects, highlightedObject);
        const html = this._diagramGenerator.generateHTML(mermaidCode, objects, highlightedObject);
        return html;
    }
}
exports.ERDPanel = ERDPanel;


/***/ }),
/* 72 */
/***/ ((__unused_webpack_module, exports) => {

"use strict";

Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.DiagramGenerator = void 0;
class DiagramGenerator {
    /**
     * Generate Mermaid Class diagram from Salesforce objects (user-friendly view)
     * @param objects All parsed Salesforce objects
     * @param highlightedObject The object currently being viewed (to highlight)
     */
    generateMermaidClassDiagram(objects, highlightedObject) {
        let mermaid = 'classDiagram\n';
        // Add each object as a class with its fields
        objects.forEach(obj => {
            const className = this.sanitizeForMermaid(obj.name);
            mermaid += `    class ${className} {\n`;
            // Add fields with types
            if (obj.fields && obj.fields.length > 0) {
                const fieldsToShow = obj.fields.slice(0, 8); // Limit to 8 fields for readability
                fieldsToShow.forEach(field => {
                    const fieldType = this.getSimplifiedType(field.type);
                    const fieldName = field.fullName.replace(/__c$/, ''); // Remove __c for readability
                    const required = field.required ? '+' : '-'; // + for required, - for optional
                    mermaid += `        ${required}${fieldName} ${fieldType}\n`;
                });
                if (obj.fields.length > 8) {
                    mermaid += `        +more_fields (${obj.fields.length - 8})\n`;
                }
            }
            else {
                mermaid += `        +id String\n`;
            }
            mermaid += `    }\n`;
        });
        // Add relationships
        const relationships = this.getAllRelationships(objects);
        relationships.forEach(rel => {
            const fromObj = this.sanitizeForMermaid(rel.fromObject);
            const toObj = this.sanitizeForMermaid(rel.toObject);
            const fieldName = rel.fieldName.replace(/__c$/, '');
            // Determine relationship type
            if (rel.type === 'MasterDetail') {
                mermaid += `    ${toObj} "1" *-- "many" ${fromObj} : ${fieldName}\n`;
            }
            else {
                mermaid += `    ${toObj} "1" o-- "0..many" ${fromObj} : ${fieldName}\n`;
            }
        });
        return mermaid;
    }
    /**
     * Simplify field types for better readability
     */
    getSimplifiedType(type) {
        const typeMap = {
            'MasterDetail': 'Relationship',
            'Lookup': 'Relationship',
            'Text': 'Text',
            'LongTextArea': 'Long Text',
            'Number': 'Number',
            'Currency': 'Currency',
            'Date': 'Date',
            'DateTime': 'Date/Time',
            'Checkbox': 'Boolean',
            'Picklist': 'Picklist',
            'Email': 'Email',
            'Phone': 'Phone',
            'Url': 'URL'
        };
        return typeMap[type] || type;
    }
    /**
     * Generate Mermaid ERD diagram from Salesforce objects
     * @param objects All parsed Salesforce objects
     * @param highlightedObject The object currently being viewed (to highlight)
     */
    generateMermaidERD(objects, highlightedObject) {
        const relationships = this.getAllRelationships(objects);
        const objectNames = objects.map(obj => obj.name);
        let mermaid = 'erDiagram\n';
        // Add relationships
        if (relationships.length === 0) {
            // If no relationships, just list the objects
            objectNames.forEach(objName => {
                const displayName = this.sanitizeForMermaid(objName);
                mermaid += `    ${displayName} {\n`;
                mermaid += `        string name\n`;
                mermaid += `    }\n`;
            });
        }
        else {
            // Add relationships with cardinality
            const addedRelationships = new Set();
            relationships.forEach(rel => {
                const fromObj = this.sanitizeForMermaid(rel.fromObject);
                const toObj = this.sanitizeForMermaid(rel.toObject);
                const relKey = `${fromObj}-${toObj}-${rel.fieldName}`;
                // Avoid duplicate relationships
                if (addedRelationships.has(relKey)) {
                    return;
                }
                addedRelationships.add(relKey);
                // Determine cardinality based on relationship type
                let cardinality;
                if (rel.type === 'MasterDetail') {
                    // fromObject (child) }|--|| toObject (parent)
                    // Child many-to-one parent (required)
                    cardinality = '}|--||';
                }
                else {
                    // Lookup: fromObject (child) }o--|| toObject (parent)
                    // Child many-to-one parent (optional)
                    cardinality = '}o--||';
                }
                const label = `"${rel.type}: ${rel.fieldName}"`;
                mermaid += `    ${fromObj} ${cardinality} ${toObj} : ${label}\n`;
            });
            // Add standalone objects (no relationships)
            const objectsInRelationships = new Set();
            relationships.forEach(rel => {
                objectsInRelationships.add(rel.fromObject);
                objectsInRelationships.add(rel.toObject);
            });
            objectNames.forEach(objName => {
                if (!objectsInRelationships.has(objName)) {
                    const displayName = this.sanitizeForMermaid(objName);
                    mermaid += `    ${displayName} {\n`;
                    mermaid += `        string id\n`;
                    mermaid += `    }\n`;
                }
            });
        }
        return mermaid;
    }
    /**
     * Collect all relationships from all objects
     */
    getAllRelationships(objects) {
        const allRelationships = [];
        objects.forEach(obj => {
            allRelationships.push(...obj.relationships);
        });
        return allRelationships;
    }
    /**
     * Sanitize object names for Mermaid (keep __c, only remove truly invalid chars)
     */
    sanitizeForMermaid(name) {
        // Keep __c suffix, only replace truly problematic characters
        // Mermaid accepts alphanumeric and underscores
        return name.replace(/[^a-zA-Z0-9_]/g, '_');
    }
    /**
     * Generate HTML with Mermaid diagram and styling for highlighted object
     */
    generateHTML(mermaidCode, objects, highlightedObject) {
        const sanitizedHighlight = highlightedObject ? this.sanitizeForMermaid(highlightedObject) : '';
        // Generate both diagram types
        const erdDiagram = this.generateMermaidERD(objects, highlightedObject);
        const classDiagram = this.generateMermaidClassDiagram(objects, highlightedObject);
        // Create a map of sanitized names to full object data for click handling
        const objectDataMap = {};
        // Add all objects with metadata
        objects.forEach(obj => {
            const sanitized = this.sanitizeForMermaid(obj.name);
            // Store with sanitized name (primary key)
            objectDataMap[sanitized] = obj;
            // Also store with original name if different
            if (sanitized !== obj.name) {
                objectDataMap[obj.name] = obj;
            }
            // Store without __c suffix for standard objects or alternate matching
            const withoutSuffix = obj.name.replace(/__c$/, '');
            if (withoutSuffix !== sanitized && withoutSuffix !== obj.name) {
                objectDataMap[withoutSuffix] = obj;
            }
            // Store lowercase variants for case-insensitive matching
            objectDataMap[sanitized.toLowerCase()] = obj;
            objectDataMap[obj.name.toLowerCase()] = obj;
        });
        // Add referenced objects that don't have metadata files (like standard objects)
        const relationships = this.getAllRelationships(objects);
        const referencedObjects = new Set();
        relationships.forEach(rel => {
            referencedObjects.add(rel.toObject);
        });
        referencedObjects.forEach(refObjName => {
            // Only add if not already in the map
            const sanitized = this.sanitizeForMermaid(refObjName);
            if (!objectDataMap[sanitized] && !objectDataMap[refObjName]) {
                // Create a minimal object entry for referenced objects without metadata
                const minimalObj = {
                    name: refObjName,
                    label: refObjName.replace(/__c$/, '').replace(/_/g, ' '),
                    filePath: '',
                    fields: [],
                    relationships: []
                };
                objectDataMap[sanitized] = minimalObj;
                objectDataMap[refObjName] = minimalObj;
                objectDataMap[sanitized.toLowerCase()] = minimalObj;
                objectDataMap[refObjName.toLowerCase()] = minimalObj;
                // Also store without __c suffix
                const withoutSuffix = refObjName.replace(/__c$/, '');
                if (withoutSuffix !== sanitized && withoutSuffix !== refObjName) {
                    objectDataMap[withoutSuffix] = minimalObj;
                }
            }
        });
        return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Salesforce Metadata Visualizer</title>
        <script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
        <style>
          * {
            box-sizing: border-box;
          }

          html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            height: 100%;
            overflow: hidden;
          }

          body {
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
            color: #e0e0e0;
            font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            display: flex;
            flex-direction: column;
          }

          #main-container {
            width: 100vw;
            height: calc(100vh - 80px);
            flex: 1;
            position: relative;
            overflow: hidden;
            display: flex;
            flex-direction: column;
          }

          /* Diagram Toggle Buttons */
          #diagram-toggle {
            display: flex;
            gap: 12px;
            padding: 20px 24px;
            background: linear-gradient(180deg, rgba(26, 32, 44, 0.98) 0%, rgba(20, 26, 38, 0.98) 100%);
            border-bottom: 1px solid rgba(102, 126, 234, 0.2);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
            z-index: 10;
            flex-shrink: 0;
            backdrop-filter: blur(10px);
          }

          .toggle-btn {
            position: relative;
            padding: 12px 24px;
            background: rgba(45, 55, 72, 0.6);
            border: 2px solid rgba(255, 255, 255, 0.08);
            border-radius: 10px;
            color: #94a3b8;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.35s cubic-bezier(0.4, 0, 0.2, 1);
            display: flex;
            align-items: center;
            gap: 10px;
            overflow: hidden;
            letter-spacing: 0.3px;
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
          }
          
          .toggle-btn::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: linear-gradient(135deg, rgba(102, 126, 234, 0.1) 0%, rgba(118, 75, 162, 0.1) 100%);
            opacity: 0;
            transition: opacity 0.35s ease;
            z-index: -1;
          }

          .toggle-btn:hover {
            background: rgba(55, 65, 82, 0.8);
            border-color: rgba(102, 126, 234, 0.4);
            color: #e2e8f0;
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(102, 126, 234, 0.2);
          }
          
          .toggle-btn:hover::before {
            opacity: 1;
          }

          .toggle-btn.active {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border-color: rgba(255, 255, 255, 0.3);
            color: white;
            box-shadow: 0 6px 20px rgba(102, 126, 234, 0.5), 0 0 0 3px rgba(102, 126, 234, 0.1);
            transform: translateY(0);
          }
          
          .toggle-btn.active::after {
            content: '';
            position: absolute;
            bottom: -2px;
            left: 50%;
            transform: translateX(-50%);
            width: 60%;
            height: 3px;
            background: linear-gradient(90deg, transparent, white, transparent);
            border-radius: 2px 2px 0 0;
            box-shadow: 0 0 8px rgba(255, 255, 255, 0.6);
          }
          
          .toggle-btn:active {
            transform: translateY(0) scale(0.98);
          }

          #diagram-container {
            flex: 1;
            overflow: auto;
            width: 100%;
            display: flex;
            justify-content: center;
            align-items: center;
            padding: 20px;
            transition: width 0.3s ease;
            position: relative;
          }

          #diagram-container.with-panel {
            width: calc(100% - 400px);
          }

          /* Diagram containers - hidden by default */
          #erd-diagram,
          #class-diagram {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            display: none;
            justify-content: center;
            align-items: center;
            padding: 20px 20px 100px 20px; /* Extra bottom padding for legend */
            box-sizing: border-box;
          }
          
          /* Show only active diagram */
          #erd-diagram.active,
          #class-diagram.active {
            display: flex;
          }

          /* Mermaid SVG styling */
          .mermaid svg {
            max-width: 100%;
            max-height: 100%;
            height: auto;
            display: block;
            margin: 0 auto;
          }
          
          /* Ensure class diagram SVG fits properly */
          #class-diagram svg {
            max-width: 100%;
            max-height: 100%;
            width: auto;
            height: auto;
          }

          #field-details-panel {
            position: fixed;
            top: 0;
            right: -400px;
            width: 400px;
            height: calc(100vh - 80px);
            background: rgba(26, 26, 46, 0.95);
            backdrop-filter: blur(20px);
            border-left: 1px solid rgba(102, 126, 234, 0.3);
            overflow-y: auto;
            transition: right 0.3s ease, opacity 0.3s ease;
            padding: 0;
            opacity: 0;
            z-index: 50;
          }

          #field-details-panel.open {
            right: 0;
            padding: 20px;
            opacity: 1;
          }

          #field-details-panel .close-button {
            position: sticky;
            top: 0;
            float: right;
            background: rgba(245, 87, 108, 0.2);
            border: 1px solid #f5576c;
            color: #f5576c;
            padding: 8px 16px;
            border-radius: 6px;
            cursor: pointer;
            font-size: 14px;
            font-weight: 600;
            transition: all 0.2s;
            margin-bottom: 20px;
            z-index: 10;
          }

          #field-details-panel .close-button:hover {
            background: rgba(245, 87, 108, 0.3);
            box-shadow: 0 0 10px rgba(245, 87, 108, 0.4);
          }

          .panel-header {
            clear: both;
            margin-bottom: 20px;
            padding-bottom: 15px;
            border-bottom: 2px solid rgba(102, 126, 234, 0.3);
          }

          .panel-header h2 {
            margin: 0 0 5px 0;
            color: #4fc3f7;
            font-size: 24px;
            font-weight: 600;
          }

          .panel-header .object-label {
            color: #9e9e9e;
            font-size: 14px;
            font-style: italic;
          }

          .field-list {
            display: flex;
            flex-direction: column;
            gap: 12px;
          }

          .field-item {
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(102, 126, 234, 0.2);
            border-radius: 8px;
            padding: 12px 15px;
            transition: all 0.2s;
          }

          .field-item:hover {
            background: rgba(255, 255, 255, 0.08);
            border-color: rgba(102, 126, 234, 0.4);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
          }

          .field-name {
            font-size: 16px;
            font-weight: 600;
            color: #4fc3f7;
            margin-bottom: 6px;
            display: flex;
            align-items: center;
            gap: 8px;
          }

          .field-name .required-badge {
            background: #f44336;
            color: white;
            padding: 2px 8px;
            border-radius: 4px;
            font-size: 11px;
            font-weight: 700;
          }

          .field-type {
            color: #ffb74d;
            font-size: 13px;
            font-weight: 500;
            margin-bottom: 4px;
          }

          .field-detail {
            color: #9e9e9e;
            font-size: 12px;
            margin: 3px 0;
          }

          .field-detail strong {
            color: #e0e0e0;
            font-weight: 600;
          }

          .relationship-badge {
            display: inline-block;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 4px 10px;
            border-radius: 6px;
            font-size: 12px;
            font-weight: 600;
            margin-top: 6px;
          }

          .no-fields {
            text-align: center;
            color: #757575;
            padding: 40px 20px;
            font-size: 14px;
          }

          .standard-object-message {
            background: rgba(102, 126, 234, 0.1);
            border: 2px solid rgba(102, 126, 234, 0.3);
            border-radius: 12px;
            padding: 30px;
            margin: 20px 0;
            text-align: center;
          }

          .standard-object-message .info-icon {
            font-size: 48px;
            margin-bottom: 15px;
          }

          .standard-object-message h3 {
            color: #4fc3f7;
            font-size: 22px;
            margin: 0 0 15px 0;
            font-weight: 600;
          }

          .standard-object-message p {
            color: #e0e0e0;
            font-size: 15px;
            line-height: 1.6;
            margin: 12px 0;
          }

          .standard-object-message strong {
            color: #4fc3f7;
            font-weight: 600;
          }

          .standard-object-message .help-text {
            background: rgba(79, 195, 247, 0.1);
            border-left: 4px solid #4fc3f7;
            padding: 15px;
            margin-top: 20px;
            border-radius: 6px;
            text-align: left;
            color: #b0e0f7;
            font-size: 14px;
          }

          /* Scrollbar styling */
          #field-details-panel::-webkit-scrollbar {
            width: 8px;
          }

          #field-details-panel::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.05);
          }

          #field-details-panel::-webkit-scrollbar-thumb {
            background: rgba(102, 126, 234, 0.5);
            border-radius: 4px;
          }

          #field-details-panel::-webkit-scrollbar-thumb:hover {
            background: rgba(102, 126, 234, 0.7);
          }

          .mermaid {
            background: rgba(255, 255, 255, 0.03);
            backdrop-filter: blur(20px);
            padding: 20px;
            border-radius: 12px;
            border: 1px solid rgba(255, 255, 255, 0.1);
            box-shadow: 0 4px 16px 0 rgba(0, 0, 0, 0.4),
                        inset 0 1px 0 rgba(255, 255, 255, 0.1);
            width: 100%;
            max-height: 100%;
            overflow: auto;
            display: flex;
            justify-content: center;
            align-items: center;
          }

          .mermaid svg {
            max-width: 100%;
            width: 100%;
            height: auto;
            transition: all 0.3s ease;
          }

          /* Enhanced Mermaid Diagram Styling - ERD */
          .er.entityBox {
            fill: #2d3748 !important;
            stroke: #4a5568 !important;
            stroke-width: 2px !important;
            filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.3));
            transition: all 0.3s ease;
            rx: 8 !important;
            ry: 8 !important;
          }

          .er.entityBox:hover {
            fill: #3d4758 !important;
            stroke: #5a6678 !important;
            filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.4));
          }

          /* Class Diagram Box Styling - Match ERD */
          /* Default state - DO NOT USE !important to allow overrides */
          #class-diagram svg g.classGroup > rect:not([data-selected]),
          #class-diagram svg g[id*="classId"] > rect:not([data-selected]),
          #class-diagram svg g[id^="classId"] > rect:not([data-selected]) {
            fill: #2d3748;
            stroke: #4a5568;
            stroke-width: 2px;
            filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.3));
          }
          
          /* Hover only if not selected */
          #class-diagram svg g.classGroup > rect:not([data-selected]):hover,
          #class-diagram svg g[id*="classId"] > rect:not([data-selected]):hover {
            fill: #3d4758;
            stroke: #5a6678;
            filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.4));
          }
          
          /* Selected state - Blue highlight - HIGHEST PRIORITY */
          #class-diagram svg g.classGroup > rect[data-selected="true"],
          #class-diagram svg g[id*="classId"] > rect[data-selected="true"],
          #class-diagram svg rect[data-selected="true"],
          rect[data-selected="true"] {
            fill: #4a90e2 !important;
            stroke: #5da3f5 !important;
            stroke-width: 3 !important;
            filter: drop-shadow(0 0 10px rgba(74, 144, 226, 0.7)) !important;
          }

          .er.entityLabel {
            fill: #e0e0e0 !important;
            font-size: 14px !important;
            font-weight: 600 !important;
            text-shadow: none !important;
            filter: none !important;
            text-overflow: ellipsis !important;
            overflow: hidden !important;
          }

          text, tspan {
            fill: #e0e0e0 !important;
            font-size: 14px !important;
            font-weight: 400 !important;
            text-shadow: none !important;
            filter: none !important;
          }

          .er.relationshipLabel {
            fill: #a0aec0 !important;
            font-size: 12px !important;
            font-weight: 500 !important;
          }

          .er.relationshipLine {
            stroke: #667eea !important;
            stroke-width: 2px !important;
            filter: drop-shadow(0 2px 4px rgba(102, 126, 234, 0.3));
          }

          /* Subtle glow animation for highlighted objects */
          @keyframes glow {
            0%, 100% {
              filter: drop-shadow(0 0 6px rgba(168, 85, 247, 0.4)) 
                      drop-shadow(0 0 12px rgba(168, 85, 247, 0.2));
            }
            50% {
              filter: drop-shadow(0 0 8px rgba(168, 85, 247, 0.5)) 
                      drop-shadow(0 0 14px rgba(168, 85, 247, 0.3));
            }
          }

          /* Scrollbar Styling */
          ::-webkit-scrollbar {
            width: 10px;
            height: 10px;
          }

          ::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.05);
            border-radius: 5px;
          }

          ::-webkit-scrollbar-thumb {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border-radius: 5px;
          }

          ::-webkit-scrollbar-thumb:hover {
            background: linear-gradient(135deg, #764ba2 0%, #f093fb 100%);
          }

          /* Legend */
          #legend {
            padding: 10px 15px;
            background: rgba(255, 255, 255, 0.05);
            backdrop-filter: blur(10px);
            border-radius: 8px 8px 0 0;
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-bottom: none;
            position: fixed;
            bottom: 0;
            left: 10px;
            right: 10px;
            z-index: 100;
          }
          
          .legend-content {
            display: none;
            justify-content: center;
            gap: 20px;
            flex-wrap: wrap;
            width: 100%;
          }
          
          .legend-content.active {
            display: flex;
          }

          .legend-item {
            display: flex;
            align-items: center;
            gap: 10px;
            font-size: 13px;
            color: #b0b0b0;
          }

          .legend-line {
            width: 40px;
            height: 3px;
            background: #667eea;
            border-radius: 2px;
          }

          .legend-box {
            width: 20px;
            height: 20px;
            border-radius: 4px;
            border: 2px solid #4a5568;
            background: #2d3748;
          }

          .legend-box.selected {
            border: 2px solid #5da3f5;
            background: #4a90e2;
            box-shadow: 0 0 10px rgba(74, 144, 226, 0.6);
          }

          .legend-box.highlighted {
            border: 2px solid #a78bfa;
            background: #2d3748;
            box-shadow: 0 0 6px rgba(168, 85, 247, 0.4), 0 0 12px rgba(168, 85, 247, 0.2);
          }
        </style>
      </head>
      <body>
        <div id="main-container">
          <!-- Diagram Type Toggle -->
          <div id="diagram-toggle">
            <button class="toggle-btn active" data-diagram="class" onclick="switchDiagram('class')">
              📦 Class Diagram (Simple View)
            </button>
            <button class="toggle-btn" data-diagram="erd" onclick="switchDiagram('erd')">
              📊 Entity Relationship Diagram
            </button>
        </div>
        
        <div id="diagram-container">
            <!-- Class Diagram (Now Default) -->
            <div id="class-diagram" class="mermaid diagram-view active">
${classDiagram}
            </div>
            
            <!-- ERD Diagram -->
            <div id="erd-diagram" class="mermaid diagram-view">
${erdDiagram}
            </div>
          </div>

          <div id="field-details-panel">
            <button class="close-button" onclick="closeFieldDetails()">✕ Close</button>
            <div class="panel-content"></div>
          </div>
        </div>

        <div id="legend">
          <!-- Class Diagram Legend (Now Default) -->
          <div id="class-legend" class="legend-content active">
            <div class="legend-item">
              <div class="legend-line"></div>
              <span>Relationship (1:many)</span>
            </div>
            <div class="legend-item">
              <div class="legend-box"></div>
              <span>Class (Click to view fields)</span>
            </div>
            <div class="legend-item">
              <div class="legend-box selected"></div>
              <span>Selected Class</span>
            </div>
            ${highlightedObject ? `
            <div class="legend-item">
              <div class="legend-box highlighted"></div>
              <span>Current File</span>
            </div>
            ` : ''}
            <div class="legend-item">
              <span style="margin-left: 0;"><strong>+ </strong>Required field</span>
            </div>
            <div class="legend-item">
              <span style="margin-left: 0;"><strong>- </strong>Optional field</span>
            </div>
          </div>
          
          <!-- ERD Legend -->
          <div id="erd-legend" class="legend-content">
            <div class="legend-item">
              <div class="legend-line"></div>
              <span>Relationship</span>
            </div>
            <div class="legend-item">
              <div class="legend-box"></div>
              <span>Object (Click to view fields)</span>
            </div>
            <div class="legend-item">
              <div class="legend-box selected"></div>
              <span>Selected Object</span>
            </div>
            ${highlightedObject ? `
            <div class="legend-item">
              <div class="legend-box highlighted"></div>
              <span>Current File</span>
            </div>
            ` : ''}
          </div>
        </div>

        <script>
          const highlightedObject = '${sanitizedHighlight}';
          const objectDataMap = ${JSON.stringify(objectDataMap)};
          let selectedEntityBox = null;  // Track the currently selected entity box
          let currentDiagram = 'class';  // Track current diagram type (default to Class Diagram)
          
          // Function to switch between diagram types
          function switchDiagram(diagramType) {
            console.log('Switching to diagram:', diagramType);
            currentDiagram = diagramType;
            
            // Update button states
            document.querySelectorAll('.toggle-btn').forEach(btn => {
              btn.classList.remove('active');
              if (btn.getAttribute('data-diagram') === diagramType) {
                btn.classList.add('active');
              }
            });
            
            // Show/hide diagrams using CSS classes (both are pre-rendered)
            const erdDiagram = document.getElementById('erd-diagram');
            const classDiagram = document.getElementById('class-diagram');
            const erdLegend = document.getElementById('erd-legend');
            const classLegend = document.getElementById('class-legend');
            
            if (diagramType === 'erd') {
              erdDiagram.classList.add('active');
              classDiagram.classList.remove('active');
              erdLegend.classList.add('active');
              classLegend.classList.remove('active');
              console.log('✓ Showing ERD diagram');
            } else {
              erdDiagram.classList.remove('active');
              classDiagram.classList.add('active');
              erdLegend.classList.remove('active');
              classLegend.classList.add('active');
              console.log('✓ Showing Class diagram');
            }
            
            // Trigger resize
            setTimeout(() => {
              window.dispatchEvent(new Event('resize'));
            }, 100);
          }
          
          mermaid.initialize({ 
            startOnLoad: false,  // We'll manually initialize
            theme: 'dark',
            themeVariables: {
              primaryColor: '#2d3748',
              primaryTextColor: '#e0e0e0',
              primaryBorderColor: '#4a5568',
              lineColor: '#667eea',
              secondaryColor: '#1a202c',
              tertiaryColor: '#2d3748',
              fontSize: '14px',
              fontFamily: 'Segoe UI, -apple-system, BlinkMacSystemFont, Roboto, sans-serif'
            },
            er: {
              fontSize: 14,
              useMaxWidth: true,
              diagramPadding: 20,
              entityPadding: 15,
              minEntityWidth: 100,
              minEntityHeight: 75
            },
            class: {
              useMaxWidth: true
            }
          });
          
          // Initialize both diagrams on load
          (async function initializeDiagrams() {
            try {
              console.log('Initializing diagrams... (Class Diagram is default)');
              const classElement = document.getElementById('class-diagram');
              const erdElement = document.getElementById('erd-diagram');
              
              // Initialize Class Diagram first (it's visible by default)
              if (classElement) {
                await mermaid.run({ nodes: [classElement] });
                console.log('✓ Class diagram initialized (default/visible)');
              }
              
              // Initialize ERD diagram (hidden initially)
              if (erdElement) {
                // Temporarily make visible to render, then hide
                erdElement.classList.add('active');
                erdElement.style.visibility = 'hidden';
                erdElement.style.position = 'absolute';
                erdElement.style.zIndex = '-1';
                
                await mermaid.run({ nodes: [erdElement] });
                
                // Clean up temporary styles
                erdElement.classList.remove('active');
                erdElement.style.visibility = '';
                erdElement.style.position = '';
                erdElement.style.zIndex = '';
                
                console.log('✓ ERD diagram initialized (hidden)');
              }
            } catch (error) {
              console.error('Error initializing diagrams:', error);
            }
          })();

          // Close field details panel
          function closeFieldDetails() {
            const panel = document.getElementById('field-details-panel');
            const diagramContainer = document.getElementById('diagram-container');
            panel.classList.remove('open');
            diagramContainer.classList.remove('with-panel');
            
            // Clear selection highlight
            if (selectedEntityBox) {
              // Remove selection styles and data attribute
              selectedEntityBox.removeAttribute('style');
              selectedEntityBox.removeAttribute('data-selected');
              
              // Re-apply current object highlight if needed
              // Check both ERD and Class diagram
              const erdGroup = selectedEntityBox.closest('[id*="entity-"]');
              const classGroup = selectedEntityBox.closest('[id*="classId"]');
              
              if (erdGroup) {
                const groupId = erdGroup.getAttribute('id') || '';
                const isCurrent = highlightedObject && (
                  groupId.toLowerCase().includes(highlightedObject.toLowerCase()) ||
                  groupId.replace(/_/g, '').toLowerCase().includes(highlightedObject.replace(/_/g, '').toLowerCase())
                );
                
                if (isCurrent) {
                  selectedEntityBox.style.setProperty('fill', '#2d3748', 'important');
                  selectedEntityBox.style.setProperty('stroke', '#a78bfa', 'important');
                  selectedEntityBox.style.setProperty('stroke-width', '2px', 'important');
                  selectedEntityBox.style.setProperty('filter', 'drop-shadow(0 0 6px rgba(168, 85, 247, 0.4)) drop-shadow(0 0 12px rgba(168, 85, 247, 0.2))', 'important');
                  selectedEntityBox.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
                }
              } else if (classGroup) {
                const groupId = classGroup.getAttribute('id') || '';
                const extracted = groupId.replace(/^classId-/i, '');
                const isCurrent = highlightedObject && (
                  extracted.toLowerCase() === highlightedObject.toLowerCase() ||
                  extracted.replace(/_/g, '').toLowerCase() === highlightedObject.replace(/_/g, '').toLowerCase() ||
                  (extracted + '__c').toLowerCase() === highlightedObject.toLowerCase()
                );
                
                if (isCurrent) {
                  selectedEntityBox.style.setProperty('fill', '#2d3748', 'important');
                  selectedEntityBox.style.setProperty('stroke', '#a78bfa', 'important');
                  selectedEntityBox.style.setProperty('stroke-width', '2px', 'important');
                  selectedEntityBox.style.setProperty('filter', 'drop-shadow(0 0 6px rgba(168, 85, 247, 0.4)) drop-shadow(0 0 12px rgba(168, 85, 247, 0.2))', 'important');
                  selectedEntityBox.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
                }
              }
              
              selectedEntityBox = null;
            }
            
            // Trigger resize to force diagram to expand
          setTimeout(() => {
              window.dispatchEvent(new Event('resize'));
            }, 100);
          }

          // Show field details for an object
          function showFieldDetails(objectName) {
            const obj = objectDataMap[objectName];
            if (!obj) {
              console.error('Object not found:', objectName);
              return;
            }

            const panel = document.getElementById('field-details-panel');
            const diagramContainer = document.getElementById('diagram-container');
            const content = panel.querySelector('.panel-content');
            
            // Clear previous selection highlight
            if (selectedEntityBox) {
              // Remove selection styles and data attribute
              selectedEntityBox.removeAttribute('style');
              selectedEntityBox.removeAttribute('data-selected');
              
              // Re-apply current object highlight if it was the selected one
              // Check both ERD and Class diagram
              const prevERDGroup = selectedEntityBox.closest('[id*="entity-"]');
              const prevClassGroup = selectedEntityBox.closest('[id*="classId"]');
              
              if (prevERDGroup) {
                const prevId = prevERDGroup.getAttribute('id') || '';
                const wasCurrent = highlightedObject && (
                  prevId.toLowerCase().includes(highlightedObject.toLowerCase()) ||
                  prevId.replace(/_/g, '').toLowerCase().includes(highlightedObject.replace(/_/g, '').toLowerCase())
                );
                
                if (wasCurrent) {
                  selectedEntityBox.style.setProperty('fill', '#8b5cf6', 'important');
                  selectedEntityBox.style.setProperty('stroke', '#a78bfa', 'important');
                  selectedEntityBox.style.setProperty('stroke-width', '3px', 'important');
                  selectedEntityBox.style.setProperty('filter', 'drop-shadow(0 0 8px rgba(139, 92, 246, 0.6)) drop-shadow(0 0 15px rgba(167, 139, 250, 0.4))', 'important');
                  selectedEntityBox.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
                }
              } else if (prevClassGroup) {
                const prevId = prevClassGroup.getAttribute('id') || '';
                const extracted = prevId.replace(/^classId-/i, '');
                const wasCurrent = highlightedObject && (
                  extracted.toLowerCase() === highlightedObject.toLowerCase() ||
                  extracted.replace(/_/g, '').toLowerCase() === highlightedObject.replace(/_/g, '').toLowerCase() ||
                  (extracted + '__c').toLowerCase() === highlightedObject.toLowerCase()
                );
                
                if (wasCurrent) {
                  selectedEntityBox.style.setProperty('fill', '#8b5cf6', 'important');
                  selectedEntityBox.style.setProperty('stroke', '#a78bfa', 'important');
                  selectedEntityBox.style.setProperty('stroke-width', '3px', 'important');
                  selectedEntityBox.style.setProperty('filter', 'drop-shadow(0 0 8px rgba(139, 92, 246, 0.6)) drop-shadow(0 0 15px rgba(167, 139, 250, 0.4))', 'important');
                  selectedEntityBox.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
                }
              }
            }
            
            // Find and highlight the newly selected entity with BLUE
            // Check both ERD diagram and Class diagram
            const allERDGroups = document.querySelectorAll('#erd-diagram [id*="entity-"]');
            const allClassGroups = document.querySelectorAll('#class-diagram [id*="classId"]');
            let foundBox = null;
            
            // Try ERD diagram first
            for (const group of allERDGroups) {
              const groupId = group.getAttribute('id') || '';
              const box = group.querySelector('.er.entityBox');
              
              if (!box) continue;
              
              // Try to match this group with objectName
              const match = groupId.match(/entity-([^-]+)/);
              if (!match) continue;
              
              const extracted = match[1];
              const isMatch = (
                extracted === objectName ||
                extracted.toLowerCase() === objectName.toLowerCase() ||
                extracted.replace(/_/g, '').toLowerCase() === objectName.replace(/_/g, '').toLowerCase()
              );
              
              if (isMatch) {
                // IMPORTANT: Clear ALL existing inline styles first (including purple from current file)
                box.removeAttribute('style');
                
                // Now apply BLUE selection highlight (clean slate)
                box.style.setProperty('fill', '#4a90e2', 'important');
                box.style.setProperty('stroke', '#5da3f5', 'important');
                box.style.setProperty('stroke-width', '3px', 'important');
                box.style.setProperty('filter', 'drop-shadow(0 0 10px rgba(74, 144, 226, 0.7))', 'important');
                
                foundBox = box;
                selectedEntityBox = box;
                console.log('✓ Selected object highlighted in ERD (blue):', objectName);
                break;
              }
            }
            
            // Also try Class diagram
            if (!foundBox) {
              for (const group of allClassGroups) {
                const groupId = group.getAttribute('id') || '';
                const box = group.querySelector('rect');
                
                if (!box) continue;
                
                // Extract class name from ID
                let extracted = groupId.replace(/^classId-/i, '');
                
                // Try multiple matching strategies
                const isMatch = (
                  extracted === objectName ||
                  extracted.toLowerCase() === objectName.toLowerCase() ||
                  extracted.replace(/_/g, '').toLowerCase() === objectName.replace(/_/g, '').toLowerCase() ||
                  extracted + '__c' === objectName ||
                  (extracted + '__c').toLowerCase() === objectName.toLowerCase()
                );
                
                if (isMatch) {
                  // IMPORTANT: Clear ALL existing styles and attributes first
                  box.removeAttribute('style');
                  box.removeAttribute('data-selected');
                  box.removeAttribute('class');
                  
                  // Apply BLUE selection using SVG attributes (most reliable method)
                  box.setAttribute('fill', '#4a90e2');
                  box.setAttribute('stroke', '#5da3f5');
                  box.setAttribute('stroke-width', '3');
                  box.setAttribute('filter', 'drop-shadow(0 0 10px rgba(74, 144, 226, 0.7))');
                  box.setAttribute('data-selected', 'true');
                  
                  // Force repaint
                  box.style.display = 'none';
                  box.offsetHeight; // Trigger reflow
                  box.style.display = '';
                  
                  foundBox = box;
                  selectedEntityBox = box;
                  console.log('✓ Selected object highlighted in Class Diagram (blue) via SVG attributes:', objectName, 'fill attr:', box.getAttribute('fill'));
                  break;
                }
              }
            }

            // Check if this is a standard object (doesn't end with __c)
            const isStandardObject = !obj.name.endsWith('__c');
            
            let fieldsHTML = '';
            
            if (isStandardObject) {
              // Special message for standard objects
              fieldsHTML = \`
                <div class="standard-object-message">
                  <div class="info-icon">ℹ️</div>
                  <h3>Standard Object</h3>
                  <p>Standard field previews are not available in this view.</p>
                  <p>Please check <strong>Object Manager</strong> in your Salesforce org to view all standard fields and their configurations.</p>
                  <div class="help-text">
                    <strong>💡 Tip:</strong> Navigate to Setup → Object Manager → \${obj.name} to see all field details.
                  </div>
                </div>
              \`;
            } else if (obj.fields && obj.fields.length > 0) {
              // Generate field HTML for custom objects
              fieldsHTML = '<div class="field-list">';
              obj.fields.forEach(field => {
                const isRequired = field.required ? '<span class="required-badge">REQUIRED</span>' : '';
                const isRelationship = field.type === 'MasterDetail' || field.type === 'Lookup';
                const relationshipBadge = isRelationship ? 
                  \`<div class="relationship-badge">\${field.type} → \${field.referenceTo || 'N/A'}</div>\` : '';
                
                // Additional field attributes
                const attributes = [];
                if (field.length) attributes.push(\`Length: \${field.length}\`);
                if (field.precision) attributes.push(\`Precision: \${field.precision}\`);
                if (field.scale) attributes.push(\`Scale: \${field.scale}\`);
                if (field.externalId) attributes.push('External ID');
                if (field.unique) attributes.push('Unique');
                const attributesHTML = attributes.length > 0 ? 
                  \`<div class="field-detail"><strong>Attributes:</strong> \${attributes.join(', ')}</div>\` : '';
                
                fieldsHTML += \`
                  <div class="field-item">
                    <div class="field-name">
                      <span>\${field.fullName}</span>
                      \${isRequired}
                    </div>
                    <div class="field-type">Type: \${field.type}</div>
                    \${field.label ? \`<div class="field-detail"><strong>Label:</strong> \${field.label}</div>\` : ''}
                    \${field.referenceTo ? \`<div class="field-detail"><strong>References:</strong> \${field.referenceTo}</div>\` : ''}
                    \${field.relationshipName ? \`<div class="field-detail"><strong>Relationship Name:</strong> \${field.relationshipName}</div>\` : ''}
                    \${attributesHTML}
                    \${field.description ? \`<div class="field-detail"><strong>Description:</strong> \${field.description}</div>\` : ''}
                    \${relationshipBadge}
                  </div>
                \`;
              });
              fieldsHTML += '</div>';
            } else {
              fieldsHTML = '<div class="no-fields">No fields defined for this object.</div>';
            }

            // Update panel content
            const objectType = isStandardObject ? 'Standard Object' : 'Custom Object';
            const fieldCountHTML = isStandardObject ? '' : \`
              <div class="field-detail" style="margin-top: 10px;">
                <strong>Total Fields:</strong> \${obj.fields ? obj.fields.length : 0}
              </div>
            \`;
            
            content.innerHTML = \`
              <div class="panel-header">
                <h2>\${obj.name}</h2>
                <div class="object-label">\${obj.label || objectType}</div>
                \${fieldCountHTML}
              </div>
              \${fieldsHTML}
            \`;

            // Open the panel
            panel.classList.add('open');
            diagramContainer.classList.add('with-panel');
            
            // Trigger resize to force diagram to shrink
            setTimeout(() => {
              window.dispatchEvent(new Event('resize'));
            }, 100);
          }

          // Apply highlighting and click handlers after Mermaid renders
          setTimeout(() => {
            // Debug: Log all available object names
            console.log('Available objects in objectDataMap:', Object.keys(objectDataMap));
            
            // Find all entity groups (not individual boxes yet)
            const entityGroups = document.querySelectorAll('[id*="entity-"]');
            
            console.log('Found', entityGroups.length, 'entity elements');
            
            // Fix text overflow in entity labels
            document.querySelectorAll('.er.entityLabel text, .er.entityLabel tspan').forEach(textElement => {
              const bbox = textElement.getBBox();
              const parent = textElement.closest('[id*="entity-"]');
              if (parent) {
                const parentBox = parent.querySelector('.er.entityBox');
                if (parentBox) {
                  const parentBBox = parentBox.getBBox();
                  const maxWidth = parentBBox.width - 20; // 10px padding on each side
                  
                  if (bbox.width > maxWidth) {
                    // Text is too long, we need to truncate
                    const text = textElement.textContent || '';
                    let truncatedText = text;
                    let currentWidth = bbox.width;
                    
                    // Progressively remove characters until it fits
                    while (currentWidth > maxWidth && truncatedText.length > 3) {
                      truncatedText = text.substring(0, truncatedText.length - 4) + '...';
                      textElement.textContent = truncatedText;
                      currentWidth = textElement.getBBox().width;
                    }
                  }
                }
              }
            });
            
            // Process each entity group
            entityGroups.forEach(entityGroup => {
              const id = entityGroup.getAttribute('id') || '';
              
              if (!id.includes('entity-')) {
                return; // Skip if not an entity element
              }
              
              console.log('Processing Entity ID:', id);
              
              // Try multiple strategies to extract entity name
              let entityName = null;
              
              // Strategy 1: Extract from ID (format: entity-EntityName-...)
              let match = id.match(/entity-([^-]+)/);
              if (match && match[1]) {
                const extracted = match[1];
                console.log('  Strategy 1 extracted:', extracted);
                
                // Try exact match (case-sensitive)
                if (objectDataMap[extracted]) {
                  entityName = extracted;
                  console.log('  ✓ Found exact match:', entityName);
                }
                
                // Try case-insensitive match
                if (!entityName && objectDataMap[extracted.toLowerCase()]) {
                  entityName = extracted.toLowerCase();
                  console.log('  ✓ Found case-insensitive match:', entityName);
                }
              }
              
              // Strategy 2: Try with underscores replaced
              if (!entityName && match && match[1]) {
                const extracted = match[1];
                // Try replacing underscores with nothing
                const withoutUnderscore = extracted.replace(/_/g, '');
                for (const key of Object.keys(objectDataMap)) {
                  if (key.replace(/_/g, '').toLowerCase() === withoutUnderscore.toLowerCase()) {
                    entityName = key;
                    console.log('  ✓ Found match (underscore variant):', entityName);
                    break;
                  }
                }
              }
              
              // Strategy 3: If not found, try to find partial match in objectDataMap keys
              if (!entityName) {
                const lowerID = id.toLowerCase();
                for (const key of Object.keys(objectDataMap)) {
                  const lowerKey = key.toLowerCase();
                  // Try more flexible matching
                  const extractedName = lowerID.replace('entity-', '').split('-')[0];
                  if (lowerKey.includes(extractedName) || extractedName.includes(lowerKey) ||
                      lowerKey.replace(/_/g, '') === extractedName.replace(/_/g, '')) {
                    entityName = key;
                    console.log('  ✓ Found partial match:', entityName);
                    break;
                  }
                }
              }
              
              // Strategy 4: Try to find the label text and match it
              if (!entityName) {
                const labelElement = entity.closest('[id*="entity-"]')?.querySelector('.er.entityLabel text, .er.entityLabel tspan');
                if (labelElement) {
                  const labelText = labelElement.textContent?.trim();
                  console.log('  Label text:', labelText);
                  
                  // Try to match label text with object names (exact and fuzzy)
                  for (const key of Object.keys(objectDataMap)) {
                    const keyLower = key.toLowerCase();
                    const labelLower = (labelText || '').toLowerCase();
                    if (keyLower.includes(labelLower) || labelLower.includes(keyLower) ||
                        keyLower.replace(/_/g, '') === labelLower.replace(/_/g, '') ||
                        keyLower.replace(/__c$/, '') === labelLower) {
                      entityName = key;
                      console.log('  ✓ Found label match:', entityName);
                      break;
                    }
                  }
                }
              }
              
              if (!entityName) {
                console.log('  ✗ No match found for:', id);
                return;
              }
              
              // Find the entity box within this group
              const entityBox = entityGroup.querySelector('.er.entityBox');
              
              if (!entityBox) {
                console.warn('  ✗ No entityBox found for:', entityName);
                return;
              }
              
              // Apply highlighting if this is the current object
              // Use robust matching logic (same as click handlers)
              if (highlightedObject) {
                const extracted = id.match(/entity-([^-]+)/)?.[1] || '';
                const isCurrentObject = (
                  extracted === highlightedObject ||
                  extracted.toLowerCase() === highlightedObject.toLowerCase() ||
                  extracted.replace(/_/g, '').toLowerCase() === highlightedObject.replace(/_/g, '').toLowerCase()
                );
                
                if (isCurrentObject) {
                  console.log('  ✓ Highlighting current object on load:', entityName, 'ID:', id, 'highlightedObject:', highlightedObject);
                  
                  // Apply subtle purple glow with lighter border
                  entityBox.style.setProperty('fill', '#2d3748', 'important');
                  entityBox.style.setProperty('stroke', '#a78bfa', 'important');
                  entityBox.style.setProperty('stroke-width', '2px', 'important');
                  entityBox.style.setProperty('filter', 'drop-shadow(0 0 6px rgba(168, 85, 247, 0.4)) drop-shadow(0 0 12px rgba(168, 85, 247, 0.2))', 'important');
                  entityBox.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
                }
              }
              
              // Add click handler (now that we confirmed entityName exists in map)
              console.log('  ✓ Adding click handler for:', entityName);
              
              // Make both the box and the group clickable
              entityBox.style.cursor = 'pointer';
              entityGroup.style.cursor = 'pointer';
              
              // Add click handlers to both elements
              const clickHandler = (e) => {
                e.stopPropagation();
                console.log('🖱️ Clicked entity:', entityName);
                showFieldDetails(entityName);
              };
              
              entityBox.addEventListener('click', clickHandler);
              entityGroup.addEventListener('click', clickHandler);
              
              // Add hover effects
              const mouseenterHandler = () => {
                if (!id.toLowerCase().includes(highlightedObject.toLowerCase())) {
                  entityBox.style.filter = 'drop-shadow(0 0 6px rgba(79, 195, 247, 0.5))';
                }
              };
              
              const mouseleaveHandler = () => {
                if (!id.toLowerCase().includes(highlightedObject.toLowerCase())) {
                  entityBox.style.filter = '';
                }
              };
              
              entityBox.addEventListener('mouseenter', mouseenterHandler);
              entityBox.addEventListener('mouseleave', mouseleaveHandler);
              entityGroup.addEventListener('mouseenter', mouseenterHandler);
              entityGroup.addEventListener('mouseleave', mouseleaveHandler);
            });
            
            console.log('Finished processing all entities');
          }, 1000);
          
          // Setup click handlers for Class Diagram boxes
          setTimeout(() => {
            console.log('🔍 Setting up Class Diagram click handlers...');
            const classDiagramDiv = document.getElementById('class-diagram');
            const classDiagramSvg = document.querySelector('#class-diagram svg');
            
            console.log('Class diagram div:', classDiagramDiv);
            console.log('Class diagram SVG:', classDiagramSvg);
            
            if (!classDiagramSvg) {
              console.log('❌ Class diagram SVG not found');
              return;
            }
            
            // Debug: log all elements in the SVG
            console.log('SVG HTML:', classDiagramSvg.innerHTML.substring(0, 500));
            
            // Try multiple selectors to find class elements
            let classElements = classDiagramSvg.querySelectorAll('g.classGroup');
            console.log('Found g.classGroup:', classElements.length);
            
            if (classElements.length === 0) {
              classElements = classDiagramSvg.querySelectorAll('g[id*="classId"]');
              console.log('Found g[id*="classId"]:', classElements.length);
            }
            
            if (classElements.length === 0) {
              classElements = classDiagramSvg.querySelectorAll('g[id^="classId"]');
              console.log('Found g[id^="classId"]:', classElements.length);
            }
            
            if (classElements.length === 0) {
              // Try to find any g element with an id
              classElements = classDiagramSvg.querySelectorAll('g[id]');
              console.log('Found g[id] (all):', classElements.length);
              
              // Log all IDs
              classElements.forEach(el => {
                console.log('  Found g element with id:', el.getAttribute('id'));
              });
            }
            
            if (classElements.length === 0) {
              console.log('❌ No class elements found in class diagram');
              return;
            }
            
            classElements.forEach(classGroup => {
              const id = classGroup.getAttribute('id') || '';
              console.log('📦 Processing Class ID:', id);
              
              // Extract class name from ID - try multiple patterns
              let className = null;
              let extracted = null;
              
              // Pattern 1: classId-ClassName
              let match = id.match(/classId-(.+)/);
              if (match && match[1]) {
                extracted = match[1];
              }
              
              // Pattern 2: just use the whole id after removing common prefixes
              if (!extracted) {
                extracted = id.replace(/^(classId-|class-|id-)/i, '');
              }
              
              console.log('  Extracted:', extracted);
              
              if (extracted) {
                // Try to find matching object in objectDataMap
                // 1. Try exact match
                if (objectDataMap[extracted]) {
                  className = extracted;
                  console.log('  ✓ Exact match:', className);
                } 
                // 2. Try with __c suffix
                else if (objectDataMap[extracted + '__c']) {
                  className = extracted + '__c';
                  console.log('  ✓ Match with __c suffix:', className);
                }
                // 3. Try lowercase
                else if (objectDataMap[extracted.toLowerCase()]) {
                  className = extracted.toLowerCase();
                  console.log('  ✓ Lowercase match:', className);
                }
                // 4. Try replacing underscores in extracted name to match object name format
                else {
                  // Try fuzzy matching with multiple strategies
                  for (const key of Object.keys(objectDataMap)) {
                    const keyLower = key.toLowerCase();
                    const extractedLower = extracted.toLowerCase();
                    const keyNoUnderscore = keyLower.replace(/_/g, '');
                    const extractedNoUnderscore = extractedLower.replace(/_/g, '');
                    
                    // Try various matching patterns
                    if (keyLower === extractedLower ||
                        keyNoUnderscore === extractedNoUnderscore ||
                        keyLower === extractedLower + '__c' ||
                        keyLower.replace(/__c$/, '') === extractedLower ||
                        keyLower.includes(extractedLower) ||
                        extractedLower.includes(keyLower.replace(/__c$/, ''))) {
                      className = key;
                      console.log('  ✓ Fuzzy match:', className, 'from key:', key);
                      break;
                    }
                  }
                }
              }
              
              if (!className) {
                console.log('  ❌ No match found for:', id);
                return;
              }
              
              // Find the class box (rectangle) within this group
              const classBox = classGroup.querySelector('rect');
              
              if (!classBox) {
                console.warn('  ❌ No rect found for:', className);
                return;
              }
              
              // Apply highlighting if this is the current file object
              if (highlightedObject) {
                const isCurrentObject = (
                  extracted === highlightedObject ||
                  extracted.toLowerCase() === highlightedObject.toLowerCase() ||
                  extracted.replace(/_/g, '').toLowerCase() === highlightedObject.replace(/_/g, '').toLowerCase() ||
                  className === highlightedObject ||
                  className.toLowerCase() === highlightedObject.toLowerCase() ||
                  className.replace(/_/g, '').toLowerCase() === highlightedObject.replace(/_/g, '').toLowerCase()
                );
                
                if (isCurrentObject) {
                  console.log('  ✅ Highlighting current file object in Class Diagram:', className, 'ID:', id);
                  
                  // Apply subtle purple glow with lighter border
                  classBox.style.setProperty('fill', '#2d3748', 'important');
                  classBox.style.setProperty('stroke', '#a78bfa', 'important');
                  classBox.style.setProperty('stroke-width', '2px', 'important');
                  classBox.style.setProperty('filter', 'drop-shadow(0 0 6px rgba(168, 85, 247, 0.4)) drop-shadow(0 0 12px rgba(168, 85, 247, 0.2))', 'important');
                  classBox.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
                }
              }
              
              console.log('  ✅ Adding click handler for class:', className);
              
              // Make the box and group clickable
              classBox.style.cursor = 'pointer';
              classGroup.style.cursor = 'pointer';
              
              // Add click handlers
              const clickHandler = (e) => {
                e.stopPropagation();
                console.log('🖱️ Clicked class:', className);
                showFieldDetails(className);
              };
              
              classBox.addEventListener('click', clickHandler);
              classGroup.addEventListener('click', clickHandler);
              
              // Add hover effects
              const mouseenterHandler = () => {
                classBox.style.filter = 'drop-shadow(0 0 6px rgba(79, 195, 247, 0.5))';
              };
              
              const mouseleaveHandler = () => {
                classBox.style.filter = '';
              };
              
              classBox.addEventListener('mouseenter', mouseenterHandler);
              classBox.addEventListener('mouseleave', mouseleaveHandler);
              classGroup.addEventListener('mouseenter', mouseenterHandler);
              classGroup.addEventListener('mouseleave', mouseleaveHandler);
            });
            
            console.log('✅ Finished processing all class diagram boxes');
          }, 1500);
        </script>
      </body>
      </html>
    `;
    }
}
exports.DiagramGenerator = DiagramGenerator;


/***/ }),
/* 73 */
/***/ ((__unused_webpack_module, exports) => {

"use strict";

Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.PermissionSetPanel = void 0;
/**
 * Permission Set Panel - Generates Permission Set visualizations
 * This class is responsible for generating permission set-specific HTML content
 * with the same modern styling as ERD panels
 */
class PermissionSetPanel {
    constructor() { }
    /**
     * Generate Permission Set view HTML
     * @param permSet The permission set to visualize
     * @param filePath The file path for saving edits
     * @returns HTML string for the permission set visualization
     */
    generatePermissionSetView(permSet, filePath) {
        return this.generateHTML(permSet, filePath);
    }
    /**
     * Generate permission icon based on access level
     */
    getPermissionIcon(hasPermission) {
        return hasPermission
            ? '<span class="icon-check">✓</span>'
            : '<span class="icon-cross">✗</span>';
    }
    /**
     * Generate access level badge
     */
    getAccessBadge(level, enabled) {
        const badgeClass = enabled ? 'badge-enabled' : 'badge-disabled';
        return `<span class="access-badge ${badgeClass}">${level}</span>`;
    }
    /**
     * Generate Object Permissions section
     */
    generateObjectPermissionsSection(permissions) {
        if (permissions.length === 0) {
            return `
        <div class="section object-section">
          <div class="section-title">
            <span class="section-icon">🗂️</span>
            Object Permissions
            <span class="count-badge">0</span>
          </div>
          <div class="empty-section">No object permissions defined</div>
        </div>
      `;
        }
        const permissionsHTML = permissions.map(perm => `
      <div class="permission-card object-permission">
        <div class="card-header">
          <h3 class="object-name">${perm.object}</h3>
        </div>
        <div class="card-body">
          <div class="permission-grid">
            <div class="permission-item">
              ${this.getPermissionIcon(perm.allowRead)}
              <span class="permission-label">Read</span>
            </div>
            <div class="permission-item">
              ${this.getPermissionIcon(perm.allowCreate)}
              <span class="permission-label">Create</span>
            </div>
            <div class="permission-item">
              ${this.getPermissionIcon(perm.allowEdit)}
              <span class="permission-label">Edit</span>
            </div>
            <div class="permission-item">
              ${this.getPermissionIcon(perm.allowDelete)}
              <span class="permission-label">Delete</span>
            </div>
            <div class="permission-item">
              ${this.getPermissionIcon(perm.viewAllRecords)}
              <span class="permission-label">View All</span>
            </div>
            <div class="permission-item">
              ${this.getPermissionIcon(perm.modifyAllRecords)}
              <span class="permission-label">Modify All</span>
            </div>
          </div>
        </div>
      </div>
    `).join('');
        return `
      <div class="section object-section">
        <div class="section-title">
          <span class="section-icon">🗂️</span>
          Object Permissions
          <span class="count-badge">${permissions.length}</span>
        </div>
        <div class="permissions-container">
          ${permissionsHTML}
        </div>
      </div>
    `;
    }
    /**
     * Generate Field Permissions section (grouped by object)
     */
    generateFieldPermissionsSection(permSet) {
        if (permSet.fieldPermissions.length === 0) {
            return `
        <div class="section field-section">
          <div class="section-title">
            <span class="section-icon">📋</span>
            Field Permissions
            <span class="count-badge">0</span>
          </div>
          <div class="empty-section">No field permissions defined</div>
        </div>
      `;
        }
        // Group by object
        const grouped = new Map();
        permSet.fieldPermissions.forEach(field => {
            const objectName = field.objectName || 'Unknown';
            if (!grouped.has(objectName)) {
                grouped.set(objectName, []);
            }
            grouped.get(objectName).push(field);
        });
        let fieldsHTML = '';
        grouped.forEach((fields, objectName) => {
            const fieldItems = fields.map(field => `
        <div class="field-permission-row">
          <div class="field-name-col">
            <span class="field-name">${field.fieldName || field.field}</span>
          </div>
          <div class="field-access-col">
            ${this.getAccessBadge('Read', field.readable)}
            ${this.getAccessBadge('Edit', field.editable)}
          </div>
        </div>
      `).join('');
            fieldsHTML += `
        <div class="permission-card field-permission">
          <div class="card-header">
            <h3 class="object-name">${objectName}</h3>
            <span class="field-count">${fields.length} fields</span>
          </div>
          <div class="card-body">
            <div class="field-permissions-list">
              ${fieldItems}
            </div>
          </div>
        </div>
      `;
        });
        return `
      <div class="section field-section">
        <div class="section-title">
          <span class="section-icon">📋</span>
          Field Permissions
          <span class="count-badge">${permSet.fieldPermissions.length}</span>
        </div>
        <div class="permissions-container">
          ${fieldsHTML}
        </div>
      </div>
    `;
    }
    /**
     * Generate Flow Accesses section
     */
    generateFlowAccessesSection(flows) {
        if (flows.length === 0) {
            return '';
        }
        const flowsHTML = flows.map(flow => `
      <div class="permission-card flow-access">
        <div class="card-body">
          <div class="flow-info">
            <span class="flow-icon">⚡</span>
            <span class="flow-name">${flow.flow}</span>
            ${this.getAccessBadge('Enabled', flow.enabled)}
          </div>
        </div>
      </div>
    `).join('');
        return `
      <div class="section flow-section">
        <div class="section-title">
          <span class="section-icon">⚡</span>
          Flow Accesses
          <span class="count-badge">${flows.length}</span>
        </div>
        <div class="permissions-container">
          ${flowsHTML}
        </div>
      </div>
    `;
    }
    /**
     * Generate User Permissions section
     */
    generateUserPermissionsSection(userPerms) {
        if (userPerms.length === 0) {
            return '';
        }
        const userPermsHTML = userPerms.map(perm => `
      <div class="permission-card user-permission">
        <div class="card-body">
          <div class="user-perm-info">
            <span class="user-perm-icon">👤</span>
            <span class="user-perm-name">${perm.name}</span>
            ${this.getAccessBadge('Enabled', perm.enabled)}
          </div>
        </div>
      </div>
    `).join('');
        return `
      <div class="section user-section">
        <div class="section-title">
          <span class="section-icon">👤</span>
          User Permissions
          <span class="count-badge">${userPerms.length}</span>
        </div>
        <div class="permissions-container">
          ${userPermsHTML}
        </div>
      </div>
    `;
    }
    /**
     * Generate complete HTML with modern styling and edit controls
     */
    generateHTML(permSet, filePath) {
        const totalPermissions = permSet.objectPermissions.length +
            permSet.fieldPermissions.length +
            permSet.flowAccesses.length +
            permSet.userPermissions.length;
        // Serialize permission set data for JavaScript
        const permSetData = JSON.stringify(permSet).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Permission Set Visualizer - ${permSet.label}</title>
        <style>
          * {
            box-sizing: border-box;
          }

          html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            height: 100%;
            overflow-x: hidden;
          }

          body {
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
            color: #e0e0e0;
            font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
          }

          #main-container {
            max-width: 1400px;
            margin: 0 auto;
            padding: 20px 15px;
          }

          /* Header Section */
          .header {
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.12) 0%, rgba(6, 182, 212, 0.12) 100%);
            backdrop-filter: blur(20px);
            border: 1px solid rgba(34, 211, 238, 0.3);
            border-radius: 12px;
            padding: 20px 25px;
            margin-bottom: 20px;
            box-shadow: 0 4px 16px rgba(34, 211, 238, 0.15);
          }

          .header-top {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 6px;
          }

          .header-title {
            font-size: 22px;
            font-weight: 700;
            color: #22d3ee;
            margin: 0;
            display: flex;
            align-items: center;
            gap: 10px;
          }

          .edit-mode-btn {
            position: relative;
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.15) 0%, rgba(6, 182, 212, 0.15) 100%);
            color: #22d3ee;
            border: 2px solid #22d3ee;
            padding: 8px 18px;
            border-radius: 8px;
            font-size: 13px;
            font-weight: 700;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 8px;
            transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
            box-shadow: 0 4px 15px rgba(34, 211, 238, 0.2);
            text-transform: uppercase;
            letter-spacing: 0.5px;
            overflow: hidden;
          }

          .edit-mode-btn::before {
            content: '';
            position: absolute;
            top: 0;
            left: -100%;
            width: 100%;
            height: 100%;
            background: linear-gradient(90deg, transparent, rgba(34, 211, 238, 0.3), transparent);
            transition: left 0.5s ease;
          }

          .edit-mode-btn:hover::before {
            left: 100%;
          }

          .edit-mode-btn:hover {
            transform: translateY(-3px) scale(1.05);
            box-shadow: 0 8px 25px rgba(34, 211, 238, 0.4);
            border-color: #67e8f9;
            color: #67e8f9;
          }

          .edit-mode-btn:active {
            transform: translateY(-1px) scale(1.02);
          }

          .edit-mode-btn.active {
            background: linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(5, 150, 105, 0.2) 100%);
            border: 2px solid #10b981;
            color: #10b981;
            box-shadow: 0 4px 15px rgba(16, 185, 129, 0.3);
            animation: pulse 2s infinite;
          }

          .edit-mode-btn.active::before {
            background: linear-gradient(90deg, transparent, rgba(16, 185, 129, 0.4), transparent);
          }

          .edit-mode-btn.active:hover {
            border-color: #34d399;
            color: #34d399;
            box-shadow: 0 8px 25px rgba(16, 185, 129, 0.5);
            transform: translateY(-3px) scale(1.05);
          }

          @keyframes pulse {
            0%, 100% {
              box-shadow: 0 4px 15px rgba(16, 185, 129, 0.3);
            }
            50% {
              box-shadow: 0 4px 25px rgba(16, 185, 129, 0.6);
            }
          }

          .edit-icon {
            font-size: 16px;
            animation: iconBounce 0.5s ease;
          }

          @keyframes iconBounce {
            0%, 100% {
              transform: scale(1);
            }
            50% {
              transform: scale(1.2);
            }
          }

          .edit-mode-btn.active .edit-icon {
            animation: iconPulse 1.5s infinite;
          }

          @keyframes iconPulse {
            0%, 100% {
              transform: scale(1);
            }
            50% {
              transform: scale(1.15);
            }
          }

          .header-icon {
            font-size: 24px;
          }

          .header-label {
            font-size: 14px;
            color: #9e9e9e;
            margin: 0 0 10px 0;
            font-style: italic;
          }

          .header-description {
            font-size: 13px;
            color: #b0b0b0;
            line-height: 1.5;
            margin: 10px 0 0 0;
            padding: 10px 12px;
            background: rgba(0, 0, 0, 0.2);
            border-left: 3px solid #22d3ee;
            border-radius: 4px;
          }

          .header-description-wrapper {
            margin-top: 10px;
          }

          .editable-label,
          .editable-description {
            outline: none;
            transition: all 0.3s ease;
            border-radius: 4px;
          }

          .editable-label {
            display: inline-block;
            padding: 2px 6px;
          }

          .editable-description {
            color: #b0b0b0;
            font-size: 13px;
            line-height: 1.5;
            padding: 10px 12px;
            background: rgba(0, 0, 0, 0.2);
            border-left: 3px solid #22d3ee;
            border-radius: 4px;
            font-style: italic;
            min-height: 40px;
          }

          body.edit-mode .editable-label[contenteditable="true"],
          body.edit-mode .editable-description[contenteditable="true"] {
            background: rgba(34, 211, 238, 0.1);
            border: 1px solid rgba(34, 211, 238, 0.3);
            border-left: 3px solid #22d3ee;
            cursor: text;
          }

          body.edit-mode .editable-label[contenteditable="true"]:hover,
          body.edit-mode .editable-description[contenteditable="true"]:hover {
            background: rgba(34, 211, 238, 0.15);
            border-color: rgba(34, 211, 238, 0.5);
            border-left-color: #22d3ee;
          }

          body.edit-mode .editable-label[contenteditable="true"]:focus,
          body.edit-mode .editable-description[contenteditable="true"]:focus {
            background: rgba(34, 211, 238, 0.2);
            border-color: #22d3ee;
            box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.1);
          }

          .header-meta {
            display: flex;
            gap: 12px;
            margin-top: 12px;
            flex-wrap: wrap;
          }

          .meta-item {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 6px 12px;
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 6px;
            font-size: 12px;
          }

          .meta-item-label {
            color: #9e9e9e;
            font-weight: 500;
          }

          .meta-item-value {
            color: #67e8f9;
            font-weight: 600;
          }

          /* Section Styling - Cyan/Sky Blue Theme */
          .section {
            margin-bottom: 30px;
            background: rgba(34, 211, 238, 0.06);
            border: 1px solid rgba(34, 211, 238, 0.25);
            border-radius: 10px;
            padding: 0;
            overflow: hidden;
            transition: all 0.3s ease;
          }

          .section:hover {
            border-color: rgba(34, 211, 238, 0.4);
            box-shadow: 0 2px 8px rgba(34, 211, 238, 0.2);
          }

          .section-title {
            font-size: 18px;
            font-weight: 600;
            color: #e0e0e0;
            margin: 0;
            padding: 12px 18px;
            background: linear-gradient(90deg, rgba(34, 211, 238, 0.25) 0%, rgba(34, 211, 238, 0.08) 100%);
            border-bottom: 1px solid rgba(34, 211, 238, 0.25);
            display: flex;
            align-items: center;
            gap: 10px;
          }

          .section-icon {
            font-size: 20px;
          }

          .count-badge {
            margin-left: auto;
            background: linear-gradient(135deg, #22d3ee 0%, #06b6d4 100%);
            color: white;
            padding: 3px 10px;
            border-radius: 16px;
            font-size: 12px;
            font-weight: 600;
            box-shadow: 0 2px 6px rgba(34, 211, 238, 0.4);
          }

          /* Permission Cards */
          .permissions-container {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
            gap: 15px;
            padding: 18px;
          }

          .permission-card {
            background: rgba(255, 255, 255, 0.05);
            backdrop-filter: blur(20px);
            border: 1px solid rgba(34, 211, 238, 0.2);
            border-radius: 10px;
            transition: all 0.3s ease;
            overflow: hidden;
            box-shadow: 0 3px 12px rgba(0, 0, 0, 0.3);
          }

          .permission-card:hover {
            border-color: rgba(34, 211, 238, 0.45);
            box-shadow: 0 4px 16px rgba(34, 211, 238, 0.3);
            transform: translateY(-1px);
          }

          .card-header {
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.12) 0%, rgba(6, 182, 212, 0.12) 100%);
            padding: 10px 15px;
            border-bottom: 1px solid rgba(34, 211, 238, 0.2);
            display: flex;
            justify-content: space-between;
            align-items: center;
          }

          .object-name {
            font-size: 15px;
            font-weight: 600;
            color: #22d3ee;
            margin: 0;
          }

          .field-count {
            font-size: 11px;
            color: #9e9e9e;
            font-weight: 500;
          }

          .card-body {
            padding: 12px 15px;
          }

          /* Permission Grid (for CRUD operations) */
          .permission-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 10px;
          }

          .permission-item {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 8px 10px;
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 6px;
            transition: all 0.2s ease;
          }

          .permission-item:hover {
            background: rgba(255, 255, 255, 0.08);
            border-color: rgba(34, 211, 238, 0.35);
          }

          body.edit-mode .permission-item {
            cursor: pointer;
            position: relative;
            border: 2px solid rgba(34, 211, 238, 0.3);
          }

          body.edit-mode .permission-item::after {
            content: '✎';
            position: absolute;
            top: 2px;
            right: 4px;
            font-size: 10px;
            color: rgba(34, 211, 238, 0.6);
            opacity: 0;
            transition: opacity 0.2s ease;
          }

          body.edit-mode .permission-item:hover {
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.2), rgba(6, 182, 212, 0.15));
            border-color: rgba(34, 211, 238, 0.7);
            transform: scale(1.05);
            box-shadow: 0 0 15px rgba(34, 211, 238, 0.4);
          }

          body.edit-mode .permission-item:hover::after {
            opacity: 1;
          }

          body.edit-mode .permission-item:active {
            transform: scale(0.98);
          }

          .permission-label {
            font-size: 12px;
            color: #b0b0b0;
            font-weight: 500;
          }

          .icon-check {
            color: #4caf50;
            font-size: 15px;
            font-weight: bold;
          }

          .icon-cross {
            color: #f44336;
            font-size: 15px;
            font-weight: bold;
          }

          /* Field Permissions List */
          .field-permissions-list {
            display: flex;
            flex-direction: column;
            gap: 6px;
          }

          .field-permission-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 10px;
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 5px;
            transition: all 0.2s ease;
          }

          .field-permission-row:hover {
            background: rgba(255, 255, 255, 0.08);
            border-color: rgba(34, 211, 238, 0.35);
          }

          body.edit-mode .field-permission-row {
            cursor: pointer;
            border: 2px solid rgba(34, 211, 238, 0.3);
          }

          body.edit-mode .field-permission-row:hover {
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.2), rgba(6, 182, 212, 0.15));
            border-color: rgba(34, 211, 238, 0.7);
            box-shadow: 0 0 15px rgba(34, 211, 238, 0.4);
          }

          body.edit-mode .access-badge {
            cursor: pointer;
            transition: all 0.2s ease;
          }

          body.edit-mode .access-badge:hover {
            transform: scale(1.1);
            box-shadow: 0 0 10px rgba(34, 211, 238, 0.5);
          }

          body.edit-mode .access-badge::before {
            content: '✎';
            margin-right: 4px;
            font-size: 10px;
          }

          .field-name-col {
            flex: 1;
          }

          .field-name {
            font-size: 12px;
            color: #e0e0e0;
            font-weight: 500;
          }

          .field-access-col {
            display: flex;
            gap: 6px;
          }

          /* Access Badges */
          .access-badge {
            padding: 3px 8px;
            border-radius: 4px;
            font-size: 10px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }

          .badge-enabled {
            background: linear-gradient(135deg, #4caf50 0%, #66bb6a 100%);
            color: white;
            box-shadow: 0 1px 4px rgba(76, 175, 80, 0.3);
          }

          .badge-disabled {
            background: rgba(244, 67, 54, 0.2);
            color: #f44336;
            border: 1px solid rgba(244, 67, 54, 0.3);
          }

          body.edit-mode .permission-card {
            border: 2px solid rgba(34, 211, 238, 0.4);
            box-shadow: 0 0 20px rgba(34, 211, 238, 0.2);
          }

          body.edit-mode .card-header {
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.18) 0%, rgba(6, 182, 212, 0.18) 100%);
            border-bottom: 2px solid rgba(34, 211, 238, 0.4);
          }

          .edit-hint {
            position: absolute;
            top: 100%;
            right: 0;
            margin-top: 8px;
            background: linear-gradient(135deg, rgba(251, 191, 36, 0.95), rgba(245, 158, 11, 0.95));
            color: #78350f;
            padding: 6px 12px;
            border-radius: 6px;
            font-size: 11px;
            font-weight: 600;
            box-shadow: 0 4px 12px rgba(251, 191, 36, 0.4);
            z-index: 999;
            animation: slideDown 0.3s ease;
            white-space: nowrap;
            border: 1px solid rgba(251, 191, 36, 0.6);
          }

          .header-top {
            position: relative;
          }

          @keyframes slideDown {
            0% {
              transform: translateY(-10px);
              opacity: 0;
            }
            100% {
              transform: translateY(0);
              opacity: 1;
            }
          }
          
          .edit-hint.fade-out {
            animation: slideUp 0.3s ease;
          }
          
          @keyframes slideUp {
            0% {
              transform: translateY(0);
              opacity: 1;
            }
            100% {
              transform: translateY(-10px);
              opacity: 0;
            }
          }

          /* Change Confirmation Modal */
          .confirmation-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.7);
            backdrop-filter: blur(5px);
            z-index: 1000;
            display: flex;
            align-items: center;
            justify-content: center;
            animation: fadeIn 0.3s ease;
          }

          @keyframes fadeIn {
            from {
              opacity: 0;
            }
            to {
              opacity: 1;
            }
          }

          .confirmation-modal {
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
            border: 2px solid rgba(34, 211, 238, 0.5);
            border-radius: 16px;
            padding: 24px;
            max-width: 600px;
            max-height: 80vh;
            overflow-y: auto;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
            animation: modalSlideIn 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55);
          }

          @keyframes modalSlideIn {
            0% {
              transform: scale(0.7) translateY(-50px);
              opacity: 0;
            }
            100% {
              transform: scale(1) translateY(0);
              opacity: 1;
            }
          }

          .confirmation-modal h3 {
            color: #22d3ee;
            font-size: 16px;
            margin: 0 0 16px 0;
            display: flex;
            align-items: center;
            gap: 8px;
          }

          .changes-list {
            background: rgba(34, 211, 238, 0.05);
            border: 1px solid rgba(34, 211, 238, 0.2);
            border-radius: 8px;
            padding: 16px;
            margin-bottom: 20px;
            max-height: 400px;
            overflow-y: auto;
          }

          .change-item {
            background: rgba(255, 255, 255, 0.03);
            border-left: 3px solid #22d3ee;
            padding: 10px 12px;
            margin-bottom: 10px;
            border-radius: 4px;
            font-size: 13px;
            line-height: 1.6;
          }

          .change-item:last-child {
            margin-bottom: 0;
          }

          .change-item .object-name {
            color: #22d3ee;
            font-weight: 600;
          }

          .change-item .field-name {
            color: #67e8f9;
            font-weight: 600;
          }

          .change-item .permission-change {
            color: #e0e0e0;
          }

          .change-item .permission-value {
            color: #10b981;
            font-weight: 600;
          }

          .change-item .permission-value.disabled {
            color: #f43f5e;
          }

          .modal-buttons {
            display: flex;
            gap: 12px;
            justify-content: flex-end;
          }

          .modal-btn {
            padding: 8px 20px;
            border-radius: 7px;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.3s ease;
            border: 2px solid;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }

          .modal-btn-cancel {
            background: rgba(244, 63, 94, 0.1);
            border-color: #f43f5e;
            color: #f43f5e;
          }

          .modal-btn-cancel:hover {
            background: rgba(244, 63, 94, 0.2);
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(244, 63, 94, 0.4);
          }

          .modal-btn-confirm {
            background: linear-gradient(135deg, #10b981 0%, #059669 100%);
            border-color: #10b981;
            color: white;
          }

          .modal-btn-confirm:hover {
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(16, 185, 129, 0.5);
          }

          .changes-list::-webkit-scrollbar {
            width: 8px;
          }

          .changes-list::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.05);
            border-radius: 4px;
          }

          .changes-list::-webkit-scrollbar-thumb {
            background: rgba(34, 211, 238, 0.5);
            border-radius: 4px;
          }

          .changes-list::-webkit-scrollbar-thumb:hover {
            background: rgba(34, 211, 238, 0.7);
          }

          /* Flow Access Card */
          .flow-info,
          .user-perm-info {
            display: flex;
            align-items: center;
            gap: 10px;
          }

          .flow-icon,
          .user-perm-icon {
            font-size: 20px;
          }

          .flow-name,
          .user-perm-name {
            flex: 1;
            font-size: 13px;
            color: #e0e0e0;
            font-weight: 500;
          }

          /* Empty State */
          .empty-section {
            text-align: center;
            padding: 40px 20px;
            color: #757575;
            font-size: 14px;
            background: rgba(255, 255, 255, 0.03);
            border: 2px dashed rgba(255, 255, 255, 0.1);
            border-radius: 10px;
            margin: 18px;
          }

          /* Scrollbar Styling */
          ::-webkit-scrollbar {
            width: 10px;
            height: 10px;
          }

          ::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.05);
            border-radius: 5px;
          }

          ::-webkit-scrollbar-thumb {
            background: linear-gradient(135deg, #22d3ee 0%, #06b6d4 100%);
            border-radius: 5px;
          }

          ::-webkit-scrollbar-thumb:hover {
            background: linear-gradient(135deg, #06b6d4 0%, #67e8f9 100%);
          }

          /* Responsive Design */
          @media (max-width: 1200px) {
            .permissions-container {
              grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
            }
          }

          @media (max-width: 768px) {
            .permissions-container {
              grid-template-columns: 1fr;
            }

            .permission-grid {
              grid-template-columns: repeat(2, 1fr);
            }

            .header-title {
              font-size: 18px;
            }

            #main-container {
              padding: 15px 10px;
            }
          }
        </style>
      </head>
      <body>
        <div id="main-container">
          <!-- Header Section -->
          <div class="header">
            <div class="header-top">
              <h1 class="header-title">
                <span class="header-icon">🔐</span>
                <span class="editable-label" id="permSetLabel" contenteditable="false">${permSet.label}</span>
              </h1>
              <button class="edit-mode-btn" id="editModeBtn" title="Toggle Edit Mode">
                <span class="edit-icon">✏️</span> Edit Mode
              </button>
            </div>
            <div class="header-label">${permSet.name}</div>
            <div class="header-description-wrapper">
              <div class="editable-description" id="permSetDescription" contenteditable="false">${permSet.description || 'No description'}</div>
            </div>
            <div class="header-meta">
              ${permSet.license ? `
              <div class="meta-item">
                <span class="meta-item-label">License:</span>
                <span class="meta-item-value">${permSet.license}</span>
              </div>
              ` : ''}
              <div class="meta-item">
                <span class="meta-item-label">Total Permissions:</span>
                <span class="meta-item-value">${totalPermissions}</span>
              </div>
            </div>
          </div>

          <!-- Flow Accesses Section -->
          ${this.generateFlowAccessesSection(permSet.flowAccesses)}

          <!-- Object Permissions Section -->
          ${this.generateObjectPermissionsSection(permSet.objectPermissions)}

          <!-- Field Permissions Section -->
          ${this.generateFieldPermissionsSection(permSet)}

          <!-- User Permissions Section -->
          ${this.generateUserPermissionsSection(permSet.userPermissions)}
        </div>

        <script>
          (function() {
            // Get VS Code API
            const vscode = acquireVsCodeApi();
            
            // Permission set data
            let permissionSetData = JSON.parse('${permSetData}');
            let editMode = false;
            let hasChanges = false; // Track if any changes were made
            let changeLog = []; // Track all changes made
            
            // Edit mode button
            const editModeBtn = document.getElementById('editModeBtn');
            
            const labelElem = document.getElementById('permSetLabel');
            const descElem = document.getElementById('permSetDescription');
            let originalLabel = labelElem.textContent;
            let originalDescription = descElem.textContent;
            
            editModeBtn.addEventListener('click', function() {
              editMode = !editMode;
              document.body.classList.toggle('edit-mode', editMode);
              editModeBtn.classList.toggle('active', editMode);
              editModeBtn.innerHTML = editMode 
                ? '<span class="edit-icon">💾</span> Save Changes' 
                : '<span class="edit-icon">✏️</span> Edit Mode';
              
              // Toggle contenteditable for label and description
              labelElem.contentEditable = editMode;
              descElem.contentEditable = editMode;
              
              if (editMode) {
                // Store original values
                originalLabel = labelElem.textContent;
                originalDescription = descElem.textContent;
                // Reset changes
                hasChanges = false;
                changeLog = [];
              } else {
                // Check if label or description changed
                const newLabel = labelElem.textContent.trim();
                const newDesc = descElem.textContent.trim();
                
                if (newLabel !== originalLabel) {
                  hasChanges = true;
                  changeLog.push({
                    type: 'metadata',
                    field: 'Label',
                    oldValue: originalLabel,
                    newValue: newLabel
                  });
                  permissionSetData.label = newLabel;
                }
                
                if (newDesc !== originalDescription) {
                  hasChanges = true;
                  changeLog.push({
                    type: 'metadata',
                    field: 'Description',
                    oldValue: originalDescription,
                    newValue: newDesc
                  });
                  permissionSetData.description = newDesc;
                }
                
                // Show confirmation if changes were made
                if (hasChanges) {
                  showChangeConfirmation();
                } else {
                  console.log('No changes to save');
                }
              }
            });
            
            // Add click handlers to permission items and field badges
            document.addEventListener('click', function(e) {
              if (!editMode) return;
              
              const permItem = e.target.closest('.permission-item');
              if (permItem) {
                handlePermissionToggle(permItem);
                return;
              }
              
              const accessBadge = e.target.closest('.access-badge');
              if (accessBadge) {
                handleFieldPermissionToggle(accessBadge);
                return;
              }
            });
            
            function handlePermissionToggle(permItem) {
              // Get data attributes
              const objectName = permItem.closest('.permission-card')?.querySelector('.object-name')?.textContent;
              const permType = permItem.querySelector('.permission-label')?.textContent.toLowerCase();
              
              if (!objectName || !permType) return;
              
              // Find the permission in data
              const objPerm = permissionSetData.objectPermissions.find(p => p.object === objectName);
              if (!objPerm) return;
              
              // Toggle the permission
              const permissionMap = {
                'read': 'allowRead',
                'create': 'allowCreate',
                'edit': 'allowEdit',
                'delete': 'allowDelete',
                'view all': 'viewAllRecords',
                'modify all': 'modifyAllRecords'
              };
              
              const key = permissionMap[permType];
              if (key) {
                const oldValue = objPerm[key];
                objPerm[key] = !objPerm[key];
                hasChanges = true; // Mark that changes were made
                
                // Log the change
                changeLog.push({
                  type: 'object',
                  object: objectName,
                  permission: permType,
                  oldValue: oldValue,
                  newValue: objPerm[key]
                });
                
                // Update UI
                const icon = permItem.querySelector('.icon-check, .icon-cross');
                if (icon) {
                  icon.className = objPerm[key] ? 'icon-check' : 'icon-cross';
                  icon.textContent = objPerm[key] ? '✓' : '✗';
                }
                
                // Visual feedback
                permItem.style.background = 'rgba(16, 185, 129, 0.3)';
                permItem.style.transform = 'scale(1.1)';
                setTimeout(() => {
                  permItem.style.background = '';
                  permItem.style.transform = '';
                }, 200);
              }
            }
            
            function handleFieldPermissionToggle(badge) {
              // Get field name and permission type
              const fieldRow = badge.closest('.field-permission-row');
              if (!fieldRow) return;
              
              const fieldNameElem = fieldRow.querySelector('.field-name');
              if (!fieldNameElem) return;
              
              const fieldText = fieldNameElem.textContent;
              const badgeText = badge.textContent.replace('✎', '').trim().toLowerCase();
              
              // Get object name from card header
              const objectName = fieldRow.closest('.permission-card')?.querySelector('.object-name')?.textContent;
              if (!objectName) return;
              
              // Find the full field name
              const fullFieldName = objectName + '.' + fieldText;
              
              // Find the field permission in data
              const fieldPerm = permissionSetData.fieldPermissions.find(fp => fp.field === fullFieldName);
              if (!fieldPerm) return;
              
              // Toggle based on badge type
              if (badgeText === 'read') {
                const oldValue = fieldPerm.readable;
                fieldPerm.readable = !fieldPerm.readable;
                updateFieldBadge(badge, fieldPerm.readable);
                hasChanges = true;
                
                // Log the change
                changeLog.push({
                  type: 'field',
                  object: objectName,
                  field: fieldText,
                  permission: 'Readable',
                  oldValue: oldValue,
                  newValue: fieldPerm.readable
                });
              } else if (badgeText === 'edit') {
                const oldValue = fieldPerm.editable;
                fieldPerm.editable = !fieldPerm.editable;
                updateFieldBadge(badge, fieldPerm.editable);
                hasChanges = true;
                
                // Log the change
                changeLog.push({
                  type: 'field',
                  object: objectName,
                  field: fieldText,
                  permission: 'Editable',
                  oldValue: oldValue,
                  newValue: fieldPerm.editable
                });
              }
              
              // Visual feedback
              fieldRow.style.background = 'rgba(16, 185, 129, 0.3)';
              fieldRow.style.transform = 'scale(1.02)';
              setTimeout(() => {
                fieldRow.style.background = '';
                fieldRow.style.transform = '';
              }, 200);
            }
            
            function updateFieldBadge(badge, enabled) {
              if (enabled) {
                badge.className = 'access-badge badge-enabled';
              } else {
                badge.className = 'access-badge badge-disabled';
              }
            }
            
            function showEditHint() {
              const hint = document.createElement('div');
              hint.className = 'edit-hint';
              hint.id = 'editHint';
              hint.innerHTML = '💡 Click to toggle';
              
              // Append to header-top instead of body
              const headerTop = document.querySelector('.header-top');
              if (headerTop) {
                headerTop.appendChild(hint);
              }
              
              // Auto-hide after 4 seconds
              setTimeout(() => {
                if (editMode) { // Only hide if still in edit mode
                  hint.classList.add('fade-out');
                  setTimeout(() => hint.remove(), 400);
                }
              }, 4000);
            }
            
            function removeEditHint() {
              const hint = document.getElementById('editHint');
              if (hint) {
                hint.classList.add('fade-out');
                setTimeout(() => hint.remove(), 400);
              }
            }
            
            function showChangeConfirmation() {
              // Create overlay
              const overlay = document.createElement('div');
              overlay.className = 'confirmation-overlay';
              
              // Create modal
              const modal = document.createElement('div');
              modal.className = 'confirmation-modal';
              
              // Build changes HTML
              let changesHTML = '';
              changeLog.forEach(change => {
                if (change.type === 'metadata') {
                  changesHTML += \`
                    <div class="change-item">
                      <div><span class="object-name">📋 \${change.field}</span></div>
                      <div class="permission-change">
                        <span class="permission-value" style="color: #f59e0b;">"\${change.oldValue || '(empty)'}"</span>
                        →
                        <span class="permission-value" style="color: #10b981;">"\${change.newValue || '(empty)'}"</span>
                      </div>
                    </div>
                  \`;
                } else if (change.type === 'object') {
                  changesHTML += \`
                    <div class="change-item">
                      <div><span class="object-name">\${change.object}</span></div>
                      <div class="permission-change">
                        <strong>\${change.permission.charAt(0).toUpperCase() + change.permission.slice(1)}</strong>: 
                        <span class="permission-value \${change.oldValue ? '' : 'disabled'}">\${change.oldValue ? 'Enabled' : 'Disabled'}</span>
                        →
                        <span class="permission-value \${change.newValue ? '' : 'disabled'}">\${change.newValue ? 'Enabled' : 'Disabled'}</span>
                      </div>
                    </div>
                  \`;
                } else if (change.type === 'field') {
                  changesHTML += \`
                    <div class="change-item">
                      <div><span class="object-name">\${change.object}</span> → <span class="field-name">\${change.field}</span></div>
                      <div class="permission-change">
                        <strong>\${change.permission}</strong>: 
                        <span class="permission-value \${change.oldValue ? '' : 'disabled'}">\${change.oldValue ? 'Enabled' : 'Disabled'}</span>
                        →
                        <span class="permission-value \${change.newValue ? '' : 'disabled'}">\${change.newValue ? 'Enabled' : 'Disabled'}</span>
                      </div>
                    </div>
                  \`;
                }
              });
              
              modal.innerHTML = \`
                <h3>
                  <span>📝</span>
                  Review Changes (\${changeLog.length})
                </h3>
                <div class="changes-list">
                  \${changesHTML}
                </div>
                <div class="modal-buttons">
                  <button class="modal-btn modal-btn-cancel" id="cancelBtn">Cancel</button>
                  <button class="modal-btn modal-btn-confirm" id="confirmBtn">Confirm & Save</button>
                </div>
              \`;
              
              overlay.appendChild(modal);
              document.body.appendChild(overlay);
              
              // Button handlers
              document.getElementById('cancelBtn').addEventListener('click', function() {
                overlay.remove();
                // Re-enable edit mode
                editMode = true;
                document.body.classList.add('edit-mode');
                editModeBtn.classList.add('active');
                editModeBtn.innerHTML = '<span class="edit-icon">💾</span> Save Changes';
              });
              
              document.getElementById('confirmBtn').addEventListener('click', function() {
                overlay.remove();
                saveChanges();
              });
              
              // Close on overlay click
              overlay.addEventListener('click', function(e) {
                if (e.target === overlay) {
                  overlay.remove();
                  // Re-enable edit mode
                  editMode = true;
                  document.body.classList.add('edit-mode');
                  editModeBtn.classList.add('active');
                  editModeBtn.innerHTML = '<span class="edit-icon">💾</span> Save Changes';
                }
              });
            }
            
            function saveChanges() {
              // Send updated permission set to extension
              vscode.postMessage({
                type: 'savePermissionSet',
                data: permissionSetData,
                filePath: '${filePath || ''}'
              });
              
              // Show modern save notification in center
              const overlay = document.createElement('div');
              overlay.className = 'save-overlay';
              
              const notification = document.createElement('div');
              notification.className = 'save-notification';
              notification.innerHTML = \`
                <div class="save-spinner"></div>
                <div class="save-content">
                  <div class="save-icon">💾</div>
                  <div class="save-text">Saving changes...</div>
                </div>
              \`;
              
              overlay.appendChild(notification);
              document.body.appendChild(overlay);
              
              setTimeout(() => {
                overlay.classList.add('fade-out');
                setTimeout(() => overlay.remove(), 400);
              }, 2000);
            }
            
            // Listen for messages from extension
            window.addEventListener('message', event => {
              const message = event.data;
              switch (message.type) {
                case 'saveDone':
                  console.log('Save completed successfully');
                  break;
                case 'saveError':
                  alert('Error saving changes: ' + message.error);
                  break;
              }
            });
          })();
        </script>
        
        <style>
          /* Save Notification Overlay */
          .save-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.6);
            backdrop-filter: blur(4px);
            z-index: 2000;
            display: flex;
            align-items: center;
            justify-content: center;
            animation: fadeIn 0.3s ease;
          }

          .save-overlay.fade-out {
            animation: fadeOut 0.4s ease;
          }

          @keyframes fadeIn {
            from {
              opacity: 0;
            }
            to {
              opacity: 1;
            }
          }

          @keyframes fadeOut {
            from {
              opacity: 1;
            }
            to {
              opacity: 0;
            }
          }

          .save-notification {
            background: linear-gradient(145deg, #1a1a2e 0%, #16213e 100%);
            border: 2px solid rgba(16, 185, 129, 0.6);
            border-radius: 20px;
            padding: 30px 50px;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 20px;
            box-shadow: 0 10px 40px rgba(16, 185, 129, 0.3),
                        0 0 0 1px rgba(255, 255, 255, 0.1);
            animation: slideInScale 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
            position: relative;
            overflow: hidden;
          }

          .save-notification::before {
            content: '';
            position: absolute;
            top: 0;
            left: -100%;
            width: 100%;
            height: 100%;
            background: linear-gradient(90deg, transparent, rgba(16, 185, 129, 0.2), transparent);
            animation: shimmer 2s infinite;
          }

          @keyframes slideInScale {
            0% {
              transform: scale(0.5) translateY(50px);
              opacity: 0;
            }
            100% {
              transform: scale(1) translateY(0);
              opacity: 1;
            }
          }

          @keyframes shimmer {
            0% {
              left: -100%;
            }
            100% {
              left: 100%;
            }
          }

          .save-spinner {
            width: 50px;
            height: 50px;
            border: 4px solid rgba(16, 185, 129, 0.2);
            border-top-color: #10b981;
            border-radius: 50%;
            animation: spin 1s linear infinite;
          }

          @keyframes spin {
            to {
              transform: rotate(360deg);
            }
          }

          .save-content {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 12px;
            z-index: 1;
          }

          .save-icon {
            font-size: 32px;
            animation: bounce 1s infinite;
          }

          @keyframes bounce {
            0%, 100% {
              transform: translateY(0);
            }
            50% {
              transform: translateY(-10px);
            }
          }

          .save-text {
            color: #10b981;
            font-size: 14px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 1px;
            text-shadow: 0 2px 10px rgba(16, 185, 129, 0.5);
          }
        </style>
      </body>
      </html>
    `;
    }
}
exports.PermissionSetPanel = PermissionSetPanel;


/***/ }),
/* 74 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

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
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.PermissionSetWriter = void 0;
const xmlbuilder = __importStar(__webpack_require__(23));
/**
 * Permission Set Writer - Converts Permission Set data structure back to Salesforce XML format
 */
class PermissionSetWriter {
    /**
     * Generate XML string from PermissionSet data
     * @param permSet The permission set to convert
     * @returns XML string formatted for Salesforce
     */
    generateXML(permSet) {
        // Create root element with namespace
        const root = xmlbuilder.create('PermissionSet', {
            version: '1.0',
            encoding: 'UTF-8'
        });
        root.att('xmlns', 'http://soap.sforce.com/2006/04/metadata');
        // Add description if present
        if (permSet.description) {
            root.ele('description', permSet.description);
        }
        // Add label
        root.ele('label', permSet.label);
        // Add license if present
        if (permSet.license) {
            root.ele('license', permSet.license);
        }
        // Add flow accesses (sorted alphabetically)
        const sortedFlows = [...permSet.flowAccesses].sort((a, b) => a.flow.localeCompare(b.flow));
        sortedFlows.forEach(flow => {
            const flowEle = root.ele('flowAccesses');
            flowEle.ele('enabled', flow.enabled.toString());
            flowEle.ele('flow', flow.flow);
        });
        // Add object permissions (sorted alphabetically)
        const sortedObjectPerms = [...permSet.objectPermissions].sort((a, b) => a.object.localeCompare(b.object));
        sortedObjectPerms.forEach(objPerm => {
            const objEle = root.ele('objectPermissions');
            objEle.ele('allowCreate', objPerm.allowCreate.toString());
            objEle.ele('allowDelete', objPerm.allowDelete.toString());
            objEle.ele('allowEdit', objPerm.allowEdit.toString());
            objEle.ele('allowRead', objPerm.allowRead.toString());
            objEle.ele('modifyAllRecords', objPerm.modifyAllRecords.toString());
            objEle.ele('object', objPerm.object);
            objEle.ele('viewAllRecords', objPerm.viewAllRecords.toString());
        });
        // Add field permissions (sorted alphabetically)
        const sortedFieldPerms = [...permSet.fieldPermissions].sort((a, b) => a.field.localeCompare(b.field));
        sortedFieldPerms.forEach(fieldPerm => {
            const fieldEle = root.ele('fieldPermissions');
            fieldEle.ele('editable', fieldPerm.editable.toString());
            fieldEle.ele('field', fieldPerm.field);
            fieldEle.ele('readable', fieldPerm.readable.toString());
        });
        // Add user permissions (sorted alphabetically)
        const sortedUserPerms = [...permSet.userPermissions].sort((a, b) => a.name.localeCompare(b.name));
        sortedUserPerms.forEach(userPerm => {
            const userEle = root.ele('userPermissions');
            userEle.ele('enabled', userPerm.enabled.toString());
            userEle.ele('name', userPerm.name);
        });
        // Generate XML with proper formatting
        return root.end({
            pretty: true,
            indent: '    ', // 4 spaces for indentation
            newline: '\n'
        });
    }
}
exports.PermissionSetWriter = PermissionSetWriter;


/***/ }),
/* 75 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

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
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.LwrServer = void 0;
const path = __importStar(__webpack_require__(3));
const fs = __importStar(__webpack_require__(4));
const vscode = __importStar(__webpack_require__(2));
const child_process_1 = __webpack_require__(76);
/**
 * Official LWR server manager
 * Manages LWR server lifecycle and component syncing
 */
class LwrServer {
    constructor(extensionPath, workspaceStoragePath) {
        this.lwrProcess = null;
        this.port = 3333;
        this.isRunning = false;
        this.extensionPath = extensionPath;
        this.workspaceStoragePath = workspaceStoragePath;
        // LWR project will be in workspace storage (writable!)
        this.lwrProjectPath = path.join(workspaceStoragePath, 'lwr-preview');
        this.lwrModulesPath = path.join(this.lwrProjectPath, 'src', 'modules', 'c');
        console.log(`📁 Extension Path (read-only): ${extensionPath}`);
        console.log(`📁 Workspace Storage Path (writable): ${workspaceStoragePath}`);
        console.log(`📁 LWR Project Path: ${this.lwrProjectPath}`);
        console.log(`📁 LWR Modules Path: ${this.lwrModulesPath}`);
    }
    /**
     * Ensure LWR project exists in workspace storage
     * Copies template from extension on first use
     */
    async ensureLwrProjectExists() {
        // Check if LWR project already exists in workspace storage
        if (fs.existsSync(this.lwrProjectPath)) {
            console.log('✅ LWR project already exists in workspace storage');
            return;
        }
        console.log('🔨 Initializing LWR project in workspace storage...');
        // Find template in extension
        const templatePath = path.join(this.extensionPath, 'lwr-preview-template');
        if (!fs.existsSync(templatePath)) {
            throw new Error(`LWR template not found at: ${templatePath}`);
        }
        // Ensure workspace storage directory exists
        if (!fs.existsSync(this.workspaceStoragePath)) {
            fs.mkdirSync(this.workspaceStoragePath, { recursive: true });
        }
        // Copy template to workspace storage (EXCLUDING node_modules - LWR runs from template)
        console.log('📦 Copying template configuration (instant - no node_modules)...');
        this.copyDirectoryRecursive(templatePath, this.lwrProjectPath, ['node_modules']);
        // Create symlink to template's node_modules so LWR can find npm packages
        const nodeModulesLink = path.join(this.lwrProjectPath, 'node_modules');
        const nodeModulesTarget = path.join(templatePath, 'node_modules');
        if (!fs.existsSync(nodeModulesLink)) {
            try {
                fs.symlinkSync(nodeModulesTarget, nodeModulesLink, 'junction');
                console.log('🔗 Created symlink to node_modules');
            }
            catch (symlinkError) {
                console.warn('⚠️ Could not create symlink, copying node_modules instead (this may take a moment)...');
                this.copyDirectoryRecursive(nodeModulesTarget, nodeModulesLink);
            }
        }
        console.log('✅ LWR project initialized in workspace storage');
        console.log(`   Template: ${templatePath}`);
        console.log(`   Target: ${this.lwrProjectPath}`);
        console.log(`   💡 LWR will run from workspace storage with template's node_modules`);
    }
    /**
     * Recursively copy directory
     */
    copyDirectoryRecursive(src, dest, exclude = []) {
        // Create destination directory
        if (!fs.existsSync(dest)) {
            fs.mkdirSync(dest, { recursive: true });
        }
        // Read all entries in source directory
        const entries = fs.readdirSync(src, { withFileTypes: true });
        for (const entry of entries) {
            // Skip excluded directories/files
            if (exclude.includes(entry.name)) {
                console.log(`   Skipping: ${entry.name}`);
                continue;
            }
            const srcPath = path.join(src, entry.name);
            const destPath = path.join(dest, entry.name);
            if (entry.isDirectory()) {
                // Recursively copy subdirectories
                this.copyDirectoryRecursive(srcPath, destPath, exclude);
            }
            else {
                // Copy file
                fs.copyFileSync(srcPath, destPath);
            }
        }
    }
    /**
     * Start the LWR server
     */
    async start() {
        // Ensure LWR project exists first
        await this.ensureLwrProjectExists();
        if (this.isRunning) {
            console.log(`⚠️ LWR Server already running on port ${this.port}`);
            return this.port;
        }
        return new Promise((resolve, reject) => {
            try {
                console.log(`🚀 Starting LWR server...`);
                console.log(`📂 Working directory: ${this.lwrProjectPath}`);
                console.log(`🔍 Platform: ${process.platform}`);
                console.log(`🔍 Node version: ${process.version}`);
                console.log(`🔍 PATH: ${process.env.PATH?.substring(0, 200)}...`);
                // Check if LWR project exists
                if (!fs.existsSync(this.lwrProjectPath)) {
                    throw new Error(`LWR project path does not exist: ${this.lwrProjectPath}`);
                }
                const lwrConfig = path.join(this.lwrProjectPath, 'lwr.config.json');
                if (!fs.existsSync(lwrConfig)) {
                    throw new Error(`lwr.config.json not found at: ${lwrConfig}`);
                }
                // Start LWR dev server
                // Run lwr CLI from template (where node_modules actually is)
                const templatePath = path.join(this.extensionPath, 'lwr-preview-template');
                const lwrCliPath = path.join(templatePath, 'node_modules', 'lwr', 'build', 'es', 'cli', 'cli.js');
                console.log(`🔍 Running command: node ${lwrCliPath} dev --port ${this.port}`);
                console.log(`🔍 Working directory: ${this.lwrProjectPath}`);
                console.log(`🔍 LWR CLI path exists: ${fs.existsSync(lwrCliPath)}`);
                // Run LWR from template, but use workspace storage as working directory
                this.lwrProcess = (0, child_process_1.spawn)('node', [lwrCliPath, 'dev', '--port', String(this.port)], {
                    cwd: this.lwrProjectPath, // Runtime data (synced components) in workspace storage
                    stdio: ['ignore', 'pipe', 'pipe'],
                    env: {
                        ...process.env,
                        NODE_OPTIONS: '--no-warnings',
                        NODE_PATH: path.join(templatePath, 'node_modules') // Tell Node where to find modules
                    }
                });
                // Handle stdout
                this.lwrProcess.stdout?.on('data', (data) => {
                    const output = data.toString();
                    console.log(`[LWR] ${output.trim()}`);
                    // Check if server started successfully
                    if (output.includes('Server started') || output.includes(`http://localhost:${this.port}`)) {
                        this.isRunning = true;
                        console.log(`✅ LWR Server started on http://localhost:${this.port}`);
                        resolve(this.port);
                    }
                });
                // Handle stderr
                this.lwrProcess.stderr?.on('data', (data) => {
                    const error = data.toString();
                    console.error(`[LWR Error] ${error.trim()}`);
                });
                // Handle process exit
                this.lwrProcess.on('exit', (code) => {
                    console.log(`[LWR] Process exited with code ${code}`);
                    this.isRunning = false;
                    this.lwrProcess = null;
                });
                // Handle process error
                this.lwrProcess.on('error', (error) => {
                    console.error(`[LWR] Process error:`, error);
                    reject(error);
                });
                // Timeout after 30 seconds
                setTimeout(() => {
                    if (!this.isRunning) {
                        console.log(`⏱️ LWR server start timeout - assuming it's running`);
                        this.isRunning = true;
                        resolve(this.port);
                    }
                }, 30000);
            }
            catch (error) {
                console.error(`❌ Failed to start LWR server:`, error);
                reject(error);
            }
        });
    }
    /**
     * Stop the LWR server
     */
    async stop() {
        if (this.lwrProcess) {
            console.log(`🛑 Stopping LWR server...`);
            this.lwrProcess.kill();
            this.lwrProcess = null;
            this.isRunning = false;
            console.log(`✅ LWR server stopped`);
        }
    }
    /**
     * Get the server port
     */
    getPort() {
        return this.port;
    }
    /**
     * Check if server is running
     */
    isServerRunning() {
        return this.isRunning;
    }
    /**
     * Sync component from SFDX to LWR modules
     */
    async syncComponent(namespace, componentName) {
        console.log(`🔄 Syncing component: ${namespace}/${componentName}`);
        try {
            // Find component in SFDX structure
            const componentPath = await this.findComponentInSfdx(componentName);
            if (!componentPath) {
                console.log(`❌ Component not found: ${componentName}`);
                return false;
            }
            console.log(`✅ Found component at: ${componentPath}`);
            // Create target directory in LWR modules
            const targetPath = path.join(this.lwrModulesPath, componentName);
            if (!fs.existsSync(targetPath)) {
                fs.mkdirSync(targetPath, { recursive: true });
            }
            // Copy all component files
            const files = fs.readdirSync(componentPath);
            for (const file of files) {
                const srcFile = path.join(componentPath, file);
                const destFile = path.join(targetPath, file);
                if (fs.statSync(srcFile).isFile()) {
                    fs.copyFileSync(srcFile, destFile);
                    console.log(`📄 Copied: ${file}`);
                }
            }
            // Create preview wrapper for this component
            await this.createPreviewWrapper(namespace, componentName);
            console.log(`✅ Component synced successfully`);
            return true;
        }
        catch (error) {
            console.error(`❌ Failed to sync component:`, error);
            return false;
        }
    }
    /**
     * Create a preview wrapper component that imports and renders the target component
     */
    async createPreviewWrapper(namespace, componentName) {
        const wrapperName = `${componentName}Preview`;
        const wrapperPath = path.join(this.lwrModulesPath, wrapperName);
        if (!fs.existsSync(wrapperPath)) {
            fs.mkdirSync(wrapperPath, { recursive: true });
        }
        // Create JS file with import
        const jsContent = `import { LightningElement } from "lwc";
import ${componentName} from "${namespace}/${componentName}";

export default class ${componentName.charAt(0).toUpperCase() + componentName.slice(1)}Preview extends LightningElement {
  componentConstructor = ${componentName};
}
`;
        // Create HTML file with lwc:dynamic
        const htmlContent = `<template>
  <div class="preview-wrapper">
    <div class="preview-header">
      <h1>⚡ Lightning Web Component Preview</h1>
      <div class="component-name">${namespace}/${componentName}</div>
    </div>
    <div class="component-container">
      <lwc:component lwc:is={componentConstructor}></lwc:component>
    </div>
  </div>
</template>
`;
        // Create CSS file
        const cssContent = `.preview-wrapper {
  min-height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.preview-header {
  background: white;
  padding: 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.preview-header h1 {
  margin: 0 0 8px 0;
  font-size: 24px;
  color: #1a1a1a;
}

.component-name {
  font-family: "Courier New", monospace;
  color: #667eea;
  font-size: 14px;
}

.component-container {
  background: white;
  padding: 40px;
  min-height: 400px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}
`;
        fs.writeFileSync(path.join(wrapperPath, `${wrapperName}.js`), jsContent);
        fs.writeFileSync(path.join(wrapperPath, `${wrapperName}.html`), htmlContent);
        fs.writeFileSync(path.join(wrapperPath, `${wrapperName}.css`), cssContent);
        console.log(`✅ Created preview wrapper: ${wrapperName}`);
    }
    /**
     * Find component in SFDX project structure
     */
    async findComponentInSfdx(componentName) {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (workspaceFolders && workspaceFolders.length > 0) {
            console.log(`📂 Searching in workspace: ${workspaceFolders[0].uri.fsPath}`);
            // Search patterns for SFDX structure
            const searchPatterns = [
                `**/force-app/main/default/lwc/${componentName}`,
                `**/lwc/${componentName}`,
                `**/test-lwc/${componentName}`
            ];
            for (const pattern of searchPatterns) {
                const files = await vscode.workspace.findFiles(`${pattern}/*.js`, '**/node_modules/**');
                if (files.length > 0) {
                    const componentDir = path.dirname(files[0].fsPath);
                    console.log(`✅ Found using pattern: ${pattern}`);
                    return componentDir;
                }
            }
        }
        // Fallback: Direct file system search
        const possiblePaths = [
            path.join(process.cwd(), 'force-app', 'main', 'default', 'lwc', componentName),
            path.join(process.cwd(), 'lwc', componentName),
            path.join(process.cwd(), 'test-lwc', componentName),
            path.join(process.cwd(), 'src', 'lwc', componentName)
        ];
        for (const componentPath of possiblePaths) {
            if (fs.existsSync(componentPath)) {
                console.log(`✅ Found at: ${componentPath}`);
                return componentPath;
            }
        }
        return null;
    }
    /**
     * Get preview URL for a component
     */
    getPreviewUrl(namespace, componentName) {
        // Use LWR preview route with dynamic component loading
        return `http://localhost:${this.port}/preview/${namespace}/${componentName}`;
    }
}
exports.LwrServer = LwrServer;


/***/ }),
/* 76 */
/***/ ((module) => {

"use strict";
module.exports = require("child_process");

/***/ }),
/* 77 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {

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
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(__webpack_require__(2));
const PreviewManager_1 = __webpack_require__(1);
let previewManager;
function activate(context) {
    console.log('========================================');
    console.log('🚀 Salesforce Metadata Visualizer extension is now active');
    console.log('📅 Activation time:', new Date().toISOString());
    console.log('========================================');
    // Initialize preview manager with context
    previewManager = new PreviewManager_1.PreviewManager(context);
    // Register command to manually show visualizer
    const showPreviewCommand = vscode.commands.registerCommand('salesforce-metadata.showVisualizer', async () => {
        const activeEditor = vscode.window.activeTextEditor;
        if (activeEditor && previewManager.isSupportedFile(activeEditor.document.fileName)) {
            // Ensure document is in ViewColumn.One
            await vscode.window.showTextDocument(activeEditor.document, {
                viewColumn: vscode.ViewColumn.One,
                preserveFocus: false,
                preview: false
            });
            await previewManager.showPreview(activeEditor.document.uri, context.extensionUri);
        }
        else {
            vscode.window.showInformationMessage('Please open a .object-meta.xml, .flow-meta.xml, .flexipage-meta.xml, .app-meta.xml, or .permissionset-meta.xml file to view the metadata visualizer');
        }
    });
    // Register command to reveal workspace storage (for debugging)
    const revealStorageCommand = vscode.commands.registerCommand('salesforce-metadata.revealStorage', async () => {
        const storagePath = context.storageUri?.fsPath || context.globalStorageUri.fsPath;
        if (storagePath) {
            vscode.window.showInformationMessage(`Workspace Storage: ${storagePath}`, 'Open in Finder/Explorer', 'Copy Path').then(selection => {
                if (selection === 'Open in Finder/Explorer') {
                    vscode.env.openExternal(vscode.Uri.file(storagePath));
                }
                else if (selection === 'Copy Path') {
                    vscode.env.clipboard.writeText(storagePath);
                    vscode.window.showInformationMessage('Path copied to clipboard');
                }
            });
        }
        else {
            vscode.window.showErrorMessage('Workspace storage not available');
        }
    });
    // Update preview when switching between supported files (also handles initial open)
    const onDidChangeActiveTextEditor = vscode.window.onDidChangeActiveTextEditor(async (editor) => {
        console.log('🔍 onDidChangeActiveTextEditor event fired, editor:', editor ? 'EXISTS' : 'UNDEFINED');
        if (editor) {
            console.log('🔍 Editor file:', editor.document.fileName);
            const isSupported = previewManager.isSupportedFile(editor.document.fileName);
            console.log('🔍 isSupportedFile result:', isSupported);
            if (isSupported) {
                console.log('🔍 onDidChangeActiveTextEditor - file:', editor.document.fileName);
                // Ensure the document is in ViewColumn.One
                if (editor.viewColumn !== vscode.ViewColumn.One) {
                    await vscode.window.showTextDocument(editor.document, {
                        viewColumn: vscode.ViewColumn.One,
                        preserveFocus: false,
                        preview: false
                    });
                }
                // Check file type and handle accordingly
                if (previewManager.isLwcFile(editor.document.fileName)) {
                    // LWC file - show LWC preview
                    console.log('🔍 Switching to LWC file, showing LWC preview');
                    await previewManager.showPreview(editor.document.uri, context.extensionUri);
                }
                else if (previewManager.isSalesforceFlowFile(editor.document.fileName) ||
                    previewManager.isSalesforceFlexipageFile(editor.document.fileName) ||
                    previewManager.isSalesforceAppFile(editor.document.fileName) ||
                    previewManager.isPermissionSetFile(editor.document.fileName) ||
                    previewManager.isSalesforceObjectFile(editor.document.fileName)) {
                    // Flow, FlexiPage, App, Permission Set, or Object file - show preview
                    console.log('🔍 Switching to Flow/FlexiPage/App/PermissionSet/Object file, showing preview');
                    await previewManager.showPreview(editor.document.uri, context.extensionUri);
                }
            }
            else {
                // Show unsupported message if a non-Salesforce file is opened
                // (only if the preview panel is already open)
                console.log('🔍 Unsupported file type');
                previewManager.showUnsupported();
            }
        }
    });
    // Refresh preview when files change
    const onDidSaveTextDocument = vscode.workspace.onDidSaveTextDocument(async (document) => {
        if (previewManager.isSupportedFile(document.fileName)) {
            console.log('🔍 onDidSaveTextDocument - file:', document.fileName);
            // For all supported metadata types, refresh by showing preview again
            if (previewManager.isLwcFile(document.fileName) ||
                previewManager.isSalesforceFlowFile(document.fileName) ||
                previewManager.isSalesforceFlexipageFile(document.fileName) ||
                previewManager.isSalesforceAppFile(document.fileName) ||
                previewManager.isPermissionSetFile(document.fileName) ||
                previewManager.isSalesforceObjectFile(document.fileName)) {
                console.log('🔍 Refreshing LWC/Flow/FlexiPage/App/PermissionSet/Object preview');
                await previewManager.showPreview(document.uri, context.extensionUri);
            }
        }
    });
    // Add all disposables to context
    context.subscriptions.push(showPreviewCommand, revealStorageCommand, onDidChangeActiveTextEditor, onDidSaveTextDocument);
}
function deactivate() {
    console.log('Salesforce Metadata Visualizer extension is now deactivated');
    // Cleanup resources
    if (previewManager) {
        previewManager.dispose();
    }
}


/***/ })
/******/ 	]);
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId].call(module.exports, module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
var __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be in strict mode.
(() => {
"use strict";
var exports = __webpack_exports__;

/**
 * Salesforce Metadata Visualizer - Public API
 *
 * This module exports the core functionality of the Salesforce Metadata Visualizer
 * for use as a library in other VS Code extensions.
 */
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.deactivate = exports.activate = exports.PermissionSetPanel = exports.ERDPanel = exports.MetadataVisualizerPanel = exports.PermissionSetWriter = exports.PermissionSetParser = exports.FlexipageParser = exports.FlowParser = exports.ObjectParser = exports.FlexipagePreviewGenerator = exports.FlowDiagramGenerator = exports.DiagramGenerator = exports.PreviewManager = void 0;
// Export main classes
var PreviewManager_1 = __webpack_require__(1);
Object.defineProperty(exports, "PreviewManager", ({ enumerable: true, get: function () { return PreviewManager_1.PreviewManager; } }));
var DiagramGenerator_1 = __webpack_require__(72);
Object.defineProperty(exports, "DiagramGenerator", ({ enumerable: true, get: function () { return DiagramGenerator_1.DiagramGenerator; } }));
var FlowDiagramGenerator_1 = __webpack_require__(64);
Object.defineProperty(exports, "FlowDiagramGenerator", ({ enumerable: true, get: function () { return FlowDiagramGenerator_1.FlowDiagramGenerator; } }));
var FlexipagePreviewGenerator_1 = __webpack_require__(66);
Object.defineProperty(exports, "FlexipagePreviewGenerator", ({ enumerable: true, get: function () { return FlexipagePreviewGenerator_1.FlexipagePreviewGenerator; } }));
// Export parsers
var ObjectParser_1 = __webpack_require__(5);
Object.defineProperty(exports, "ObjectParser", ({ enumerable: true, get: function () { return ObjectParser_1.ObjectParser; } }));
var FlowParser_1 = __webpack_require__(19);
Object.defineProperty(exports, "FlowParser", ({ enumerable: true, get: function () { return FlowParser_1.FlowParser; } }));
var FlexipageParser_1 = __webpack_require__(65);
Object.defineProperty(exports, "FlexipageParser", ({ enumerable: true, get: function () { return FlexipageParser_1.FlexipageParser; } }));
var PermissionSetParser_1 = __webpack_require__(69);
Object.defineProperty(exports, "PermissionSetParser", ({ enumerable: true, get: function () { return PermissionSetParser_1.PermissionSetParser; } }));
// Export writers
var PermissionSetWriter_1 = __webpack_require__(74);
Object.defineProperty(exports, "PermissionSetWriter", ({ enumerable: true, get: function () { return PermissionSetWriter_1.PermissionSetWriter; } }));
// Export webview panels
var MetadataVisualizerPanel_1 = __webpack_require__(70);
Object.defineProperty(exports, "MetadataVisualizerPanel", ({ enumerable: true, get: function () { return MetadataVisualizerPanel_1.MetadataVisualizerPanel; } }));
var ERDPanel_1 = __webpack_require__(71);
Object.defineProperty(exports, "ERDPanel", ({ enumerable: true, get: function () { return ERDPanel_1.ERDPanel; } }));
var PermissionSetPanel_1 = __webpack_require__(73);
Object.defineProperty(exports, "PermissionSetPanel", ({ enumerable: true, get: function () { return PermissionSetPanel_1.PermissionSetPanel; } }));
// Re-export extension activation functions for standalone usage
var extension_1 = __webpack_require__(77);
Object.defineProperty(exports, "activate", ({ enumerable: true, get: function () { return extension_1.activate; } }));
Object.defineProperty(exports, "deactivate", ({ enumerable: true, get: function () { return extension_1.deactivate; } }));

})();

module.exports = __webpack_exports__;
/******/ })()
;
//# sourceMappingURL=index.js.map