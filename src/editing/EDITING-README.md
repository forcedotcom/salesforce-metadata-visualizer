# In-Visualizer Editing Framework

The extension includes an **extensible editing framework** that allows users to modify Salesforce metadata directly from the visualization, without manually editing XML files. This is particularly useful for low-code users who prefer visual interfaces over raw XML.

---

## Table of Contents

1. [Current Editing Capabilities](#current-editing-capabilities)
2. [Architecture Overview](#architecture-overview)
3. [Adding Editing Support for Other Metadata Types](#adding-editing-support-for-other-metadata-types)
4. [Best Practices](#best-practices)
5. [Example Use Cases](#example-use-cases)
6. [Testing Your Editor](#testing-your-editor)

---

## Current Editing Capabilities

### Object Field Editing (POC Implementation)

The current implementation supports comprehensive field editing for Salesforce Custom Objects:

- ✅ **Add New Fields**: Click "Add Field" button to create custom fields with a modal form
- ✅ **Edit Existing Fields**: Click the ✏️ (pencil) icon next to any field to modify its properties
- ✅ **Delete Fields**: Click the 🗑️ (trash) icon to remove fields with confirmation dialog
- ✅ **Supported Field Types**:
  - Text, LongTextArea, Number, Currency, Percent
  - Date, DateTime, Checkbox
  - Picklist (with value management)
  - Email, Phone, URL
  - Lookup and Master-Detail relationships
- ✅ **SFDX and Classic Formats**: Automatically detects and handles both project formats
- ✅ **XML File Management**: Creates separate `.field-meta.xml` files (SFDX) or inline fields (Classic)
- ✅ **Validation**: Built-in validation for field names, types, and required properties
- ✅ **Auto-sync**: Changes are immediately reflected in both XML files and visualization

### Demo

When viewing an object in the visualizer:
1. Click on an object to see its field details
2. Click "**Add Field**" to create a new field
3. Click **✏️** next to a field to edit it
4. Click **🗑️** next to a field to delete it (with confirmation)
5. Changes are automatically saved and the visualization refreshes

---

## Architecture Overview

The editing framework is designed with extensibility as a core principle. It consists of four main components:

### 1. Core Interfaces (`src/editing/core/`)

#### `IMetadataEditor.ts` - Generic Editor Interface

Defines the contract that all metadata editors must implement:

```typescript
interface IMetadataEditor<TModel, TMutation> {
  // Check if this editor handles the file
  supports(uri: vscode.Uri): boolean;
  
  // Return artifact type (e.g., 'object', 'flow', 'flexipage')
  getArtifactType(): string;
  
  // Parse metadata file into a structured model
  loadModel(uri: vscode.Uri): Promise<TModel>;
  
  // Apply a mutation (add/update/delete)
  applyMutation(uri: vscode.Uri, mutation: TMutation): Promise<EditResult>;
  
  // Validate a mutation before applying
  validate(mutation: TMutation): ValidationResult;
  
  // Get JSON schema for dynamic UI generation
  getFormSchema(context: FormSchemaContext): FormSchema;
  
  // Convert model back to XML
  serialize(model: TModel): string;
}
```

**Key Design Decisions**:
- **Generic Types**: `TModel` and `TMutation` allow type-safe implementations
- **Validation Separation**: Validate before applying to prevent invalid XML
- **Dynamic UI**: `getFormSchema()` enables auto-generated forms in the webview
- **Format Agnostic**: Implementations handle their own serialization logic

#### `mutations.ts` - Discriminated Union Types

Defines all possible mutations using TypeScript discriminated unions:

```typescript
interface FieldMutation extends MetadataMutation {
  type: 'field.add' | 'field.update' | 'field.delete';
  artifactType: 'object';
  objectName: string;
  field: SalesforceField;
  originalName?: string;  // For rename operations
}

// Union of all supported mutations
export type AnyMutation = ObjectMutation | FlowMutation | FlexiPageMutation;
```

**Benefits**:
- **Type Safety**: Compiler enforces correct mutation structure
- **Exhaustive Checking**: Switch statements must handle all cases
- **IntelliSense**: Auto-completion for mutation properties
- **Refactoring Safety**: Rename operations are type-checked

#### `validation.ts` - Validation Patterns and Utilities

Provides reusable validation logic:

```typescript
class ValidationPatterns {
  // Validate Salesforce API names (must end with __c)
  static validateApiName(name: string): ValidationResult;
  
  // Validate labels (non-empty strings)
  static validateLabel(label?: string): ValidationResult;
  
  // Validate field length (Text, LongTextArea)
  static validateLength(length: number, fieldType: string): ValidationResult;
  
  // Validate precision and scale (Number, Currency, Percent)
  static validatePrecisionScale(precision?: number, scale?: number): ValidationResult;
  
  // Validate relationships (Lookup, MasterDetail)
  static validateRelationship(referenceTo?: string, fieldType?: string): ValidationResult;
}

// Combine multiple validation results
function combineValidation(...results: ValidationResult[]): ValidationResult;
```

**Design Principles**:
- **Composable**: Combine multiple validators
- **Reusable**: Share validation logic across editors
- **Clear Errors**: Detailed error messages with field context
- **Severity Levels**: Distinguish between errors and warnings

#### `EditorRegistry.ts` - Central Registry

Manages all registered editors and routes mutations:

```typescript
class EditorRegistry {
  // Register a new editor
  register(editor: IMetadataEditor): void;
  
  // Get editor for a specific file
  getEditor(uri: vscode.Uri): IMetadataEditor | undefined;
  
  // Get editor by artifact type
  getEditorByType(artifactType: string): IMetadataEditor | undefined;
  
  // Check if any editor supports the file
  supports(uri: vscode.Uri): boolean;
  
  // Apply a mutation using the appropriate editor
  async applyMutation(uri: vscode.Uri, mutation: MetadataMutation): Promise<any>;
}
```

**Responsibilities**:
- **Editor Discovery**: Find the right editor for each file
- **Validation**: Validate mutations before applying
- **Error Handling**: Centralized error handling and reporting
- **Extensibility**: New editors register without modifying existing code

### 2. Object Editor Implementation (`src/editing/object/ObjectEditor.ts`)

Current implementation for Salesforce Custom Objects:

#### Key Features

**Format Detection**:
```typescript
// Automatically detects SFDX vs Classic format
const fieldsDir = path.join(objectDir, 'fields');
const isSFDXFormat = fs.existsSync(fieldsDir) && fs.statSync(fieldsDir).isDirectory();
```

**Field Operations**:
- **Add**: Creates `.field-meta.xml` file + updates `object-meta.xml` reference
- **Update**: Modifies field XML and object reference
- **Delete**: Removes field file and object reference

**XML Generation**:
```typescript
// Template-based generation for exact Salesforce format
private generateFieldXml(field: SalesforceField): string {
  const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8"?>\n';
  let xml = '<CustomField xmlns="http://soap.sforce.com/2006/04/metadata">\n';
  xml += `    <fullName>${field.fullName}</fullName>\n`;
  xml += `    <label>${field.label}</label>\n`;
  // ... type-specific fields
  xml += '</CustomField>\n';
  return xmlDeclaration + xml;
}
```

**Why Template-Based?**
- **Exact Format**: Guarantees Salesforce-compliant XML
- **Element Order**: Maintains correct metadata API ordering
- **Reliability**: Avoids XML builder edge cases
- **Performance**: Faster than parsing and rebuilding

**Validation**:
```typescript
validate(mutation: FieldMutation): ValidationResult {
  return combineValidation(
    ValidationPatterns.validateApiName(field.fullName),
    ValidationPatterns.validateLabel(field.label),
    ValidationPatterns.validateLength(field.length, field.type),
    ValidationPatterns.validatePrecisionScale(field.precision, field.scale, field.type),
    ValidationPatterns.validateRelationship(field.referenceTo, field.type)
  );
}
```

**Picklist Support**:
- Full picklist value management (add/edit/delete/set default)
- Handles `valueSet` XML structure correctly
- Supports both single and multiple defaults

### 3. Webview Integration (`src/preview/DiagramGenerator.ts`)

Handles the UI side of editing:

#### Features

**Modal Forms**:
```typescript
// Dynamic form generation based on field types
function openEditModal(objectName: string) {
  const modal = document.getElementById('field-modal');
  modal.style.display = 'block';
  // Populate form based on FormSchema
}
```

**Type-Specific Fields**:
```typescript
// Shows/hides fields based on selected type
function handleTypeChange() {
  const fieldType = document.getElementById('field-type').value;
  
  // Show length for Text fields
  document.getElementById('length-section').style.display = 
    (fieldType === 'Text' || fieldType === 'LongTextArea') ? 'block' : 'none';
  
  // Show precision for numeric fields
  document.getElementById('precision-section').style.display = 
    (fieldType === 'Number' || fieldType === 'Currency') ? 'block' : 'none';
}
```

**Picklist Manager**:
```typescript
function addPicklistValue(fullName = '', label = '', isDefault = false) {
  const container = document.getElementById('picklist-values');
  const valueDiv = document.createElement('div');
  valueDiv.className = 'picklist-value';
  valueDiv.innerHTML = `
    <input type="text" placeholder="API Name" value="${fullName}">
    <input type="text" placeholder="Label" value="${label}">
    <input type="checkbox" ${isDefault ? 'checked' : ''}>
    <button onclick="removePicklistValue(this)">Remove</button>
  `;
  container.appendChild(valueDiv);
}
```

**Edit Mode**:
```typescript
function handleEditField(fieldName, objectName) {
  isEditMode = true;
  originalFieldName = fieldName;
  
  // Find field data
  const field = objectDataMap[objectName].fields.find(f => f.fullName === fieldName);
  
  // Prefill form
  document.getElementById('field-fullName').value = field.fullName;
  document.getElementById('field-fullName').disabled = true; // Can't change API name
  document.getElementById('field-label').value = field.label;
  document.getElementById('field-type').value = field.type;
  
  // Show modal
  showEditModal();
}
```

**Delete Confirmation**:
```typescript
function handleDeleteField(fieldName, objectName) {
  // Send to extension for native VS Code confirmation dialog
  vscode.postMessage({
    type: 'field.confirmDelete',
    payload: { objectName, fieldName }
  });
}
```

### 4. Extension Communication (`src/preview/PreviewManager.ts`)

Coordinates between webview and extension:

#### Message Handling

```typescript
private async handleWebviewMessage(message: any, panel: MetadataVisualizerPanel) {
  switch (message.type) {
    case 'field.add':
    case 'field.update':
      await this.handleFieldMutation(message.type, message.payload, panel);
      break;
      
    case 'field.confirmDelete':
      await this.handleDeleteConfirmation(message.payload, panel);
      break;
  }
}
```

**File Operations**:
```typescript
private async handleFieldMutation(type: string, payload: any, panel: MetadataVisualizerPanel) {
  try {
    // Get current file
    const editor = vscode.window.activeTextEditor;
    const objectUri = editor.document.uri;
    
    // Create mutation
    const mutation: FieldMutation = {
      type: type as 'field.add' | 'field.update',
      artifactType: 'object',
      objectName: payload.objectName,
      field: payload.field,
      originalName: payload.originalName
    };
    
    // Apply through registry
    const result = await this.editorRegistry.applyMutation(objectUri, mutation);
    
    if (result.success) {
      // Refresh visualization
      await panel.showERD();
      vscode.window.showInformationMessage(result.message);
    } else {
      vscode.window.showErrorMessage(result.error);
    }
  } catch (error) {
    vscode.window.showErrorMessage(`Error: ${error.message}`);
  }
}
```

**Error Handling**:
- Catches validation errors and shows user-friendly messages
- Logs detailed errors to console for debugging
- Prevents invalid XML from being written

**UI Refresh**:
- Automatically refreshes visualization after successful edits
- Maintains user's scroll position and selected object
- Updates highlighting to reflect current state

---

## Adding Editing Support for Other Metadata Types

Follow these steps to add editing capabilities for Flows, FlexiPages, Custom Apps, or other metadata types:

### Step 1: Define Mutation Types

**File**: `src/editing/core/mutations.ts`

```typescript
// Example: Flow element mutations
export interface FlowElementMutation extends MetadataMutation {
  type: 'element.add' | 'element.update' | 'element.delete';
  artifactType: 'flow';
  flowName: string;
  element: FlowElement;
  originalName?: string;
}

// Example: FlexiPage component mutations
export interface FlexiPageComponentMutation extends MetadataMutation {
  type: 'component.add' | 'component.update' | 'component.delete';
  artifactType: 'flexipage';
  pageName: string;
  regionName: string;
  component: FlexiPageComponent;
}

// Add to union type
export type AnyMutation = ObjectMutation | FlowElementMutation | FlexiPageComponentMutation;
```

### Step 2: Create Editor Implementation

**File**: `src/editing/flow/FlowEditor.ts`

```typescript
import * as vscode from 'vscode';
import { IMetadataEditor, EditResult, FormSchema, FormSchemaContext } from '../core/IMetadataEditor';
import { FlowElementMutation } from '../core/mutations';
import { ValidationResult, validationError, validationSuccess } from '../core/validation';
import { FlowParser } from '../../parser/FlowParser';

export class FlowEditor implements IMetadataEditor<FlowMetadata, FlowElementMutation> {
  
  supports(uri: vscode.Uri): boolean {
    return uri.fsPath.endsWith('.flow-meta.xml');
  }

  getArtifactType(): string {
    return 'flow';
  }

  async loadModel(uri: vscode.Uri): Promise<FlowMetadata> {
    // Use existing FlowParser
    const parser = new FlowParser();
    const flow = await parser.parseFlowFile(uri.fsPath);
    if (!flow) {
      throw new Error(`Failed to parse flow file: ${uri.fsPath}`);
    }
    return flow;
  }

  validate(mutation: FlowElementMutation): ValidationResult {
    const element = mutation.element;
    
    // Validate element name
    if (!element.name || !/^[A-Za-z][A-Za-z0-9_]*$/.test(element.name)) {
      return validationError('name', 'Element name must start with a letter and contain only alphanumeric characters and underscores');
    }
    
    // Validate element type
    const validTypes = ['screens', 'decisions', 'recordCreates', 'recordUpdates', 'assignments'];
    if (!validTypes.includes(element.elementType)) {
      return validationError('elementType', `Element type must be one of: ${validTypes.join(', ')}`);
    }
    
    // Type-specific validation
    if (element.elementType === 'screens') {
      if (!element.fields || element.fields.length === 0) {
        return validationError('fields', 'Screen must have at least one field');
      }
    }
    
    if (element.elementType === 'decisions') {
      if (!element.rules || element.rules.length === 0) {
        return validationError('rules', 'Decision must have at least one rule');
      }
    }
    
    return validationSuccess();
  }

  async applyMutation(uri: vscode.Uri, mutation: FlowElementMutation): Promise<EditResult> {
    try {
      // Load current flow
      const flow = await this.loadModel(uri);
      
      // Apply mutation
      switch (mutation.type) {
        case 'element.add':
          this.addElement(flow, mutation.element);
          break;
        case 'element.update':
          this.updateElement(flow, mutation.element, mutation.originalName);
          break;
        case 'element.delete':
          this.deleteElement(flow, mutation.element.name);
          break;
      }
      
      // Serialize back to XML
      const newContent = this.serialize(flow);
      
      // Apply via WorkspaceEdit
      const edit = new vscode.WorkspaceEdit();
      const doc = await vscode.workspace.openTextDocument(uri);
      const fullRange = new vscode.Range(
        new vscode.Position(0, 0),
        new vscode.Position(doc.lineCount, 0)
      );
      edit.replace(uri, fullRange, newContent);
      
      const success = await vscode.workspace.applyEdit(edit);
      
      if (success) {
        await doc.save();
        return {
          success: true,
          message: `Element ${mutation.type.split('.')[1]}ed successfully`,
          updatedModel: await this.loadModel(uri)
        };
      } else {
        return {
          success: false,
          error: 'Failed to apply workspace edit'
        };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  private addElement(flow: FlowMetadata, element: FlowElement): void {
    // Add element to appropriate array
    switch (element.elementType) {
      case 'screens':
        if (!flow.screens) flow.screens = [];
        flow.screens.push(element);
        break;
      case 'decisions':
        if (!flow.decisions) flow.decisions = [];
        flow.decisions.push(element);
        break;
      // ... other types
    }
  }

  private updateElement(flow: FlowMetadata, element: FlowElement, originalName?: string): void {
    const name = originalName || element.name;
    
    // Find and replace element
    const elements = this.getElementArray(flow, element.elementType);
    const index = elements.findIndex(e => e.name === name);
    
    if (index === -1) {
      throw new Error(`Element ${name} not found`);
    }
    
    elements[index] = element;
  }

  private deleteElement(flow: FlowMetadata, elementName: string): void {
    // Remove from all element arrays
    ['screens', 'decisions', 'recordCreates', 'recordUpdates', 'assignments'].forEach(type => {
      const elements = flow[type];
      if (elements) {
        const index = elements.findIndex(e => e.name === elementName);
        if (index !== -1) {
          elements.splice(index, 1);
        }
      }
    });
    
    // Remove connectors pointing to this element
    this.removeConnectorsToElement(flow, elementName);
  }

  private removeConnectorsToElement(flow: FlowMetadata, elementName: string): void {
    // Implementation to clean up connectors
  }

  private getElementArray(flow: FlowMetadata, elementType: string): any[] {
    switch (elementType) {
      case 'screens': return flow.screens || [];
      case 'decisions': return flow.decisions || [];
      case 'recordCreates': return flow.recordCreates || [];
      // ... other types
      default: return [];
    }
  }

  getFormSchema(context: FormSchemaContext): FormSchema {
    // Different schemas for different element types
    if (context.metadata?.elementType === 'screens') {
      return this.getScreenFormSchema();
    } else if (context.metadata?.elementType === 'decisions') {
      return this.getDecisionFormSchema();
    }
    // ... other types
    
    return this.getDefaultFormSchema();
  }

  private getScreenFormSchema(): FormSchema {
    return {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          title: 'Screen Name',
          required: true
        },
        label: {
          type: 'string',
          title: 'Screen Label',
          required: true
        },
        fields: {
          type: 'array',
          title: 'Screen Fields',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', title: 'Field Name' },
              dataType: { type: 'string', title: 'Data Type' },
              required: { type: 'boolean', title: 'Required' }
            }
          }
        }
      },
      required: ['name', 'label']
    };
  }

  private getDecisionFormSchema(): FormSchema {
    return {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          title: 'Decision Name',
          required: true
        },
        label: {
          type: 'string',
          title: 'Decision Label',
          required: true
        },
        rules: {
          type: 'array',
          title: 'Decision Rules',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', title: 'Rule Name' },
              conditions: { type: 'array', title: 'Conditions' },
              connector: { type: 'string', title: 'Next Element' }
            }
          }
        }
      },
      required: ['name', 'label', 'rules']
    };
  }

  serialize(model: FlowMetadata): string {
    // Generate flow XML
    // Use template-based approach for reliability
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<Flow xmlns="http://soap.sforce.com/2006/04/metadata">\n';
    
    // Add metadata
    xml += `    <apiVersion>${model.apiVersion || '60.0'}</apiVersion>\n`;
    xml += `    <label>${model.label}</label>\n`;
    xml += `    <processType>${model.processType || 'Flow'}</processType>\n`;
    
    // Add elements
    if (model.screens) {
      model.screens.forEach(screen => {
        xml += this.serializeScreen(screen);
      });
    }
    
    if (model.decisions) {
      model.decisions.forEach(decision => {
        xml += this.serializeDecision(decision);
      });
    }
    
    // ... other element types
    
    // Add start element
    if (model.start) {
      xml += this.serializeStart(model.start);
    }
    
    xml += '</Flow>\n';
    return xml;
  }

  private serializeScreen(screen: FlowElement): string {
    let xml = '    <screens>\n';
    xml += `        <name>${screen.name}</name>\n`;
    xml += `        <label>${screen.label}</label>\n`;
    
    if (screen.fields) {
      screen.fields.forEach(field => {
        xml += '        <fields>\n';
        xml += `            <name>${field.name}</name>\n`;
        xml += `            <dataType>${field.dataType}</dataType>\n`;
        xml += `            <fieldType>${field.fieldType}</fieldType>\n`;
        if (field.required) {
          xml += `            <isRequired>true</isRequired>\n`;
        }
        xml += '        </fields>\n';
      });
    }
    
    xml += '    </screens>\n';
    return xml;
  }

  private serializeDecision(decision: FlowElement): string {
    // Similar implementation for decisions
    return '';
  }

  private serializeStart(start: any): string {
    // Serialize start element
    return '';
  }
}
```

### Step 3: Add Validation Rules

**File**: `src/editing/flow/FlowValidation.ts`

```typescript
import { ValidationResult, validationError, validationSuccess } from '../core/validation';

export class FlowValidationPatterns {
  /**
   * Validate flow element name
   * Must start with letter, alphanumeric + underscore, no spaces
   */
  static validateElementName(name: string): ValidationResult {
    if (!name || name.trim() === '') {
      return validationError('name', 'Element name is required');
    }
    
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) {
      return validationError(
        'name',
        'Element name must start with a letter and contain only letters, numbers, and underscores'
      );
    }
    
    return validationSuccess();
  }

  /**
   * Validate connector target exists
   */
  static validateConnectorTarget(target: string, existingElements: string[]): ValidationResult {
    if (!target) {
      return validationSuccess(); // Optional connector
    }
    
    if (!existingElements.includes(target)) {
      return validationError('connector', `Target element '${target}' does not exist in the flow`);
    }
    
    return validationSuccess();
  }

  /**
   * Validate decision criteria
   */
  static validateDecisionCriteria(criteria: any): ValidationResult {
    if (!criteria.leftValueReference) {
      return validationError('criteria', 'Left value reference is required');
    }
    
    if (!criteria.operator) {
      return validationError('criteria', 'Operator is required');
    }
    
    const validOperators = ['EqualTo', 'NotEqualTo', 'GreaterThan', 'LessThan', 'IsNull', 'IsChanged'];
    if (!validOperators.includes(criteria.operator)) {
      return validationError('operator', `Operator must be one of: ${validOperators.join(', ')}`);
    }
    
    return validationSuccess();
  }

  /**
   * Validate screen field
   */
  static validateScreenField(field: any): ValidationResult {
    if (!field.name) {
      return validationError('field.name', 'Field name is required');
    }
    
    if (!field.dataType) {
      return validationError('field.dataType', 'Field data type is required');
    }
    
    const validDataTypes = ['String', 'Number', 'Boolean', 'Date', 'DateTime', 'Currency', 'Picklist'];
    if (!validDataTypes.includes(field.dataType)) {
      return validationError('field.dataType', `Data type must be one of: ${validDataTypes.join(', ')}`);
    }
    
    return validationSuccess();
  }
}
```

### Step 4: Update UI

**File**: `src/preview/DiagramGenerator.ts`

Add interactive edit buttons to flow elements:

```typescript
// In generateFlowDiagram() method:
private generateFlowDiagram(flowData: any): string {
  let html = '<div class="flow-diagram">';
  
  // For each flow element
  flowData.elements.forEach(element => {
    html += `<div class="flow-element" data-element="${element.name}">`;
    html += `<div class="element-header">`;
    html += `<span>${element.label}</span>`;
    
    // Add edit/delete buttons
    html += `<div class="element-actions">`;
    html += `<button class="element-action-btn edit" onclick="editFlowElement('${element.name}', '${flowData.name}')" title="Edit">✏️</button>`;
    html += `<button class="element-action-btn delete" onclick="deleteFlowElement('${element.name}', '${flowData.name}')" title="Delete">🗑️</button>`;
    html += `</div>`;
    
    html += `</div>`;
    html += `</div>`;
  });
  
  // Add element creation button
  html += `<button class="add-element-btn" onclick="openAddElementModal('${flowData.name}')">+ Add Element</button>`;
  
  html += '</div>';
  return html;
}

// Add JavaScript functions in the webview
private getFlowEditingScript(): string {
  return `
    <script>
      const vscode = acquireVsCodeApi();
      
      function editFlowElement(elementName, flowName) {
        // Get element data from flowDataMap
        const flow = flowDataMap[flowName];
        const element = flow.elements.find(e => e.name === elementName);
        
        // Open modal with element data
        openEditElementModal(element, flowName);
      }
      
      function deleteFlowElement(elementName, flowName) {
        vscode.postMessage({
          type: 'element.confirmDelete',
          payload: { elementName, flowName }
        });
      }
      
      function openAddElementModal(flowName) {
        // Show modal for creating new element
        const modal = document.getElementById('element-modal');
        modal.style.display = 'block';
        document.getElementById('modal-title').textContent = 'Add Flow Element';
      }
      
      function openEditElementModal(element, flowName) {
        const modal = document.getElementById('element-modal');
        modal.style.display = 'block';
        document.getElementById('modal-title').textContent = 'Edit Element: ' + element.name;
        
        // Prefill form
        document.getElementById('element-name').value = element.name;
        document.getElementById('element-label').value = element.label;
        document.getElementById('element-type').value = element.elementType;
        
        // Disable name field for edits
        document.getElementById('element-name').disabled = true;
      }
    </script>
  `;
}
```

### Step 5: Register Editor

**File**: `src/extension.ts`

```typescript
import { FlowEditor } from './editing/flow/FlowEditor';
import { FlexiPageEditor } from './editing/flexipage/FlexiPageEditor';

export function activate(context: vscode.ExtensionContext) {
  // ... existing code
  
  // Register editors
  const objectEditor = new ObjectEditor();
  editorRegistry.register(objectEditor);
  
  // Register new editors
  const flowEditor = new FlowEditor();
  editorRegistry.register(flowEditor);
  
  const flexiPageEditor = new FlexiPageEditor();
  editorRegistry.register(flexiPageEditor);
  
  // ... rest of activation
}
```

### Step 6: Handle Messages

**File**: `src/preview/PreviewManager.ts`

```typescript
private async handleWebviewMessage(message: any, panel: MetadataVisualizerPanel) {
  switch (message.type) {
    // Existing object field handlers
    case 'field.add':
    case 'field.update':
      await this.handleFieldMutation(message.type, message.payload, panel);
      break;
      
    case 'field.confirmDelete':
      await this.handleDeleteConfirmation(message.payload, panel);
      break;
    
    // New flow element handlers
    case 'element.add':
    case 'element.update':
      await this.handleFlowMutation(message.type, message.payload, panel);
      break;
      
    case 'element.confirmDelete':
      await this.handleFlowDeleteConfirmation(message.payload, panel);
      break;
    
    // New flexipage component handlers
    case 'component.add':
    case 'component.update':
    case 'component.delete':
      await this.handleFlexiPageMutation(message.type, message.payload, panel);
      break;
  }
}

// Add handler method for flows
private async handleFlowMutation(type: string, payload: any, panel: MetadataVisualizerPanel) {
  try {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      throw new Error('No active editor');
    }
    
    const flowUri = editor.document.uri;
    
    const mutation: FlowElementMutation = {
      type: type as 'element.add' | 'element.update',
      artifactType: 'flow',
      flowName: payload.flowName,
      element: payload.element,
      originalName: payload.originalName
    };
    
    // Apply mutation through registry
    const result = await this.editorRegistry.applyMutation(flowUri, mutation);
    
    if (result.success) {
      // Refresh flow visualization
      await panel.showFlow();
      vscode.window.showInformationMessage(result.message || 'Flow updated successfully');
    } else {
      vscode.window.showErrorMessage(result.error || 'Failed to update flow');
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    vscode.window.showErrorMessage(`Error updating flow: ${errorMessage}`);
  }
}

// Add delete confirmation handler for flows
private async handleFlowDeleteConfirmation(payload: any, panel: MetadataVisualizerPanel) {
  try {
    const { elementName, flowName } = payload;
    
    // Show VS Code confirmation dialog
    const action = await vscode.window.showWarningMessage(
      `Are you sure you want to delete element "${elementName}" from flow "${flowName}"?`,
      { modal: true },
      'Delete'
    );
    
    if (action === 'Delete') {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        throw new Error('No active editor');
      }
      
      const flowUri = editor.document.uri;
      
      const mutation: FlowElementMutation = {
        type: 'element.delete',
        artifactType: 'flow',
        flowName,
        element: { name: elementName } as any // Minimal element for delete
      };
      
      const result = await this.editorRegistry.applyMutation(flowUri, mutation);
      
      if (result.success) {
        await panel.showFlow();
        vscode.window.showInformationMessage(`Element "${elementName}" deleted successfully`);
      } else {
        vscode.window.showErrorMessage(result.error || 'Failed to delete element');
      }
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    vscode.window.showErrorMessage(`Error deleting element: ${errorMessage}`);
  }
}
```

---

## Best Practices

Follow these guidelines when implementing editors for new metadata types:

### 1. **Validation First**
Always validate mutations before applying to prevent invalid XML:
```typescript
validate(mutation: TMutation): ValidationResult {
  // Validate all required fields
  // Validate data types and formats
  // Validate relationships and references
  // Return detailed error messages
}
```

### 2. **Template-Based XML**
Use string templates for XML generation to ensure exact format:
```typescript
// ✅ Good: Template-based
private generateXml(data: any): string {
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += `<CustomField>\n`;
  xml += `    <fullName>${data.name}</fullName>\n`;
  xml += `</CustomField>\n`;
  return xml;
}

// ❌ Avoid: Object-based builders (can produce unexpected format)
const obj = { CustomField: { fullName: data.name } };
return xmlBuilder.build(obj);
```

### 3. **Atomic Operations**
Use VS Code's `WorkspaceEdit` for undo/redo support:
```typescript
const edit = new vscode.WorkspaceEdit();
edit.replace(uri, range, newContent);
const success = await vscode.workspace.applyEdit(edit);
```

### 4. **Format Detection**
Auto-detect SFDX vs Classic format when applicable:
```typescript
const isSFDXFormat = fs.existsSync(path.join(dir, 'subfolder'));
if (isSFDXFormat) {
  // Handle SFDX format
} else {
  // Handle Classic format
}
```

### 5. **User Feedback**
Provide clear error messages and confirmation dialogs:
```typescript
// Success
vscode.window.showInformationMessage('Field added successfully');

// Error
vscode.window.showErrorMessage(`Validation failed: ${error.message}`);

// Confirmation
const action = await vscode.window.showWarningMessage(
  'Delete this field?',
  { modal: true },
  'Delete'
);
```

### 6. **File Sync**
Explicitly save files after creation/modification:
```typescript
// For new files
const doc = await vscode.workspace.openTextDocument(uri);
await doc.save();

// For all files
await vscode.workspace.saveAll(false);
```

### 7. **UI Consistency**
Follow the established pattern for edit/delete icons and modals:
- ✏️ for edit
- 🗑️ for delete
- Modal dialogs for forms
- Hover effects for interactive elements

### 8. **Type Safety**
Use TypeScript discriminated unions for mutations:
```typescript
type Mutation = 
  | { type: 'field.add'; field: Field }
  | { type: 'field.update'; field: Field; originalName: string }
  | { type: 'field.delete'; fieldName: string };

function handleMutation(mutation: Mutation) {
  switch (mutation.type) {
    case 'field.add':
      // TypeScript knows mutation.field exists
      break;
    case 'field.update':
      // TypeScript knows mutation.originalName exists
      break;
  }
}
```

### 9. **Extensibility**
Keep editor implementations independent and register them centrally:
```typescript
// Each editor is self-contained
class FlowEditor implements IMetadataEditor { ... }

// Register without modifying existing code
editorRegistry.register(new FlowEditor());
```

---

## Example Use Cases for Extension

The editing framework can be extended to support various Salesforce metadata types:

### Flows
- **Add/Edit/Delete Elements**: Screens, decisions, record operations, assignments
- **Configure Connections**: Define element flow with connectors
- **Manage Variables**: Add/edit flow variables and constants
- **Set Conditions**: Visual condition builder for decisions
- **Field Assignments**: Configure record create/update operations

### FlexiPages (Lightning Pages)
- **Add/Remove Components**: Drag-and-drop components to regions
- **Configure Properties**: Edit component properties in forms
- **Manage Regions**: Add/remove/resize regions
- **Visibility Rules**: Set component visibility conditions
- **Template Selection**: Choose page templates

### Custom Apps
- **Add/Remove Tabs**: Manage app navigation tabs
- **Configure Branding**: Set app logo, colors, and description
- **Set Default Tab**: Define landing tab
- **User Profiles**: Assign app to profiles
- **Utility Items**: Configure utility bar items

### Permission Sets
- **Object Permissions**: Grant/revoke CRUD permissions
- **Field Permissions**: Set read/edit access for fields
- **System Permissions**: Enable/disable system permissions
- **Apex Classes**: Grant access to Apex classes
- **Visualforce Pages**: Grant access to VF pages

### Approval Processes
- **Add/Edit Steps**: Define approval steps with criteria
- **Set Approvers**: Configure approvers (users, queues, related users)
- **Entry Criteria**: Define when records enter the process
- **Actions**: Configure approval/rejection actions
- **Email Templates**: Associate email notifications

### Validation Rules
- **Formula Editor**: Build validation formulas
- **Error Messages**: Customize error messages
- **Error Locations**: Set where errors display (field/top)
- **Active Status**: Enable/disable rules
- **Description**: Document rule purpose

### Custom Metadata Types
- **Add/Edit Records**: Manage custom metadata records
- **Field Values**: Set field values for records
- **Protected Status**: Configure deployment protection
- **Labels**: Set record labels

---

## Testing Your Editor

Thorough testing ensures reliability and prevents data loss.

### Unit Tests

Test core logic in isolation:

```typescript
import { FlowEditor } from './FlowEditor';
import { validationSuccess, validationError } from '../core/validation';

describe('FlowEditor', () => {
  let editor: FlowEditor;
  
  beforeEach(() => {
    editor = new FlowEditor();
  });
  
  describe('validate', () => {
    it('should accept valid flow element', () => {
      const mutation = {
        type: 'element.add',
        artifactType: 'flow',
        flowName: 'TestFlow',
        element: {
          name: 'TestScreen',
          elementType: 'screens',
          label: 'Test Screen',
          fields: [{ name: 'Field1', dataType: 'String' }]
        }
      };
      
      const result = editor.validate(mutation);
      expect(result.valid).toBe(true);
    });
    
    it('should reject invalid element name', () => {
      const mutation = {
        type: 'element.add',
        artifactType: 'flow',
        flowName: 'TestFlow',
        element: {
          name: '123InvalidName', // Can't start with number
          elementType: 'screens',
          label: 'Test Screen'
        }
      };
      
      const result = editor.validate(mutation);
      expect(result.valid).toBe(false);
      expect(result.errors[0].field).toBe('name');
    });
  });
  
  describe('serialize', () => {
    it('should generate valid flow XML', () => {
      const flow = {
        apiVersion: '60.0',
        label: 'Test Flow',
        screens: [{
          name: 'Screen1',
          label: 'First Screen',
          fields: [{ name: 'Name', dataType: 'String' }]
        }]
      };
      
      const xml = editor.serialize(flow);
      expect(xml).toContain('<?xml version="1.0"');
      expect(xml).toContain('<Flow xmlns=');
      expect(xml).toContain('<screens>');
      expect(xml).toContain('<name>Screen1</name>');
    });
  });
});
```

### Integration Tests

Test VS Code API integration:

```typescript
import * as vscode from 'vscode';
import * as path from 'path';
import { FlowEditor } from './FlowEditor';

describe('FlowEditor Integration', () => {
  let testFlowUri: vscode.Uri;
  
  beforeEach(async () => {
    // Create test flow file
    const workspaceRoot = vscode.workspace.workspaceFolders[0].uri.fsPath;
    testFlowUri = vscode.Uri.file(path.join(workspaceRoot, 'test-flow.flow-meta.xml'));
    
    // Write initial content
    await vscode.workspace.fs.writeFile(testFlowUri, Buffer.from(`
      <?xml version="1.0" encoding="UTF-8"?>
      <Flow xmlns="http://soap.sforce.com/2006/04/metadata">
        <apiVersion>60.0</apiVersion>
        <label>Test Flow</label>
      </Flow>
    `));
  });
  
  afterEach(async () => {
    // Clean up test file
    await vscode.workspace.fs.delete(testFlowUri);
  });
  
  it('should add element to flow', async () => {
    const editor = new FlowEditor();
    
    const mutation = {
      type: 'element.add',
      artifactType: 'flow',
      flowName: 'TestFlow',
      element: {
        name: 'NewScreen',
        elementType: 'screens',
        label: 'New Screen',
        fields: []
      }
    };
    
    const result = await editor.applyMutation(testFlowUri, mutation);
    
    expect(result.success).toBe(true);
    
    // Verify file was updated
    const content = await vscode.workspace.fs.readFile(testFlowUri);
    const xml = Buffer.from(content).toString('utf-8');
    expect(xml).toContain('<screens>');
    expect(xml).toContain('<name>NewScreen</name>');
  });
});
```

### Manual Testing Checklist

Perform these tests manually before release:

#### Format Compatibility
- [ ] Test with SFDX format projects
- [ ] Test with Classic format projects (if applicable)
- [ ] Verify XML is well-formed after edits
- [ ] Check element ordering matches Salesforce standards

#### CRUD Operations
- [ ] **Create**: Add new elements successfully
- [ ] **Read**: Load and display existing metadata
- [ ] **Update**: Edit existing elements
- [ ] **Delete**: Remove elements with confirmation

#### Validation
- [ ] Required fields show error messages
- [ ] Invalid formats are rejected
- [ ] Type-specific validation works
- [ ] Error messages are clear and helpful

#### UI/UX
- [ ] Modal forms display correctly
- [ ] Type-specific fields show/hide properly
- [ ] Edit mode pre-fills form correctly
- [ ] Delete confirmation works
- [ ] Success/error messages appear

#### File Operations
- [ ] Files are created correctly
- [ ] Files are saved automatically
- [ ] Multiple files are handled (SFDX format)
- [ ] No duplicate XML declarations

#### VS Code Integration
- [ ] Undo/redo works (`Cmd+Z` / `Cmd+Shift+Z`)
- [ ] Dirty indicator shows unsaved changes
- [ ] File watchers trigger refreshes
- [ ] No console errors

#### Edge Cases
- [ ] Empty metadata files
- [ ] Missing optional fields
- [ ] Special characters in names
- [ ] Very long field values
- [ ] Concurrent edits (multiple windows)

#### Performance
- [ ] Large metadata files (>1000 lines)
- [ ] Many elements (>100)
- [ ] Quick successive edits
- [ ] No UI freezing

---

## Conclusion

The editing framework provides a solid foundation for building visual editors for any Salesforce metadata type. By following the established patterns and best practices, you can create intuitive, reliable editing experiences that help users be more productive without needing to understand XML syntax.

**Key Takeaways**:
- **Extensible**: Add new metadata types without modifying core code
- **Type-Safe**: TypeScript ensures correctness at compile time
- **Validated**: Prevent invalid metadata from being written
- **User-Friendly**: Visual forms instead of raw XML
- **Reliable**: Template-based XML generation ensures correct format
- **Integrated**: Full VS Code undo/redo and file watching support

For questions or contributions, please see the main [README.md](../../README.md).

---

**Happy Coding! 🚀**

