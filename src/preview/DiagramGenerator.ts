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
   * Sanitize object names for Mermaid (remove special characters)
   */
  private sanitizeForMermaid(name: string): string {
    // Replace __c with underscore, and remove other special chars
    return name.replace(/__c$/, '').replace(/[^a-zA-Z0-9_]/g, '_');
  }

  /**
   * Generate HTML with Mermaid diagram and styling for highlighted object
   */
  public generateHTML(mermaidCode: string, highlightedObject?: string): string {
    const sanitizedHighlight = highlightedObject ? this.sanitizeForMermaid(highlightedObject) : '';
    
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

          body {
            margin: 0;
            padding: 0;
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
            color: #e0e0e0;
            font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            overflow: auto;
            min-height: 100vh;
          }

          #diagram-container {
            width: 100%;
            height: calc(100vh - 80px);
            display: flex;
            justify-content: center;
            align-items: center;
            padding: 10px;
            overflow: hidden;
          }

          .mermaid {
            background: rgba(255, 255, 255, 0.03);
            backdrop-filter: blur(20px);
            padding: 20px;
            border-radius: 12px;
            border: 1px solid rgba(255, 255, 255, 0.1);
            box-shadow: 0 4px 16px 0 rgba(0, 0, 0, 0.4),
                        inset 0 1px 0 rgba(255, 255, 255, 0.1);
            max-width: 95%;
            max-height: 100%;
            overflow: auto;
          }

          /* Enhanced Mermaid Diagram Styling */
          .er.entityBox {
            fill: #2d3748 !important;
            stroke: #4a5568 !important;
            stroke-width: 2px !important;
            filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.3));
            transition: all 0.3s ease;
          }

          .er.entityBox:hover {
            fill: #3d4758 !important;
            stroke: #5a6678 !important;
            filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.4));
          }

          .er.entityLabel, text, tspan {
            fill: #e0e0e0 !important;
            font-size: 16px !important;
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
              filter: drop-shadow(0 0 8px rgba(245, 87, 108, 0.6)) 
                      drop-shadow(0 0 15px rgba(240, 147, 251, 0.4));
            }
            50% {
              filter: drop-shadow(0 0 12px rgba(245, 87, 108, 0.8)) 
                      drop-shadow(0 0 20px rgba(240, 147, 251, 0.5));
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
            margin: 10px;
            padding: 10px 15px;
            background: rgba(255, 255, 255, 0.05);
            backdrop-filter: blur(10px);
            border-radius: 8px;
            border: 1px solid rgba(255, 255, 255, 0.1);
            display: flex;
            justify-content: center;
            gap: 20px;
            flex-wrap: wrap;
            position: fixed;
            bottom: 0;
            left: 0;
            right: 0;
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

          .legend-box.highlighted {
            border: 2px solid #f5576c;
            background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
            box-shadow: 0 0 10px rgba(245, 87, 108, 0.6);
          }
        </style>
      </head>
      <body>
        <div id="diagram-container">
          <div class="mermaid">
${mermaidCode}
          </div>
        </div>

        <div id="legend">
          <div class="legend-item">
            <div class="legend-line"></div>
            <span>Relationship</span>
          </div>
          <div class="legend-item">
            <div class="legend-box"></div>
            <span>Object</span>
          </div>
          ${highlightedObject ? `
          <div class="legend-item">
            <div class="legend-box highlighted"></div>
            <span>Current Object</span>
          </div>
          ` : ''}
        </div>

        <script>
          const highlightedObject = '${sanitizedHighlight}';
          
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
              fontSize: '16px',
              fontFamily: 'Segoe UI, -apple-system, BlinkMacSystemFont, Roboto, sans-serif'
            },
            er: {
              fontSize: 16,
              useMaxWidth: false
            }
          });

          // Apply highlighting after Mermaid renders
          setTimeout(() => {
            if (highlightedObject) {
              console.log('=== Highlighting object:', highlightedObject);
              
              // Find all entity boxes
              const entities = document.querySelectorAll('.er.entityBox, [id*="entity-"]');
              
              console.log('Found', entities.length, 'entities');
              
              // Only highlight the box, don't touch text at all - CSS handles text
              entities.forEach(entity => {
                const id = entity.getAttribute('id') || '';
                console.log('Entity ID:', id);
                
                // Check if this entity matches the highlighted object
                if (id.toLowerCase().includes(highlightedObject.toLowerCase())) {
                  console.log('✓ Found matching entity!', id);
                  
                  // Apply highlight with glow on box ONLY
                  entity.style.fill = '#e74c5c';
                  entity.style.stroke = '#f5576c';
                  entity.style.strokeWidth = '3px';
                  entity.style.filter = 'drop-shadow(0 0 8px rgba(245, 87, 108, 0.6)) drop-shadow(0 0 15px rgba(240, 147, 251, 0.4))';
                  entity.style.animation = 'glow 3s ease-in-out infinite';
                }
              });
            }
          }, 1000);
        </script>
      </body>
      </html>
    `;
  }
}

