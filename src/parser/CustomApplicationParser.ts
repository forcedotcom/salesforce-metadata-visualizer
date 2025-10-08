import { XMLParser } from 'fast-xml-parser';
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { ObjectParser } from './ObjectParser';

export interface AppTab {
  name: string;
  displayName: string;
  isStandard: boolean;
  objectName?: string;
}

export interface CustomApplication {
  label: string;
  description?: string;
  tabs: AppTab[];
  filePath: string;
}

export class CustomApplicationParser {
  private parser: XMLParser;
  private objectParser: ObjectParser;

  constructor() {
    this.parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      parseTagValue: false,
      trimValues: true
    });
    this.objectParser = new ObjectParser();
  }

  /**
   * Parse a .app-meta.xml file
   */
  public async parseApplicationFile(filePath: string): Promise<CustomApplication | null> {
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
      const tabs: AppTab[] = [];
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
    } catch (error) {
      console.error(`Error parsing ${filePath}:`, error);
      return null;
    }
  }

  /**
   * Process a single tab to get its display name
   */
  private async processTab(tabName: string): Promise<AppTab> {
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
  private formatStandardTabName(suffix: string): string {
    // Capitalize first letter
    return suffix.charAt(0).toUpperCase() + suffix.slice(1);
  }

  /**
   * Format object tab name as fallback (e.g., "Expense_Submission__c" -> "Expense Submissions")
   */
  private formatObjectTabName(objectName: string): string {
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
  private async getObjectPluralLabel(objectName: string): Promise<string | null> {
    try {
      // Find the object file in workspace
      const objectFiles = await vscode.workspace.findFiles(
        `**/${objectName}.object-meta.xml`,
        '**/node_modules/**'
      );

      if (objectFiles.length === 0) {
        console.log(`Object file not found for: ${objectName}`);
        return null;
      }

      // Parse the first matching object file
      const objectData = this.objectParser.parseObjectFile(objectFiles[0].fsPath);
      return objectData?.pluralLabel || null;
    } catch (error) {
      console.error(`Error getting plural label for ${objectName}:`, error);
      return null;
    }
  }
}

