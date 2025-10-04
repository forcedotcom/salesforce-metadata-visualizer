import { SalesforceObject, SalesforceRelationship } from '../parser/ObjectParser';

export class DiagramGenerator {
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
          }

          #diagram-container {
            width: 100%;
            height: 100%;
            display: flex;
            justify-content: center;
            align-items: center;
            padding: 10px;
            overflow: hidden;
            transition: width 0.3s ease;
            position: relative;
          }

          #diagram-container.with-panel {
            width: calc(100% - 400px);
          }

          #diagram-container .mermaid {
            transition: all 0.3s ease;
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

          /* Enhanced Mermaid Diagram Styling */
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
              filter: drop-shadow(0 0 8px rgba(139, 92, 246, 0.6)) 
                      drop-shadow(0 0 15px rgba(167, 139, 250, 0.4));
            }
            50% {
              filter: drop-shadow(0 0 12px rgba(139, 92, 246, 0.8)) 
                      drop-shadow(0 0 20px rgba(167, 139, 250, 0.5));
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
            display: flex;
            justify-content: center;
            gap: 20px;
            flex-wrap: wrap;
            position: fixed;
            bottom: 0;
            left: 10px;
            right: 10px;
            z-index: 100;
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
            background: #8b5cf6;
            box-shadow: 0 0 10px rgba(139, 92, 246, 0.6);
          }
        </style>
      </head>
      <body>
        <div id="main-container">
        <div id="diagram-container">
          <div class="mermaid">
${mermaidCode}
            </div>
          </div>

          <div id="field-details-panel">
            <button class="close-button" onclick="closeFieldDetails()">✕ Close</button>
            <div class="panel-content"></div>
          </div>
        </div>

        <div id="legend">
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

        <script>
          const highlightedObject = '${sanitizedHighlight}';
          const objectDataMap = ${JSON.stringify(objectDataMap)};
          let selectedEntityBox = null;  // Track the currently selected entity box
          
          mermaid.initialize({ 
            startOnLoad: true,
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
            }
          });

          // Close field details panel
          function closeFieldDetails() {
            const panel = document.getElementById('field-details-panel');
            const diagramContainer = document.getElementById('diagram-container');
            panel.classList.remove('open');
            diagramContainer.classList.remove('with-panel');
            
            // Clear selection highlight
            if (selectedEntityBox) {
              // Remove selection styles
              selectedEntityBox.removeAttribute('style');
              
              // Re-apply current object highlight if needed
              const group = selectedEntityBox.closest('[id*="entity-"]');
              if (group) {
                const groupId = group.getAttribute('id') || '';
                const isCurrent = highlightedObject && (
                  groupId.toLowerCase().includes(highlightedObject.toLowerCase()) ||
                  groupId.replace(/_/g, '').toLowerCase().includes(highlightedObject.replace(/_/g, '').toLowerCase())
                );
                
                if (isCurrent) {
                  selectedEntityBox.style.setProperty('fill', '#8b5cf6', 'important');
                  selectedEntityBox.style.setProperty('stroke', '#a78bfa', 'important');
                  selectedEntityBox.style.setProperty('stroke-width', '3px', 'important');
                  selectedEntityBox.style.setProperty('filter', 'drop-shadow(0 0 8px rgba(139, 92, 246, 0.6)) drop-shadow(0 0 15px rgba(167, 139, 250, 0.4))', 'important');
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
              // Remove selection styles
              selectedEntityBox.removeAttribute('style');
              
              // Re-apply current object highlight if it was the selected one
              const prevGroup = selectedEntityBox.closest('[id*="entity-"]');
              if (prevGroup) {
                const prevId = prevGroup.getAttribute('id') || '';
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
              }
            }
            
            // Find and highlight the newly selected entity with BLUE
            const allGroups = document.querySelectorAll('[id*="entity-"]');
            let foundBox = null;
            
            for (const group of allGroups) {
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
                // IMPORTANT: Clear ALL existing inline styles first (including pink from current file)
                box.removeAttribute('style');
                
                // Now apply BLUE selection highlight (clean slate)
                box.style.setProperty('fill', '#4a90e2', 'important');
                box.style.setProperty('stroke', '#5da3f5', 'important');
                box.style.setProperty('stroke-width', '3px', 'important');
                box.style.setProperty('filter', 'drop-shadow(0 0 10px rgba(74, 144, 226, 0.7))', 'important');
                
                foundBox = box;
                selectedEntityBox = box;
                console.log('✓ Selected object highlighted (blue):', objectName, '(cleared previous styles first)');
                break;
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
                  
                  // Apply highlight with glow on box ONLY (using setProperty with important to override CSS)
                  entityBox.style.setProperty('fill', '#8b5cf6', 'important');
                  entityBox.style.setProperty('stroke', '#a78bfa', 'important');
                  entityBox.style.setProperty('stroke-width', '3px', 'important');
                  entityBox.style.setProperty('filter', 'drop-shadow(0 0 8px rgba(139, 92, 246, 0.6)) drop-shadow(0 0 15px rgba(167, 139, 250, 0.4))', 'important');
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
        </script>
      </body>
      </html>
    `;
  }
}

