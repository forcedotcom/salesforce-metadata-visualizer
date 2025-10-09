import { SalesforceObject, SalesforceRelationship } from '../parser/ObjectParser';

export class DiagramGenerator {
  /**
   * Generate Mermaid Class diagram from Salesforce objects (user-friendly view)
   * @param objects All parsed Salesforce objects
   * @param highlightedObject The object currently being viewed (to highlight)
   */
  public generateMermaidClassDiagram(objects: SalesforceObject[], highlightedObject?: string): string {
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
      } else {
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
      } else {
        mermaid += `    ${toObj} "1" o-- "0..many" ${fromObj} : ${fieldName}\n`;
      }
    });
    
    return mermaid;
  }
  
  /**
   * Simplify field types for better readability
   */
  private getSimplifiedType(type: string): string {
    const typeMap: { [key: string]: string } = {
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
  public generateMermaidERD(objects: SalesforceObject[], highlightedObject?: string): string {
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
    } else {
      // Add relationships with cardinality
      const addedRelationships = new Set<string>();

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
        let cardinality: string;
        if (rel.type === 'MasterDetail') {
          // fromObject (child) }|--|| toObject (parent)
          // Child many-to-one parent (required)
          cardinality = '}|--||';
        } else {
          // Lookup: fromObject (child) }o--|| toObject (parent)
          // Child many-to-one parent (optional)
          cardinality = '}o--||';
        }

        const label = `"${rel.type}: ${rel.fieldName}"`;
        mermaid += `    ${fromObj} ${cardinality} ${toObj} : ${label}\n`;
      });

      // Add standalone objects (no relationships)
      const objectsInRelationships = new Set<string>();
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
  private getAllRelationships(objects: SalesforceObject[]): SalesforceRelationship[] {
    const allRelationships: SalesforceRelationship[] = [];

    objects.forEach(obj => {
      allRelationships.push(...obj.relationships);
    });

    return allRelationships;
  }

  /**
   * Sanitize object names for Mermaid (keep __c, only remove truly invalid chars)
   */
  private sanitizeForMermaid(name: string): string {
    // Keep __c suffix, only replace truly problematic characters
    // Mermaid accepts alphanumeric and underscores
    return name.replace(/[^a-zA-Z0-9_]/g, '_');
  }

  /**
   * Generate HTML with Mermaid diagram and styling for highlighted object
   */
  public generateHTML(mermaidCode: string, objects: SalesforceObject[], highlightedObject?: string): string {
    const sanitizedHighlight = highlightedObject ? this.sanitizeForMermaid(highlightedObject) : '';
    
    // Generate both diagram types
    const erdDiagram = this.generateMermaidERD(objects, highlightedObject);
    const classDiagram = this.generateMermaidClassDiagram(objects, highlightedObject);
    
    // Create a map of sanitized names to full object data for click handling
    const objectDataMap: { [key: string]: SalesforceObject } = {};
    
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
    const referencedObjects = new Set<string>();
    relationships.forEach(rel => {
      referencedObjects.add(rel.toObject);
    });
    
    referencedObjects.forEach(refObjName => {
      // Only add if not already in the map
      const sanitized = this.sanitizeForMermaid(refObjName);
      if (!objectDataMap[sanitized] && !objectDataMap[refObjName]) {
        // Create a minimal object entry for referenced objects without metadata
        const minimalObj: SalesforceObject = {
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
            position: relative;
          }

          .field-item:hover {
            background: rgba(255, 255, 255, 0.08);
            border-color: rgba(102, 126, 234, 0.4);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
          }

          .field-item:hover .field-actions {
            opacity: 1;
          }

          .field-actions {
            position: absolute;
            top: 12px;
            right: 12px;
            display: flex;
            gap: 8px;
            opacity: 0;
            transition: opacity 0.2s;
          }

          .field-action-btn {
            width: 28px;
            height: 28px;
            border-radius: 6px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.2s;
            font-size: 14px;
            border: 1px solid;
          }

          .field-action-btn.edit {
            background: rgba(102, 126, 234, 0.1);
            border-color: rgba(102, 126, 234, 0.3);
            color: #667eea;
          }

          .field-action-btn.edit:hover {
            background: rgba(102, 126, 234, 0.2);
            box-shadow: 0 0 8px rgba(102, 126, 234, 0.3);
          }

          .field-action-btn.delete {
            background: rgba(244, 67, 54, 0.1);
            border-color: rgba(244, 67, 54, 0.3);
            color: #f44336;
          }

          .field-action-btn.delete:hover {
            background: rgba(244, 67, 54, 0.2);
            box-shadow: 0 0 8px rgba(244, 67, 54, 0.3);
          }

          .field-name {
            font-size: 16px;
            font-weight: 600;
            color: #4fc3f7;
            margin-bottom: 6px;
            display: flex;
            align-items: center;
            gap: 8px;
            padding-right: 70px; /* Make room for action buttons */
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

          /* Edit Modal Styles */
          #edit-modal-overlay {
            display: none;
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            background: rgba(0, 0, 0, 0.7);
            backdrop-filter: blur(5px);
            z-index: 1000;
            justify-content: center;
            align-items: center;
          }

          #edit-modal-overlay.active {
            display: flex;
          }

          #edit-modal {
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
            border-radius: 16px;
            padding: 30px;
            max-width: 600px;
            width: 90%;
            max-height: 90vh;
            overflow-y: auto;
            box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
            border: 1px solid rgba(102, 126, 234, 0.3);
          }

          #edit-modal h2 {
            margin: 0 0 20px 0;
            color: #4fc3f7;
            font-size: 24px;
          }

          .form-group {
            margin-bottom: 20px;
          }

          .form-group label {
            display: block;
            margin-bottom: 8px;
            color: #e0e0e0;
            font-weight: 600;
            font-size: 14px;
          }

          .form-group label .required {
            color: #f44336;
            margin-left: 4px;
          }

          .form-group input:not([type="checkbox"]),
          .form-group select,
          .form-group textarea {
            width: 100%;
            padding: 12px;
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(102, 126, 234, 0.3);
            border-radius: 8px;
            color: #e0e0e0;
            font-size: 14px;
            font-family: inherit;
            transition: all 0.2s;
          }

          .form-group input:not([type="checkbox"]):focus,
          .form-group select:focus,
          .form-group textarea:focus {
            outline: none;
            border-color: #667eea;
            box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
          }

          /* Checkbox styling */
          .form-group input[type="checkbox"] {
            width: auto;
            margin-right: 8px;
            cursor: pointer;
            transform: scale(1.2);
          }

          .form-group label.checkbox-label {
            display: flex;
            align-items: center;
            cursor: pointer;
            font-weight: 500;
          }

          .form-group .help-text {
            margin-top: 6px;
            color: #9e9e9e;
            font-size: 12px;
          }

          .form-group.hidden {
            display: none;
          }

          /* Picklist values section */
          #picklist-values-section {
            margin-top: 20px;
            padding: 16px;
            background: rgba(102, 126, 234, 0.1);
            border: 1px solid rgba(102, 126, 234, 0.3);
            border-radius: 8px;
          }

          #picklist-values-section h4 {
            margin: 0 0 12px 0;
            color: #4fc3f7;
            font-size: 16px;
          }

          .picklist-value-item {
            display: flex;
            gap: 8px;
            margin-bottom: 10px;
            align-items: center;
          }

          .picklist-value-item input[type="text"] {
            flex: 1;
            padding: 8px;
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(102, 126, 234, 0.3);
            border-radius: 6px;
            color: #e0e0e0;
            font-size: 13px;
          }

          .picklist-value-item label {
            display: flex;
            align-items: center;
            gap: 4px;
            margin: 0;
            font-size: 12px;
            color: #e0e0e0;
            white-space: nowrap;
          }

          .picklist-value-item input[type="checkbox"] {
            margin: 0;
          }

          .picklist-value-item button {
            padding: 6px 10px;
            background: rgba(244, 67, 54, 0.2);
            border: 1px solid #f44336;
            border-radius: 4px;
            color: #f44336;
            cursor: pointer;
            font-size: 12px;
          }

          .picklist-value-item button:hover {
            background: rgba(244, 67, 54, 0.3);
          }

          #add-picklist-value-btn {
            margin-top: 8px;
            padding: 8px 16px;
            background: rgba(76, 175, 80, 0.2);
            border: 1px solid #4caf50;
            border-radius: 6px;
            color: #4caf50;
            cursor: pointer;
            font-size: 13px;
            font-weight: 600;
          }

          #add-picklist-value-btn:hover {
            background: rgba(76, 175, 80, 0.3);
          }

          .form-actions {
            display: flex;
            gap: 12px;
            justify-content: flex-end;
            margin-top: 30px;
          }

          .btn {
            padding: 12px 24px;
            border: none;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s;
          }

          .btn-primary {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
          }

          .btn-primary:hover:not(:disabled) {
            transform: translateY(-2px);
            box-shadow: 0 6px 20px rgba(102, 126, 234, 0.4);
          }

          .btn-primary:disabled {
            opacity: 0.5;
            cursor: not-allowed;
          }

          .btn-secondary {
            background: rgba(255, 255, 255, 0.1);
            color: #e0e0e0;
          }

          .btn-secondary:hover {
            background: rgba(255, 255, 255, 0.15);
          }

          .error-message {
            background: rgba(244, 67, 54, 0.1);
            border: 1px solid #f44336;
            border-radius: 8px;
            padding: 12px;
            margin-bottom: 20px;
            color: #f44336;
            font-size: 14px;
            display: none;
          }

          .error-message.show {
            display: block;
          }

          /* Pencil Edit Icon */
          .edit-icon {
            display: none;
            position: absolute;
            top: 10px;
            right: 10px;
            width: 32px;
            height: 32px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border-radius: 50%;
            cursor: pointer;
            justify-content: center;
            align-items: center;
            color: white;
            font-size: 16px;
            box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
            transition: all 0.2s;
            z-index: 10;
          }

          .edit-icon:hover {
            transform: scale(1.1);
            box-shadow: 0 6px 20px rgba(102, 126, 234, 0.6);
          }

          .edit-icon.show {
            display: flex;
          }

          /* Transition Overlay */
          #transition-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(26, 32, 44, 0.95);
            backdrop-filter: blur(8px);
            display: none;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            z-index: 10000;
            animation: fadeIn 200ms ease-out;
          }

          #transition-overlay.show {
            display: flex;
          }

          @keyframes fadeIn {
            from {
              opacity: 0;
            }
            to {
              opacity: 1;
            }
          }

          .transition-content {
            text-align: center;
            color: #e2e8f0;
          }

          .transition-spinner {
            width: 48px;
            height: 48px;
            border: 4px solid rgba(102, 126, 234, 0.2);
            border-top-color: #667eea;
            border-radius: 50%;
            animation: spin 0.8s linear infinite;
            margin: 0 auto 24px;
          }

          @keyframes spin {
            to { transform: rotate(360deg); }
          }

          .transition-text {
            font-size: 16px;
            font-weight: 600;
            color: #cbd5e0;
            margin-bottom: 8px;
          }

          .transition-object {
            font-size: 14px;
            color: #667eea;
            font-weight: 500;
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

        <!-- Edit Modal -->
        <div id="edit-modal-overlay" onclick="closeEditModal(event)">
          <div id="edit-modal" onclick="event.stopPropagation()">
            <h2 id="modal-title">Add Field</h2>
            <div class="error-message" id="edit-error"></div>
            <form id="edit-form" onsubmit="handleFormSubmit(event)">
              <div class="form-group">
                <label for="field-fullName">API Name <span class="required">*</span></label>
                <input type="text" id="field-fullName" name="fullName" required 
                       pattern="^[A-Za-z][A-Za-z0-9_]*__c$" 
                       placeholder="e.g., MyField__c">
                <div class="help-text">Must start with a letter and end with __c</div>
              </div>

              <div class="form-group">
                <label for="field-label">Label <span class="required">*</span></label>
                <input type="text" id="field-label" name="label" required placeholder="e.g., My Field">
              </div>

              <div class="form-group">
                <label for="field-type">Field Type <span class="required">*</span></label>
                <select id="field-type" name="type" required onchange="handleTypeChange()">
                  <option value="">-- Select Type --</option>
                  <option value="Text">Text</option>
                  <option value="LongTextArea">Long Text Area</option>
                  <option value="Number">Number</option>
                  <option value="Currency">Currency</option>
                  <option value="Percent">Percent</option>
                  <option value="Date">Date</option>
                  <option value="DateTime">Date/Time</option>
                  <option value="Checkbox">Checkbox</option>
                  <option value="Picklist">Picklist</option>
                  <option value="Email">Email</option>
                  <option value="Phone">Phone</option>
                  <option value="Url">URL</option>
                  <option value="Lookup">Lookup Relationship</option>
                  <option value="MasterDetail">Master-Detail Relationship</option>
                </select>
              </div>

              <div class="form-group" id="field-length-group">
                <label for="field-length">Length</label>
                <input type="number" id="field-length" name="length" min="1" placeholder="255">
              </div>

              <div class="form-group" id="field-precision-group">
                <label for="field-precision">Precision</label>
                <input type="number" id="field-precision" name="precision" min="1" max="18" placeholder="18">
              </div>

              <div class="form-group" id="field-scale-group">
                <label for="field-scale">Scale</label>
                <input type="number" id="field-scale" name="scale" min="0" placeholder="2">
              </div>

              <div class="form-group" id="field-referenceTo-group">
                <label for="field-referenceTo">Reference To <span class="required">*</span></label>
                <input type="text" id="field-referenceTo" name="referenceTo" placeholder="e.g., Account">
                <div class="help-text">The object this field references</div>
              </div>

              <div class="form-group" id="field-relationshipName-group">
                <label for="field-relationshipName">Relationship Name</label>
                <input type="text" id="field-relationshipName" name="relationshipName" placeholder="e.g., Account">
              </div>

              <div class="form-group" id="field-relationshipLabel-group">
                <label for="field-relationshipLabel">Relationship Label</label>
                <input type="text" id="field-relationshipLabel" name="relationshipLabel" placeholder="e.g., Accounts">
              </div>

              <div class="form-group">
                <label class="checkbox-label">
                  <input type="checkbox" id="field-required" name="required">
                  Required
                </label>
              </div>

              <div class="form-group">
                <label class="checkbox-label">
                  <input type="checkbox" id="field-externalId" name="externalId">
                  External ID
                </label>
              </div>

              <div class="form-group">
                <label class="checkbox-label">
                  <input type="checkbox" id="field-unique" name="unique">
                  Unique
                </label>
              </div>

              <!-- Picklist Values Section (Hidden by default, shown for Picklist types) -->
              <div id="picklist-values-section" class="form-group hidden">
                <h4>Picklist Values <span class="required">*</span></h4>
                <div id="picklist-values-container">
                  <!-- Picklist value items will be added here dynamically -->
                </div>
                <button type="button" id="add-picklist-value-btn" onclick="addPicklistValue()">+ Add Value</button>
                <div class="help-text">Add at least one picklist value. One value must be marked as default.</div>
              </div>

              <div class="form-group">
                <label for="field-description">Description</label>
                <textarea id="field-description" name="description" rows="3" placeholder="Optional description"></textarea>
              </div>

              <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeEditModal()">Cancel</button>
                <button type="submit" class="btn btn-primary" id="save-btn">Save Field</button>
              </div>
            </form>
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
                const isCurrent = groupId.toLowerCase().includes(highlightedObject.toLowerCase());
                
                if (isCurrent) {
                  selectedEntityBox.style.setProperty('fill', '#2d3748', 'important');
                  selectedEntityBox.style.setProperty('stroke', '#a78bfa', 'important');
                  selectedEntityBox.style.setProperty('stroke-width', '2px', 'important');
                  selectedEntityBox.style.setProperty('filter', 'drop-shadow(0 0 6px rgba(168, 85, 247, 0.4)) drop-shadow(0 0 12px rgba(168, 85, 247, 0.2))', 'important');
                  selectedEntityBox.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
                }
              } else if (classGroup) {
                const groupId = classGroup.getAttribute('id') || '';
                const isCurrent = groupId.toLowerCase().includes(highlightedObject.toLowerCase());
                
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

            // Tell VS Code to open this object's file
            if (obj.filePath) {
              console.log('📂 Requesting VS Code to open file:', obj.filePath);
              vscode.postMessage({
                type: 'object.openFile',
                filePath: obj.filePath,
                objectName: obj.name
              });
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
                const wasCurrent = prevId.toLowerCase().includes(highlightedObject.toLowerCase());
                
                if (wasCurrent) {
                  selectedEntityBox.style.setProperty('fill', '#8b5cf6', 'important');
                  selectedEntityBox.style.setProperty('stroke', '#a78bfa', 'important');
                  selectedEntityBox.style.setProperty('stroke-width', '3px', 'important');
                  selectedEntityBox.style.setProperty('filter', 'drop-shadow(0 0 8px rgba(139, 92, 246, 0.6)) drop-shadow(0 0 15px rgba(167, 139, 250, 0.4))', 'important');
                  selectedEntityBox.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
                }
              } else if (prevClassGroup) {
                const prevId = prevClassGroup.getAttribute('id') || '';
                const wasCurrent = prevId.toLowerCase().includes(highlightedObject.toLowerCase());
                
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
                // Apply BLUE selection highlight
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
                
                // Serialize field data for edit/delete actions
                const fieldDataJson = JSON.stringify(field).replace(/"/g, '&quot;');
                
                fieldsHTML += \`
                  <div class="field-item">
                    <div class="field-actions">
                      <div class="field-action-btn edit" onclick="handleEditField('\${field.fullName}', '\${objectName}')" title="Edit Field">
                        ✏️
                      </div>
                      <div class="field-action-btn delete" onclick="handleDeleteField('\${field.fullName}', '\${objectName}')" title="Delete Field">
                        🗑️
                      </div>
                    </div>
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
            console.log('🎨 Starting initial highlighting...');
            console.log('  highlightedObject:', highlightedObject);
            console.log('  highlightedObject type:', typeof highlightedObject);
            console.log('  highlightedObject empty?:', highlightedObject === '');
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
              if (highlightedObject && id.toLowerCase().includes(highlightedObject.toLowerCase())) {
                console.log('  ✓ Highlighting current object on load:', entityName, 'ID:', id);
                entityBox.style.setProperty('fill', '#2d3748', 'important');
                entityBox.style.setProperty('stroke', '#a78bfa', 'important');
                entityBox.style.setProperty('stroke-width', '2px', 'important');
                entityBox.style.setProperty('filter', 'drop-shadow(0 0 6px rgba(168, 85, 247, 0.4)) drop-shadow(0 0 12px rgba(168, 85, 247, 0.2))', 'important');
                entityBox.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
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
              if (highlightedObject && id.toLowerCase().includes(highlightedObject.toLowerCase())) {
                console.log('  ✓ Highlighting current file object in Class Diagram:', className, 'ID:', id);
                classBox.style.setProperty('fill', '#2d3748', 'important');
                classBox.style.setProperty('stroke', '#a78bfa', 'important');
                classBox.style.setProperty('stroke-width', '2px', 'important');
                classBox.style.setProperty('filter', 'drop-shadow(0 0 6px rgba(168, 85, 247, 0.4)) drop-shadow(0 0 12px rgba(168, 85, 247, 0.2))', 'important');
                classBox.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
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

          // ==================== EDIT FUNCTIONALITY ====================
          
          // VS Code API for messaging
          const vscode = acquireVsCodeApi();
          let currentEditObject = null;

          // Listen for messages from extension
          window.addEventListener('message', (event) => {
            const message = event.data;
            console.log('Received message from extension:', message);

            switch (message.type) {
              case 'edit.schema':
                // Schema received, form is ready (already rendered in HTML)
                break;
              
              case 'edit.applyResult':
                handleApplyResult(message.payload);
                break;
              
              case 'edit.blocked':
                showError('Standard objects cannot be edited. This feature only works with custom objects.');
                break;
              
              case 'error':
                showError(message.payload.message);
                break;
              
              case 'updateHighlighting':
                updateHighlighting(message.objectName);
                break;
            }
          });

          /**
           * Update highlighting to a new object without closing the details panel
           */
          function updateHighlighting(newObjectName) {
            console.log('🎨 Updating highlighting to:', newObjectName);
            
            // Clear all existing highlights using removeProperty to handle !important styles
            document.querySelectorAll('#erd-diagram .er.entityBox, #class-diagram rect').forEach(box => {
              box.style.removeProperty('fill');
              box.style.removeProperty('stroke');
              box.style.removeProperty('stroke-width');
              box.style.removeProperty('filter');
              box.style.removeProperty('animation');
            });
            
            let highlightedCount = 0;
            const sanitizedName = newObjectName.replace(/[^a-zA-Z0-9_]/g, '_');
            console.log('  Sanitized name:', sanitizedName, 'Original:', newObjectName);
            
            // Highlight in ERD diagram
            const erdGroups = document.querySelectorAll('#erd-diagram [id*="entity-"]');
            console.log('  Found', erdGroups.length, 'ERD groups');
            
            erdGroups.forEach(group => {
              const groupId = group.getAttribute('id') || '';
              if (groupId.toLowerCase().includes(newObjectName.toLowerCase())) {
                const box = group.querySelector('.er.entityBox');
                if (box) {
                  box.style.setProperty('fill', '#2d3748', 'important');
                  box.style.setProperty('stroke', '#a78bfa', 'important');
                  box.style.setProperty('stroke-width', '2px', 'important');
                  box.style.setProperty('filter', 'drop-shadow(0 0 6px rgba(168, 85, 247, 0.4)) drop-shadow(0 0 12px rgba(168, 85, 247, 0.2))', 'important');
                  box.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
                  highlightedCount++;
                  console.log('  ✅ Highlighted in ERD:', groupId);
                }
              }
            });
            
            // Highlight in Class diagram
            const classGroups = document.querySelectorAll('#class-diagram [id*="classId"]');
            console.log('  Found', classGroups.length, 'Class diagram groups');
            
            classGroups.forEach(group => {
              const groupId = group.getAttribute('id') || '';
              if (groupId.toLowerCase().includes(newObjectName.toLowerCase())) {
                const box = group.querySelector('rect');
                if (box) {
                  box.style.setProperty('fill', '#2d3748', 'important');
                  box.style.setProperty('stroke', '#a78bfa', 'important');
                  box.style.setProperty('stroke-width', '2px', 'important');
                  box.style.setProperty('filter', 'drop-shadow(0 0 6px rgba(168, 85, 247, 0.4)) drop-shadow(0 0 12px rgba(168, 85, 247, 0.2))', 'important');
                  box.style.setProperty('animation', 'glow 3s ease-in-out infinite', 'important');
                  highlightedCount++;
                  console.log('  ✅ Highlighted in Class Diagram:', groupId);
                }
              }
            });
            
            if (highlightedCount === 0) {
              console.warn('  ❌ No objects were highlighted for:', newObjectName);
            } else {
              console.log('  ✅ Total highlighted:', highlightedCount, 'object(s)');
            }
          }

          // Track if we're in edit mode
          let isEditMode = false;
          let originalFieldName = null;
          let originalFieldData = null; // Store complete original field data

          // Open edit modal for a specific object (Add Field)
          function openEditModal(objectName) {
            const obj = objectDataMap[objectName];
            if (!obj) {
              console.error('Object not found:', objectName);
              return;
            }

            currentEditObject = objectName;
            isEditMode = false;
            originalFieldName = null;
            originalFieldData = null; // Reset for new field
            
            // Check if it's a standard object
            if (!objectName.endsWith('__c')) {
              showError('Standard objects cannot be edited. This feature only works with custom objects.');
              return;
            }

            // Reset form
            document.getElementById('edit-form').reset();
            document.getElementById('modal-title').textContent = \`Add Field to \${objectName}\`;
            document.getElementById('field-fullName').disabled = false; // Allow editing API name for new fields
            hideError();

            // Show type-specific fields
            handleTypeChange();

            // Show modal
            document.getElementById('edit-modal-overlay').classList.add('active');
          }

          // Handle edit field action
          function handleEditField(fieldName, objectName) {
            console.log('Edit field:', fieldName, 'on object:', objectName);
            
            // Find the field data
            const obj = objectDataMap[objectName];
            if (!obj) {
              console.error('Object not found:', objectName);
              return;
            }

            const field = obj.fields.find(f => f.fullName === fieldName);
            if (!field) {
              console.error('Field not found:', fieldName);
              return;
            }

            // Set edit mode and store complete original field data
            currentEditObject = objectName;
            isEditMode = true;
            originalFieldName = fieldName;
            originalFieldData = { ...field }; // Deep copy to preserve all properties

            // Reset form
            document.getElementById('edit-form').reset();
            document.getElementById('modal-title').textContent = \`Edit Field: \${fieldName}\`;
            hideError();

            // Prefill form with field data
            document.getElementById('field-fullName').value = field.fullName || '';
            document.getElementById('field-fullName').disabled = true; // Cannot change API name during edit
            document.getElementById('field-label').value = field.label || '';
            document.getElementById('field-type').value = field.type || '';
            document.getElementById('field-description').value = field.description || '';
            document.getElementById('field-required').checked = field.required || false;
            document.getElementById('field-externalId').checked = field.externalId || false;
            document.getElementById('field-unique').checked = field.unique || false;

            // Show type-specific fields FIRST (this makes picklist section visible if needed)
            handleTypeChange();

            // Type-specific fields
            if (field.length) document.getElementById('field-length').value = field.length;
            if (field.precision) document.getElementById('field-precision').value = field.precision;
            if (field.scale) document.getElementById('field-scale').value = field.scale;
            if (field.referenceTo) document.getElementById('field-referenceTo').value = field.referenceTo;
            if (field.relationshipName) document.getElementById('field-relationshipName').value = field.relationshipName;
            if (field.relationshipLabel) document.getElementById('field-relationshipLabel').value = field.relationshipLabel;

            // Handle picklist values if present (AFTER handleTypeChange so container is visible)
            if (field.picklistValues && field.picklistValues.length > 0) {
              document.getElementById('picklist-values-container').innerHTML = '';
              field.picklistValues.forEach(value => {
                addPicklistValue(value);
              });
            }

            // Show modal
            document.getElementById('edit-modal-overlay').classList.add('active');
          }

          // Handle delete field action
          function handleDeleteField(fieldName, objectName) {
            console.log('Delete field:', fieldName, 'on object:', objectName);
            
            // Send confirmation request to extension (can't use confirm() in sandboxed webview)
            vscode.postMessage({
              type: 'field.confirmDelete',
              payload: {
                objectName: objectName,
                fieldName: fieldName
              }
            });
          }

          // Close edit modal
          function closeEditModal(event) {
            if (event && event.target.id !== 'edit-modal-overlay') {
              return;
            }
            document.getElementById('edit-modal-overlay').classList.remove('active');
            currentEditObject = null;
            hideError();
          }

          // Handle field type change to show/hide conditional fields
          function handleTypeChange() {
            const type = document.getElementById('field-type').value;
            
            // Hide all conditional fields first
            document.getElementById('field-length-group').classList.add('hidden');
            document.getElementById('field-precision-group').classList.add('hidden');
            document.getElementById('field-scale-group').classList.add('hidden');
            document.getElementById('field-referenceTo-group').classList.add('hidden');
            document.getElementById('field-relationshipName-group').classList.add('hidden');
            document.getElementById('field-relationshipLabel-group').classList.add('hidden');
            document.getElementById('picklist-values-section').classList.add('hidden');

            // Show relevant fields based on type
            if (type === 'Text' || type === 'LongTextArea') {
              document.getElementById('field-length-group').classList.remove('hidden');
              document.getElementById('field-length').required = true;
            } else {
              document.getElementById('field-length').required = false;
            }

            if (type === 'Number' || type === 'Currency' || type === 'Percent') {
              document.getElementById('field-precision-group').classList.remove('hidden');
              document.getElementById('field-scale-group').classList.remove('hidden');
              document.getElementById('field-precision').required = true;
            } else {
              document.getElementById('field-precision').required = false;
            }

            if (type === 'Lookup' || type === 'MasterDetail') {
              document.getElementById('field-referenceTo-group').classList.remove('hidden');
              document.getElementById('field-relationshipName-group').classList.remove('hidden');
              document.getElementById('field-relationshipLabel-group').classList.remove('hidden');
              document.getElementById('field-referenceTo').required = true;
            } else {
              document.getElementById('field-referenceTo').required = false;
            }

            // Show picklist values for Picklist and MultiselectPicklist
            if (type === 'Picklist' || type === 'MultiselectPicklist') {
              document.getElementById('picklist-values-section').classList.remove('hidden');
              // Add one default value if container is empty
              const container = document.getElementById('picklist-values-container');
              if (container.children.length === 0) {
                addPicklistValue();
              }
            } else {
              // Clear picklist values when switching away from picklist type
              document.getElementById('picklist-values-container').innerHTML = '';
            }
          }

          // Add a picklist value row
          let picklistValueCounter = 0;
          function addPicklistValue(valueData) {
            const container = document.getElementById('picklist-values-container');
            const id = picklistValueCounter++;
            const value = valueData?.fullName || '';
            const label = valueData?.label || '';
            const isDefault = valueData?.default || false;
            
            const item = document.createElement('div');
            item.className = 'picklist-value-item';
            item.setAttribute('data-id', id);
            item.innerHTML = \`
              <input type="text" placeholder="API Name (e.g., High)" value="\${value}" data-field="value" required>
              <input type="text" placeholder="Label (optional)" value="\${label}" data-field="label">
              <label>
                <input type="checkbox" data-field="default" \${isDefault ? 'checked' : ''}>
                Default
              </label>
              <button type="button" onclick="removePicklistValue(this)">Remove</button>
            \`;
            container.appendChild(item);
          }

          // Remove a picklist value row
          function removePicklistValue(button) {
            button.parentElement.remove();
          }

          // Collect picklist values from the form
          function collectPicklistValues() {
            const container = document.getElementById('picklist-values-container');
            const items = container.querySelectorAll('.picklist-value-item');
            const values = [];
            
            items.forEach(item => {
              const valueInput = item.querySelector('[data-field="value"]');
              const labelInput = item.querySelector('[data-field="label"]');
              const defaultCheckbox = item.querySelector('[data-field="default"]');
              
              if (valueInput.value.trim()) {
                values.push({
                  fullName: valueInput.value.trim(),
                  label: labelInput.value.trim() || valueInput.value.trim(),
                  default: defaultCheckbox.checked
                });
              }
            });
            
            return values;
          }

          // Handle form submission
          function handleFormSubmit(event) {
            event.preventDefault();

            if (!currentEditObject) {
              showError('No object selected');
              return;
            }

            // Disable save button
            const saveBtn = document.getElementById('save-btn');
            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';

            // Collect form data
            const formData = new FormData(event.target);
            
            // Start with original field data (if editing) or empty object (if adding)
            const field = isEditMode && originalFieldData ? { ...originalFieldData } : {};
            
            // Update with form data
            // Note: fullName is disabled in edit mode, so it won't be in formData
            // Use original if editing, otherwise get from form
            if (!isEditMode) {
              field.fullName = formData.get('fullName');
            }
            // fullName is already preserved from originalFieldData in edit mode
            
            field.label = formData.get('label');
            field.type = formData.get('type');
            field.required = formData.get('required') === 'on';
            field.externalId = formData.get('externalId') === 'on';
            field.unique = formData.get('unique') === 'on';
            field.description = formData.get('description') || undefined;

            // Clear all type-specific properties first (in case type changed)
            delete field.length;
            delete field.precision;
            delete field.scale;
            delete field.referenceTo;
            delete field.relationshipName;
            delete field.relationshipLabel;
            delete field.picklistValues;

            // Add type-specific fields
            if (field.type === 'Text' || field.type === 'LongTextArea') {
              const length = formData.get('length');
              if (length) field.length = parseInt(length);
            }

            if (field.type === 'Number' || field.type === 'Currency' || field.type === 'Percent') {
              const precision = formData.get('precision');
              const scale = formData.get('scale');
              if (precision) field.precision = parseInt(precision);
              if (scale) field.scale = parseInt(scale);
            }

            if (field.type === 'Lookup' || field.type === 'MasterDetail') {
              field.referenceTo = formData.get('referenceTo');
              field.relationshipName = formData.get('relationshipName') || undefined;
              field.relationshipLabel = formData.get('relationshipLabel') || undefined;
            }

            // Add picklist values for Picklist types
            if (field.type === 'Picklist' || field.type === 'MultiselectPicklist') {
              const picklistValues = collectPicklistValues();
              
              // Validate picklist values
              if (picklistValues.length === 0) {
                showError('Please add at least one picklist value');
                saveBtn.disabled = false;
                saveBtn.textContent = 'Save Field';
                return;
              }
              
              // Check if at least one value is marked as default
              const hasDefault = picklistValues.some(v => v.default);
              if (!hasDefault) {
                showError('Please mark at least one picklist value as default');
                saveBtn.disabled = false;
                saveBtn.textContent = 'Save Field';
                return;
              }
              
              field.picklistValues = picklistValues;
            }

            // Send mutation to extension (either add or update)
            const messageType = isEditMode ? 'field.update' : 'field.add';
            vscode.postMessage({
              type: messageType,
              payload: {
                objectName: currentEditObject,
                field: field,
                originalName: isEditMode ? originalFieldName : undefined
              }
            });
          }

          // Handle result from extension
          function handleApplyResult(result) {
            const saveBtn = document.getElementById('save-btn');
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save Field';

            if (result.success) {
              // Close modal
              closeEditModal();
              hideError();
              
              // The diagram will be automatically refreshed by the extension
            } else {
              // Show error
              showError(result.error || 'Failed to save field');
            }
          }

          // Show error message
          function showError(message) {
            const errorEl = document.getElementById('edit-error');
            errorEl.textContent = message;
            errorEl.classList.add('show');
          }

          // Hide error message
          function hideError() {
            const errorEl = document.getElementById('edit-error');
            errorEl.textContent = '';
            errorEl.classList.remove('show');
          }

          // Add edit button to field details panel header
          function addEditButtonToPanel(objectName) {
            const panelHeader = document.querySelector('.panel-header');
            if (!panelHeader) return;

            // Remove existing edit button if any
            const existingBtn = panelHeader.querySelector('.edit-object-btn');
            if (existingBtn) {
              existingBtn.remove();
            }

            // Only add edit button for custom objects
            if (!objectName.endsWith('__c')) {
              return;
            }

            // Add edit button
            const editBtn = document.createElement('button');
            editBtn.className = 'btn btn-primary edit-object-btn';
            editBtn.textContent = '➕ Add Field';
            editBtn.style.marginTop = '15px';
            editBtn.style.width = '100%';
            editBtn.onclick = () => openEditModal(objectName);
            
            panelHeader.appendChild(editBtn);
          }

          // Modify showFieldDetails to add edit button
          const originalShowFieldDetails = showFieldDetails;
          showFieldDetails = function(objectName) {
            originalShowFieldDetails(objectName);
            
            // Add edit button after panel is populated
            setTimeout(() => {
              addEditButtonToPanel(objectName);
            }, 100);
          };

          // Handle transition overlay messages from extension
          window.addEventListener('message', (event) => {
            const message = event.data;
            
            if (message.type === 'prepareTransition') {
              const overlay = document.getElementById('transition-overlay');
              const objectNameEl = document.getElementById('transition-object-name');
              
              if (overlay && objectNameEl) {
                objectNameEl.textContent = message.nextObject;
                overlay.classList.add('show');
              }
            }
          });
        </script>

        <!-- Transition Overlay -->
        <div id="transition-overlay">
          <div class="transition-content">
            <div class="transition-spinner"></div>
            <div class="transition-text">Loading Object</div>
            <div class="transition-object" id="transition-object-name"></div>
          </div>
        </div>
      </body>
      </html>
    `;
  }
}

