import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { XMLParser, XMLBuilder } from 'fast-xml-parser';
import { IMetadataEditor, EditResult, FormSchema, FormSchemaContext } from '../core/IMetadataEditor';
import { FieldMutation, isFieldMutation } from '../core/mutations';
import { ValidationResult, ValidationPatterns, combineValidation, validationError, validationSuccess } from '../core/validation';
import { SalesforceObject, SalesforceField, ObjectParser } from '../../parser/ObjectParser';

/**
 * Editor for Salesforce Object metadata files
 */
export class ObjectEditor implements IMetadataEditor<SalesforceObject, FieldMutation> {
  private parser: XMLParser;
  private builder: XMLBuilder;
  private objectParser: ObjectParser;

  constructor() {
    // XML parser for reading only
    this.parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      parseTagValue: false,
      trimValues: true,
      preserveOrder: false,
      ignoreDeclaration: false,
      processEntities: true
    });

    // XMLBuilder not used - we generate XML via templates for reliability
    this.builder = new XMLBuilder({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      format: true,
      indentBy: '    ',
      suppressEmptyNode: false,
      preserveOrder: false,
      processEntities: true
    });

    this.objectParser = new ObjectParser();
  }

  supports(uri: vscode.Uri): boolean {
    return uri.fsPath.endsWith('.object-meta.xml');
  }

  getArtifactType(): string {
    return 'object';
  }

  async loadModel(uri: vscode.Uri): Promise<SalesforceObject> {
    const obj = this.objectParser.parseObjectFile(uri.fsPath);
    if (!obj) {
      throw new Error(`Failed to parse object file: ${uri.fsPath}`);
    }
    return obj;
  }

  validate(mutation: FieldMutation): ValidationResult {
    if (!isFieldMutation(mutation)) {
      return validationError('type', 'Invalid mutation type');
    }

    const field = mutation.field;
    
    // Validate API name
    const apiNameValidation = ValidationPatterns.validateApiName(field.fullName);
    if (!apiNameValidation.valid) {
      return apiNameValidation;
    }

    // Validate label
    const labelValidation = ValidationPatterns.validateLabel(field.label);
    if (!labelValidation.valid) {
      return labelValidation;
    }

    // Validate type-specific constraints
    const lengthValidation = ValidationPatterns.validateLength(field.length, field.type);
    const precisionValidation = ValidationPatterns.validatePrecisionScale(field.precision, field.scale, field.type);
    const relationshipValidation = ValidationPatterns.validateRelationship(field.referenceTo, field.type);

    return combineValidation(
      apiNameValidation,
      labelValidation,
      lengthValidation,
      precisionValidation,
      relationshipValidation
    );
  }

  async applyMutation(uri: vscode.Uri, mutation: FieldMutation): Promise<EditResult> {
    try {
      // Validate first
      const validation = this.validate(mutation);
      if (!validation.valid) {
        return {
          success: false,
          error: validation.errors.map(e => `${e.field}: ${e.message}`).join('; ')
        };
      }

      // Detect format: SFDX (separate field files) vs Classic (inline fields)
      const objectDir = path.dirname(uri.fsPath);
      const fieldsDir = path.join(objectDir, 'fields');
      const isSFDXFormat = fs.existsSync(fieldsDir) && fs.statSync(fieldsDir).isDirectory();

      console.log(`Object format: ${isSFDXFormat ? 'SFDX' : 'Classic'}`);
      console.log(`Fields directory: ${fieldsDir}, exists: ${fs.existsSync(fieldsDir)}`);

      if (isSFDXFormat) {
        // SFDX format: Create separate field file
        return await this.applySFDXMutation(uri, mutation, fieldsDir);
      } else {
        // Classic format: Inline fields in object XML
        return await this.applyClassicMutation(uri, mutation);
      }
    } catch (error) {
      console.error('Error in applyMutation:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Apply mutation for SFDX format (separate field files)
   */
  private async applySFDXMutation(
    objectUri: vscode.Uri,
    mutation: FieldMutation,
    fieldsDir: string
  ): Promise<EditResult> {
    const edit = new vscode.WorkspaceEdit();

    try {
      switch (mutation.type) {
        case 'field.add':
          // Step 1: Create the field XML file
          const fieldFileName = `${mutation.field.fullName}.field-meta.xml`;
          const fieldFilePath = path.join(fieldsDir, fieldFileName);
          const fieldXml = this.generateFieldXml(mutation.field);

          // Create the file
          const fieldUri = vscode.Uri.file(fieldFilePath);
          edit.createFile(fieldUri, { overwrite: false, ignoreIfExists: false });
          
          // Write content to the new file
          edit.insert(fieldUri, new vscode.Position(0, 0), fieldXml);

          console.log(`Creating field file: ${fieldFilePath}`);

          // Step 2: Add field reference to object-meta.xml
          try {
            await this.addFieldReferenceToObjectXml(objectUri, mutation.field, edit);
            console.log('✅ Field reference added successfully');
          } catch (error) {
            console.error('❌ Error adding field reference to object XML:', error);
            throw error; // Re-throw to be caught by outer catch
          }
          break;

        case 'field.update':
          // Update existing field file
          const updateFieldPath = path.join(fieldsDir, `${mutation.field.fullName}.field-meta.xml`);
          if (!fs.existsSync(updateFieldPath)) {
            return {
              success: false,
              error: `Field file not found: ${updateFieldPath}`
            };
          }

          const updateFieldXml = this.generateFieldXml(mutation.field);
          const updateUri = vscode.Uri.file(updateFieldPath);
          
          // Read the current content to get line count
          const updateContent = fs.readFileSync(updateFieldPath, 'utf-8');
          const updateLineCount = updateContent.split('\n').length;
          
          const updateRange = new vscode.Range(
            new vscode.Position(0, 0),
            new vscode.Position(updateLineCount, 0)
          );
          edit.replace(updateUri, updateRange, updateFieldXml);

          // Also update the reference in object-meta.xml
          await this.updateFieldReferenceInObjectXml(objectUri, mutation.field, edit);
          break;

        case 'field.delete':
          // Delete field file
          const deleteFieldPath = path.join(fieldsDir, `${mutation.field.fullName}.field-meta.xml`);
          if (fs.existsSync(deleteFieldPath)) {
            const deleteUri = vscode.Uri.file(deleteFieldPath);
            edit.deleteFile(deleteUri);
          }

          // Remove field reference from object-meta.xml
          await this.removeFieldReferenceFromObjectXml(objectUri, mutation.field.fullName, edit);
          break;
      }

      // Apply the edit
      console.log('Applying workspace edit...');
      const success = await vscode.workspace.applyEdit(edit);

      if (success) {
        console.log('Workspace edit applied successfully');
        
        // For newly created files, explicitly open and save them
        // WorkspaceEdit.createFile doesn't mark files as needing save
        if (mutation.type === 'field.add') {
          const fieldFileName = `${mutation.field.fullName}.field-meta.xml`;
          const fieldFilePath = path.join(fieldsDir, fieldFileName);
          const fieldUri = vscode.Uri.file(fieldFilePath);
          
          console.log(`📝 Explicitly opening & saving new field file: ${fieldFileName}`);
          try {
            // Open the document to bring it into VS Code's tracking
            const doc = await vscode.workspace.openTextDocument(fieldUri);
            console.log(`   ✓ Opened document, isDirty: ${doc.isDirty}`);
            
            // Save it explicitly
            const saved = await doc.save();
            console.log(`   ✓ Saved: ${saved ? 'SUCCESS' : 'FAILED'}`);
          } catch (saveError) {
            console.error(`   ❌ Error opening/saving field file:`, saveError);
            // Continue - saveAll below might still work
          }
        }
        
        // Save all documents (catches the object file and any other changes)
        console.log('💾 Saving all documents...');
        await vscode.workspace.saveAll(false); // false = don't prompt for untitled files
        console.log('   ✓ saveAll() completed');
        
        // Small delay to ensure file system catches up
        await new Promise(resolve => setTimeout(resolve, 100));

        return {
          success: true,
          message: `Field ${mutation.type === 'field.add' ? 'added' : mutation.type === 'field.update' ? 'updated' : 'deleted'} successfully`,
          updatedModel: await this.loadModel(objectUri)
        };
      } else {
        console.error('Failed to apply workspace edit');
        return {
          success: false,
          error: 'Failed to apply workspace edit'
        };
      }
    } catch (error) {
      console.error('Error in applySFDXMutation:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Add field reference to object-meta.xml using template-based generation
   */
  private async addFieldReferenceToObjectXml(
    objectUri: vscode.Uri,
    field: SalesforceField,
    edit: vscode.WorkspaceEdit
  ): Promise<void> {
    console.log('🔧 Adding field reference to object XML using template approach...');
    console.log('   Object URI:', objectUri.fsPath);
    console.log('   Field name:', field.fullName);
    
    try {
      // Read current object XML
      console.log('   Reading object XML file...');
      let content = fs.readFileSync(objectUri.fsPath, 'utf-8');
      console.log('   Object XML file read successfully, length:', content.length);
      
      // Fix: Remove duplicate XML declarations if present
      const lines = content.split('\n');
      if (lines.filter(line => line.trim().startsWith('<?xml')).length > 1) {
        console.log('   ⚠️ Found duplicate XML declarations, cleaning...');
        const firstXmlLine = lines.findIndex(line => line.trim().startsWith('<?xml'));
        const cleanedLines = lines.filter((line, idx) => 
          idx === firstXmlLine || !line.trim().startsWith('<?xml')
        );
        content = cleanedLines.join('\n');
        console.log('   ✓ Cleaned duplicate XML declarations');
      }
      
      // Generate the field XML block (matching exact Salesforce format)
      const fieldXml = this.generateFieldXmlTemplate(field);
      console.log('   Generated field XML template');
      
      // Find insertion point - after the LAST </fields> tag to keep fields grouped
      const lastFieldsClose = content.lastIndexOf('</fields>');
      
      let newContent: string;
      if (lastFieldsClose !== -1) {
        // Insert after the last </fields> tag (to keep all fields together)
        console.log('   Inserting after last </fields> tag (keeping fields grouped)');
        const insertPoint = lastFieldsClose + '</fields>'.length;
        newContent = 
          content.substring(0, insertPoint) +
          '\n' + fieldXml.trimEnd() + // Add newline before, remove trailing newline from fieldXml
          content.substring(insertPoint);
      } else {
        // No fields exist yet, insert after </enableStreamingApi>
        console.log('   No existing fields, inserting after enableStreamingApi');
        const enableStreamingApiIndex = content.indexOf('</enableStreamingApi>');
        if (enableStreamingApiIndex === -1) {
          throw new Error('Could not find insertion point in object XML');
        }
        const insertPoint = content.indexOf('\n', enableStreamingApiIndex) + 1;
        newContent = 
          content.substring(0, insertPoint) +
          fieldXml +
          content.substring(insertPoint);
      }
      
      console.log('   New content generated, length:', newContent.length);

      // Replace the object file content
      console.log('   Opening object document...');
      const doc = await vscode.workspace.openTextDocument(objectUri);
      console.log('   Document opened, line count:', doc.lineCount);
      
      const fullRange = new vscode.Range(
        new vscode.Position(0, 0),
        new vscode.Position(doc.lineCount, 0)
      );
      
      console.log('   Adding replace edit to WorkspaceEdit...');
      edit.replace(objectUri, fullRange, newContent);
      console.log('   ✅ Replace edit added to WorkspaceEdit');
      
    } catch (error) {
      console.error('   ❌ ERROR in addFieldReferenceToObjectXml:', error);
      if (error instanceof Error) {
        console.error('   Error message:', error.message);
        console.error('   Error stack:', error.stack);
      }
      throw error;
    }
  }

  /**
   * Generate field XML block using template (exact Salesforce format)
   * Element order matches Salesforce metadata API specification
   */
  private generateFieldXmlTemplate(field: SalesforceField): string {
    let xml = '    <fields>\n';
    
    // 1. fullName (required, always first)
    xml += `        <fullName>${this.escapeXml(field.fullName)}</fullName>\n`;
    
    // 2. description (optional, comes before externalId)
    if (field.description) {
      xml += `        <description>${this.escapeXml(field.description)}</description>\n`;
    }
    
    // 3. external (optional)
    xml += `        <externalId>${field.externalId ? 'true' : 'false'}</externalId>\n`;
    
    // 4. label (optional)
    if (field.label) {
      xml += `        <label>${this.escapeXml(field.label)}</label>\n`;
    }
    
    // 5. Type-specific fields (length, precision/scale, etc.)
    if (field.length && (field.type === 'Text' || field.type === 'LongTextArea')) {
      xml += `        <length>${field.length}</length>\n`;
    }
    
    if (field.precision && (field.type === 'Number' || field.type === 'Currency' || field.type === 'Percent')) {
      xml += `        <precision>${field.precision}</precision>\n`;
      if (field.scale !== undefined) {
        xml += `        <scale>${field.scale}</scale>\n`;
      }
    }
    
    // 6. Relationship fields (only for Lookup/MasterDetail)
    if (field.referenceTo && (field.type === 'Lookup' || field.type === 'MasterDetail')) {
      xml += `        <referenceTo>${this.escapeXml(field.referenceTo)}</referenceTo>\n`;
      
      if (field.relationshipLabel) {
        xml += `        <relationshipLabel>${this.escapeXml(field.relationshipLabel)}</relationshipLabel>\n`;
      }
      
      if (field.relationshipName) {
        xml += `        <relationshipName>${this.escapeXml(field.relationshipName)}</relationshipName>\n`;
      }
      
      xml += `        <relationshipOrder>0</relationshipOrder>\n`;
      
      // MasterDetail specific fields
      if (field.type === 'MasterDetail') {
        xml += `        <reparentableMasterDetail>false</reparentableMasterDetail>\n`;
        xml += `        <deleteConstraint>SetNull</deleteConstraint>\n`;
      }
    }
    
    // 7. required
    xml += `        <required>${field.required ? 'true' : 'false'}</required>\n`;
    
    // 7.5. Picklist values (for Picklist/MultiselectPicklist types)
    if ((field.type === 'Picklist' || field.type === 'MultiselectPicklist') && field.picklistValues && field.picklistValues.length > 0) {
      xml += `        <valueSet>\n`;
      xml += `            <restricted>true</restricted>\n`;
      xml += `            <valueSetDefinition>\n`;
      xml += `                <sorted>false</sorted>\n`;
      
      // Add each picklist value
      field.picklistValues.forEach(value => {
        xml += `                <value>\n`;
        xml += `                    <fullName>${this.escapeXml(value.fullName)}</fullName>\n`;
        xml += `                    <default>${value.default ? 'true' : 'false'}</default>\n`;
        if (value.label) {
          xml += `                    <label>${this.escapeXml(value.label)}</label>\n`;
        }
        xml += `                </value>\n`;
      });
      
      xml += `            </valueSetDefinition>\n`;
      xml += `        </valueSet>\n`;
    }
    
    // 8. Track fields (always in this order)
    xml += `        <trackFeedHistory>false</trackFeedHistory>\n`;
    xml += `        <trackHistory>false</trackHistory>\n`;
    xml += `        <trackTrending>false</trackTrending>\n`;
    
    // 9. type (required, near the end)
    xml += `        <type>${this.escapeXml(field.type)}</type>\n`;
    
    // 10. unique (optional, at the very end)
    if (field.unique) {
      xml += `        <unique>true</unique>\n`;
    }
    
    xml += '    </fields>\n';
    
    return xml;
  }

  /**
   * Update field reference in object-meta.xml using template approach
   */
  private async updateFieldReferenceInObjectXml(
    objectUri: vscode.Uri,
    field: SalesforceField,
    edit: vscode.WorkspaceEdit
  ): Promise<void> {
    console.log('🔧 Updating field reference in object XML...');
    
    try {
      // Read current content
      const content = fs.readFileSync(objectUri.fsPath, 'utf-8');
      
      // Find the field block to replace using regex
      const fieldPattern = new RegExp(
        `(    <fields>\\s*<fullName>${field.fullName}</fullName>[\\s\\S]*?    </fields>)`,
        'g'
      );
      
      const match = content.match(fieldPattern);
      if (!match || match.length === 0) {
        throw new Error(`Field ${field.fullName} not found in object XML`);
      }
      
      // Generate new field XML
      const newFieldXml = this.generateFieldXmlTemplate(field);
      
      // Replace the old field block with new one
      const newContent = content.replace(fieldPattern, newFieldXml);
      
      // Apply the update
      const doc = await vscode.workspace.openTextDocument(objectUri);
      const fullRange = new vscode.Range(
        new vscode.Position(0, 0),
        new vscode.Position(doc.lineCount, 0)
      );
      edit.replace(objectUri, fullRange, newContent);
      
      console.log('   ✅ Field reference updated in object XML');
    } catch (error) {
      console.error('   ❌ ERROR in updateFieldReferenceInObjectXml:', error);
      throw error;
    }
  }

  /**
   * Remove field reference from object-meta.xml using template approach
   */
  private async removeFieldReferenceFromObjectXml(
    objectUri: vscode.Uri,
    fieldName: string,
    edit: vscode.WorkspaceEdit
  ): Promise<void> {
    console.log('🔧 Removing field reference from object XML...');
    
    try {
      // Read current content
      const content = fs.readFileSync(objectUri.fsPath, 'utf-8');
      
      // Find and remove the field block
      const fieldPattern = new RegExp(
        `    <fields>\\s*<fullName>${fieldName}</fullName>[\\s\\S]*?    </fields>\\s*\\n`,
        'g'
      );
      
      const newContent = content.replace(fieldPattern, '');
      
      // Apply the update
      const doc = await vscode.workspace.openTextDocument(objectUri);
      const fullRange = new vscode.Range(
        new vscode.Position(0, 0),
        new vscode.Position(doc.lineCount, 0)
      );
      edit.replace(objectUri, fullRange, newContent);
      
      console.log('   ✅ Field reference removed from object XML');
    } catch (error) {
      console.error('   ❌ ERROR in removeFieldReferenceFromObjectXml:', error);
      throw error;
    }
  }

  /**
   * Apply mutation for classic format (inline fields)
   */
  private async applyClassicMutation(
    uri: vscode.Uri,
    mutation: FieldMutation
  ): Promise<EditResult> {
    // Read the current file
    const content = fs.readFileSync(uri.fsPath, 'utf-8');
    
    // Create backup
    await this.createBackup(uri);

    // Parse as ordered array
    const parsed = this.parser.parse(content);

    // Apply the mutation
    let updated: any;
    switch (mutation.type) {
      case 'field.add':
        updated = this.addField(parsed, mutation.field);
        break;
      case 'field.update':
        updated = this.updateField(parsed, mutation.field, mutation.originalName);
        break;
      case 'field.delete':
        updated = this.deleteField(parsed, mutation.field.fullName);
        break;
      default:
        return {
          success: false,
          error: 'Unknown mutation type'
        };
    }

    // Serialize back to XML
    const newContent = this.serialize(updated);

    // Apply via WorkspaceEdit for undo/redo support
    const edit = new vscode.WorkspaceEdit();
    const fullRange = new vscode.Range(
      new vscode.Position(0, 0),
      new vscode.Position(content.split('\n').length, 0)
    );
    edit.replace(uri, fullRange, newContent);

    const success = await vscode.workspace.applyEdit(edit);

    if (success) {
      // Save the document
      const doc = await vscode.workspace.openTextDocument(uri);
      await doc.save();

      return {
        success: true,
        message: `Field ${mutation.type === 'field.add' ? 'added' : mutation.type === 'field.update' ? 'updated' : 'deleted'} successfully`,
        updatedModel: await this.loadModel(uri)
      };
    } else {
      return {
        success: false,
        error: 'Failed to apply workspace edit'
      };
    }
  }

  /**
   * Add a new field to the object
   */
  private addField(parsed: any, field: SalesforceField): any {
    // Find CustomObject element
    const customObjectIndex = parsed.findIndex((item: any) => item.CustomObject !== undefined);
    if (customObjectIndex === -1) {
      throw new Error('CustomObject element not found');
    }

    const customObject = parsed[customObjectIndex].CustomObject;
    
    // Build field element
    const fieldElement = this.buildFieldElement(field);

    // Add to fields array
    if (!Array.isArray(customObject)) {
      throw new Error('Invalid CustomObject structure');
    }

    // Find where to insert the field (after other fields or at appropriate position)
    let insertIndex = -1;
    for (let i = 0; i < customObject.length; i++) {
      if (customObject[i].fields !== undefined) {
        insertIndex = i + 1; // Insert after last field
      }
    }

    if (insertIndex === -1) {
      // No fields yet, insert after label or at beginning
      insertIndex = customObject.findIndex((item: any) => item.label !== undefined);
      if (insertIndex !== -1) {
        insertIndex++;
      } else {
        insertIndex = 0;
      }
    }

    customObject.splice(insertIndex, 0, { fields: [fieldElement] });

    return parsed;
  }

  /**
   * Update an existing field
   */
  private updateField(parsed: any, field: SalesforceField, originalName?: string): any {
    const customObjectIndex = parsed.findIndex((item: any) => item.CustomObject !== undefined);
    if (customObjectIndex === -1) {
      throw new Error('CustomObject element not found');
    }

    const customObject = parsed[customObjectIndex].CustomObject;
    const fieldName = originalName || field.fullName;

    // Find the field to update
    let fieldFound = false;
    for (let i = 0; i < customObject.length; i++) {
      if (customObject[i].fields !== undefined) {
        const fields = customObject[i].fields;
        if (!Array.isArray(fields)) {
          continue;
        }

        for (let j = 0; j < fields.length; j++) {
          const fieldObj = fields[j];
          // Find fullName element
          const fullNameIndex = fieldObj.findIndex((item: any) => item.fullName !== undefined);
          if (fullNameIndex !== -1 && fieldObj[fullNameIndex].fullName[0]['#text'] === fieldName) {
            // Replace the entire field
            customObject[i].fields[j] = this.buildFieldElement(field);
            fieldFound = true;
            break;
          }
        }
      }
    }

    if (!fieldFound) {
      throw new Error(`Field ${fieldName} not found`);
    }

    return parsed;
  }

  /**
   * Delete a field
   */
  private deleteField(parsed: any, fieldName: string): any {
    const customObjectIndex = parsed.findIndex((item: any) => item.CustomObject !== undefined);
    if (customObjectIndex === -1) {
      throw new Error('CustomObject element not found');
    }

    const customObject = parsed[customObjectIndex].CustomObject;

    // Find and remove the field
    for (let i = 0; i < customObject.length; i++) {
      if (customObject[i].fields !== undefined) {
        const fields = customObject[i].fields;
        if (!Array.isArray(fields)) {
          continue;
        }

        for (let j = 0; j < fields.length; j++) {
          const fieldObj = fields[j];
          const fullNameIndex = fieldObj.findIndex((item: any) => item.fullName !== undefined);
          if (fullNameIndex !== -1 && fieldObj[fullNameIndex].fullName[0]['#text'] === fieldName) {
            // Remove this field
            customObject[i].fields.splice(j, 1);
            // If no more fields in this fields element, remove it
            if (customObject[i].fields.length === 0) {
              customObject.splice(i, 1);
            }
            return parsed;
          }
        }
      }
    }

    throw new Error(`Field ${fieldName} not found`);
  }

  /**
   * Build a field element in the correct format for XML serialization
   */
  private buildFieldElement(field: SalesforceField): any[] {
    const elements: any[] = [];

    // Add fullName first
    elements.push({ fullName: [{ '#text': field.fullName }] });

    // Add description if present
    if (field.description) {
      elements.push({ description: [{ '#text': field.description }] });
    }

    // Add externalId if true
    if (field.externalId) {
      elements.push({ externalId: [{ '#text': 'true' }] });
    }

    // Add label
    if (field.label) {
      elements.push({ label: [{ '#text': field.label }] });
    }

    // Add length for text fields
    if (field.length && (field.type === 'Text' || field.type === 'LongTextArea')) {
      elements.push({ length: [{ '#text': String(field.length) }] });
    }

    // Add precision and scale for numeric fields
    if (field.precision && (field.type === 'Number' || field.type === 'Currency' || field.type === 'Percent')) {
      elements.push({ precision: [{ '#text': String(field.precision) }] });
      if (field.scale !== undefined) {
        elements.push({ scale: [{ '#text': String(field.scale) }] });
      }
    }

    // Add referenceTo for relationship fields
    if (field.referenceTo && (field.type === 'Lookup' || field.type === 'MasterDetail')) {
      elements.push({ referenceTo: [{ '#text': field.referenceTo }] });
    }

    // Add relationshipLabel
    if (field.relationshipLabel) {
      elements.push({ relationshipLabel: [{ '#text': field.relationshipLabel }] });
    }

    // Add relationshipName
    if (field.relationshipName) {
      elements.push({ relationshipName: [{ '#text': field.relationshipName }] });
    }

    // Add required
    if (field.required) {
      elements.push({ required: [{ '#text': 'true' }] });
    }

    // Add type
    elements.push({ type: [{ '#text': field.type }] });

    // Add unique if true
    if (field.unique) {
      elements.push({ unique: [{ '#text': 'true' }] });
    }

    return elements;
  }

  getFormSchema(context: FormSchemaContext): FormSchema {
    const isUpdate = context.operation === 'update';
    
    return {
      type: 'object',
      properties: {
        fullName: {
          type: 'string',
          title: 'API Name',
          description: 'Must end with __c (e.g., MyField__c)',
          required: true,
          pattern: '^[A-Za-z][A-Za-z0-9_]*__c$'
        },
        label: {
          type: 'string',
          title: 'Label',
          description: 'Display name for the field',
          required: true
        },
        type: {
          type: 'string',
          title: 'Field Type',
          enum: [
            'Text',
            'LongTextArea',
            'Number',
            'Currency',
            'Percent',
            'Date',
            'DateTime',
            'Checkbox',
            'Picklist',
            'Email',
            'Phone',
            'Url',
            'Lookup',
            'MasterDetail'
          ],
          required: true
        },
        required: {
          type: 'boolean',
          title: 'Required',
          default: false
        },
        description: {
          type: 'string',
          title: 'Description',
          description: 'Help text for this field'
        },
        length: {
          type: 'number',
          title: 'Length',
          description: 'For Text and LongTextArea fields',
          dependsOn: 'type',
          showWhen: ['Text', 'LongTextArea']
        },
        precision: {
          type: 'number',
          title: 'Precision',
          description: 'Total number of digits',
          dependsOn: 'type',
          showWhen: ['Number', 'Currency', 'Percent']
        },
        scale: {
          type: 'number',
          title: 'Scale',
          description: 'Number of decimal places',
          dependsOn: 'type',
          showWhen: ['Number', 'Currency', 'Percent']
        },
        referenceTo: {
          type: 'string',
          title: 'Reference To',
          description: 'The object this field references',
          dependsOn: 'type',
          showWhen: ['Lookup', 'MasterDetail'],
          required: true
        },
        relationshipName: {
          type: 'string',
          title: 'Relationship Name',
          description: 'API name for the relationship',
          dependsOn: 'type',
          showWhen: ['Lookup', 'MasterDetail']
        },
        relationshipLabel: {
          type: 'string',
          title: 'Relationship Label',
          description: 'Display name for the relationship',
          dependsOn: 'type',
          showWhen: ['Lookup', 'MasterDetail']
        },
        externalId: {
          type: 'boolean',
          title: 'External ID',
          default: false
        },
        unique: {
          type: 'boolean',
          title: 'Unique',
          default: false
        }
      },
      required: ['fullName', 'label', 'type']
    };
  }

  serialize(model: any): string {
    // Add XML declaration
    const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8"?>\n';
    const xmlContent = this.builder.build(model);
    return xmlDeclaration + xmlContent;
  }

  /**
   * Generate standalone field XML for SFDX format
   */
  private generateFieldXml(field: SalesforceField): string {
    const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8"?>\n';
    
    let xml = '<CustomField xmlns="http://soap.sforce.com/2006/04/metadata">\n';
    
    // Add fullName
    xml += `    <fullName>${field.fullName}</fullName>\n`;
    
    // Add description if present
    if (field.description) {
      xml += `    <description>${this.escapeXml(field.description)}</description>\n`;
    }
    
    // Add externalId
    xml += `    <externalId>${field.externalId ? 'true' : 'false'}</externalId>\n`;
    
    // Add label
    if (field.label) {
      xml += `    <label>${this.escapeXml(field.label)}</label>\n`;
    }
    
    // Add length for text fields
    if (field.length && (field.type === 'Text' || field.type === 'LongTextArea')) {
      xml += `    <length>${field.length}</length>\n`;
    }
    
    // Add precision and scale for numeric fields
    if (field.precision && (field.type === 'Number' || field.type === 'Currency' || field.type === 'Percent')) {
      xml += `    <precision>${field.precision}</precision>\n`;
      if (field.scale !== undefined) {
        xml += `    <scale>${field.scale}</scale>\n`;
      }
    }
    
    // Add referenceTo for relationship fields
    if (field.referenceTo && (field.type === 'Lookup' || field.type === 'MasterDetail')) {
      xml += `    <referenceTo>${field.referenceTo}</referenceTo>\n`;
    }
    
    // Add relationshipLabel
    if (field.relationshipLabel) {
      xml += `    <relationshipLabel>${this.escapeXml(field.relationshipLabel)}</relationshipLabel>\n`;
    }
    
    // Add relationshipName
    if (field.relationshipName) {
      xml += `    <relationshipName>${field.relationshipName}</relationshipName>\n`;
    }
    
    // Add relationshipOrder for relationship fields (default to 0)
    if (field.type === 'Lookup' || field.type === 'MasterDetail') {
      xml += `    <relationshipOrder>0</relationshipOrder>\n`;
    }
    
    // Add required
    xml += `    <required>${field.required ? 'true' : 'false'}</required>\n`;
    
    // Add track fields (standard for SFDX)
    xml += `    <trackFeedHistory>false</trackFeedHistory>\n`;
    xml += `    <trackHistory>false</trackHistory>\n`;
    xml += `    <trackTrending>false</trackTrending>\n`;
    
    // Add type
    xml += `    <type>${field.type}</type>\n`;
    
    // Add unique if true
    if (field.unique) {
      xml += `    <unique>true</unique>\n`;
    }
    
    // Add picklist values (for Picklist/MultiselectPicklist types)
    if ((field.type === 'Picklist' || field.type === 'MultiselectPicklist') && field.picklistValues && field.picklistValues.length > 0) {
      xml += `    <valueSet>\n`;
      xml += `        <restricted>true</restricted>\n`;
      xml += `        <valueSetDefinition>\n`;
      xml += `            <sorted>false</sorted>\n`;
      
      // Add each picklist value
      field.picklistValues.forEach(value => {
        xml += `            <value>\n`;
        xml += `                <fullName>${this.escapeXml(value.fullName)}</fullName>\n`;
        xml += `                <default>${value.default ? 'true' : 'false'}</default>\n`;
        if (value.label) {
          xml += `                <label>${this.escapeXml(value.label)}</label>\n`;
        }
        xml += `            </value>\n`;
      });
      
      xml += `        </valueSetDefinition>\n`;
      xml += `    </valueSet>\n`;
    }
    
    xml += '</CustomField>\n';
    
    return xmlDeclaration + xml;
  }

  /**
   * Escape XML special characters
   */
  private escapeXml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /**
   * Create a backup of the file before modifying
   */
  private async createBackup(uri: vscode.Uri): Promise<void> {
    const backupPath = uri.fsPath + '.bak';
    
    // Only create backup if it doesn't exist
    if (!fs.existsSync(backupPath)) {
      const content = fs.readFileSync(uri.fsPath, 'utf-8');
      fs.writeFileSync(backupPath, content, 'utf-8');
    }
  }
}


