import { SalesforceFlow, FlowElement, FlowRule } from '../parser/FlowParser';

export class FlowDiagramGenerator {
    /**
     * Generate Mermaid flowchart diagram
     */
    generateMermaidDiagram(flow: SalesforceFlow): string {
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
            } else if (element.connector) {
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
    generateHTML(flow: SalesforceFlow, flowFileName: string): string {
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
            background: linear-gradient(135deg, #0f172a 0%, #1e293b 30%, #334155 60%, #1e293b 100%);
            color: #e0e0e0;
            display: flex;
            flex-direction: column;
            position: relative;
            overflow: hidden;
        }

        body::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background-image: 
                radial-gradient(circle at 20% 20%, rgba(34, 211, 238, 0.08) 0%, transparent 50%),
                radial-gradient(circle at 80% 80%, rgba(139, 92, 246, 0.08) 0%, transparent 50%),
                radial-gradient(circle at 50% 50%, rgba(6, 182, 212, 0.05) 0%, transparent 50%);
            pointer-events: none;
            z-index: 0;
        }

        body::after {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background-image: 
                repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.02) 0px, transparent 1px, transparent 40px, rgba(255, 255, 255, 0.02) 41px),
                repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.02) 0px, transparent 1px, transparent 40px, rgba(255, 255, 255, 0.02) 41px);
            pointer-events: none;
            z-index: 0;
        }
        
        #main-container {
            width: 100vw;
            height: 100vh;
            flex: 1;
            position: relative;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            z-index: 1;
        }
        
        #flow-header {
            display: flex;
            flex-direction: column;
            gap: 8px;
            padding: 12px 20px;
            background: linear-gradient(135deg, rgba(15, 23, 42, 0.95) 0%, rgba(30, 41, 59, 0.95) 100%);
            border-bottom: 2px solid transparent;
            border-image: linear-gradient(90deg, transparent, rgba(34, 211, 238, 0.5), rgba(139, 92, 246, 0.5), transparent) 1;
            box-shadow: 0 4px 24px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.05);
            z-index: 10;
            flex-shrink: 0;
            backdrop-filter: blur(20px) saturate(180%);
            position: relative;
        }

        #flow-header::before {
            content: '';
            position: absolute;
            bottom: -2px;
            left: 0;
            right: 0;
            height: 2px;
            background: linear-gradient(90deg, transparent, rgba(34, 211, 238, 0.3), rgba(139, 92, 246, 0.3), transparent);
            animation: shimmerLine 3s infinite;
        }

        @keyframes shimmerLine {
            0%, 100% { opacity: 0.3; }
            50% { opacity: 0.8; }
        }
        
        .interaction-hint {
            display: none;
        }
        
        @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.6; }
        }
        
        #flow-header h1 {
            font-size: 16px;
            font-weight: 700;
            margin: 0;
            display: flex;
            align-items: center;
            gap: 10px;
            color: #f1f5f9;
            letter-spacing: -0.3px;
            text-shadow: 0 1px 4px rgba(34, 211, 238, 0.3);
        }
        
        .flow-icon {
            width: 32px;
            height: 32px;
            background: linear-gradient(135deg, #22d3ee 0%, #06b6d4 50%, #0891b2 100%);
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 16px;
            box-shadow: 0 2px 8px rgba(34, 211, 238, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.3);
            position: relative;
            overflow: hidden;
        }

        .flow-icon::before {
            content: '';
            position: absolute;
            top: -50%;
            left: -50%;
            width: 200%;
            height: 200%;
            background: linear-gradient(45deg, transparent, rgba(255, 255, 255, 0.2), transparent);
            transform: rotate(45deg);
            animation: iconShine 3s infinite;
        }

        @keyframes iconShine {
            0% { transform: translateX(-100%) translateY(-100%) rotate(45deg); }
            100% { transform: translateX(100%) translateY(100%) rotate(45deg); }
        }
        
        .metadata {
            display: flex;
            gap: 12px;
            flex-wrap: wrap;
            margin-top: 6px;
        }
        
        .metadata-item {
            display: flex;
            flex-direction: column;
            gap: 2px;
            padding: 5px 10px;
            background: linear-gradient(135deg, rgba(51, 65, 85, 0.4) 0%, rgba(30, 41, 59, 0.4) 100%);
            border: 1px solid rgba(148, 163, 184, 0.15);
            border-radius: 6px;
            backdrop-filter: blur(10px);
            transition: all 0.3s ease;
        }

        .metadata-item:hover {
            background: linear-gradient(135deg, rgba(51, 65, 85, 0.6) 0%, rgba(30, 41, 59, 0.6) 100%);
            border-color: rgba(34, 211, 238, 0.3);
            transform: translateY(-1px);
        }
        
        .metadata-label {
            font-size: 9px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.8px;
            color: #94a3b8;
        }
        
        .metadata-value {
            font-size: 12px;
            font-weight: 700;
            color: #f1f5f9;
            text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
        }
        
        .status-badge {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 4px 10px;
            border-radius: 12px;
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.4px;
            text-transform: uppercase;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.2);
            transition: all 0.3s ease;
        }

        .status-badge:hover {
            transform: translateY(-1px);
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
        }
        
        .status-active {
            background: linear-gradient(135deg, rgba(16, 185, 129, 0.25) 0%, rgba(5, 150, 105, 0.25) 100%);
            color: #6ee7b7;
            border: 1.5px solid rgba(16, 185, 129, 0.5);
        }
        
        .status-draft {
            background: linear-gradient(135deg, rgba(245, 158, 11, 0.25) 0%, rgba(217, 119, 6, 0.25) 100%);
            color: #fcd34d;
            border: 1.5px solid rgba(245, 158, 11, 0.5);
        }
        
        #diagram-container {
            flex: 1;
            overflow: hidden;
            width: 100%;
            display: flex;
            justify-content: center;
            align-items: flex-start;
            padding: 50px;
            transition: width 0.3s ease;
            position: relative;
            cursor: grab;
            background: radial-gradient(circle at center, rgba(34, 211, 238, 0.03) 0%, transparent 70%);
        }

        #diagram-container::before {
            content: '';
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 80%;
            height: 80%;
            background: radial-gradient(circle, rgba(6, 182, 212, 0.05) 0%, transparent 70%);
            border-radius: 50%;
            pointer-events: none;
        }
        
        #diagram-container.panning {
            cursor: grabbing;
        }

        #diagram-container.with-panel {
            width: calc(100% - 480px);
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
            filter: drop-shadow(0 4px 12px rgba(0, 0, 0, 0.4)) drop-shadow(0 2px 4px rgba(34, 211, 238, 0.1));
            transition: filter 0.3s ease;
            stroke-width: 2px;
        }
        
        .mermaid .node:hover rect,
        .mermaid .node:hover circle,
        .mermaid .node:hover ellipse,
        .mermaid .node:hover polygon,
        .mermaid .node:hover path {
            filter: drop-shadow(0 6px 20px rgba(34, 211, 238, 0.4)) drop-shadow(0 3px 10px rgba(0, 0, 0, 0.5));
        }
        
        /* Ensure proper padding inside nodes */
        .mermaid .nodeLabel {
            padding: 20px 28px !important;
            font-weight: 600 !important;
            letter-spacing: 0.3px !important;
        }
        
        .mermaid .edgeLabel {
            background: linear-gradient(135deg, rgba(15, 23, 42, 0.95) 0%, rgba(30, 41, 59, 0.95) 100%) !important;
            color: #f1f5f9 !important;
            padding: 6px 12px !important;
            border-radius: 8px !important;
            font-weight: 700 !important;
            font-size: 11px !important;
            border: 2px solid rgba(34, 211, 238, 0.4) !important;
            backdrop-filter: blur(10px) !important;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3) !important;
            letter-spacing: 0.5px !important;
        }
        
        .mermaid .flowchart-link,
        .mermaid path.path {
            stroke-width: 2.5px;
            stroke: #22d3ee;
            filter: drop-shadow(0 2px 4px rgba(34, 211, 238, 0.3));
        }
        
        /* Zoom Controls */
        #zoom-controls {
            position: fixed;
            top: 50%;
            right: 24px;
            transform: translateY(-50%);
            display: flex;
            flex-direction: column;
            gap: 10px;
            z-index: 1000;
        }
        
        .zoom-btn {
            width: 48px;
            height: 48px;
            background: linear-gradient(135deg, rgba(15, 23, 42, 0.95) 0%, rgba(30, 41, 59, 0.95) 100%);
            border: 2px solid rgba(34, 211, 238, 0.4);
            border-radius: 12px;
            color: #f1f5f9;
            font-size: 22px;
            font-weight: 700;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            backdrop-filter: blur(20px) saturate(180%);
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.1);
        }
        
        .zoom-btn:hover {
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.3) 0%, rgba(6, 182, 212, 0.3) 100%);
            border-color: rgba(34, 211, 238, 0.8);
            transform: translateY(-2px) scale(1.05);
            box-shadow: 0 6px 24px rgba(34, 211, 238, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.2);
        }
        
        .zoom-btn:active {
            transform: translateY(0) scale(0.98);
        }
        
        .zoom-level {
            width: 48px;
            height: 36px;
            background: linear-gradient(135deg, rgba(15, 23, 42, 0.95) 0%, rgba(30, 41, 59, 0.95) 100%);
            border: 2px solid rgba(34, 211, 238, 0.4);
            border-radius: 10px;
            color: #67e8f9;
            font-size: 12px;
            font-weight: 800;
            display: flex;
            align-items: center;
            justify-content: center;
            backdrop-filter: blur(20px) saturate(180%);
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.1);
            text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
        }
        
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
            display: flex;
            gap: 20px;
            flex-wrap: wrap;
            justify-content: center;
            align-items: center;
        }
        
        .legend-item {
            display: flex;
            align-items: center;
            gap: 10px;
            font-size: 13px;
            color: #b0b0b0;
        }
        
        .legend-icon {
            width: 40px;
            height: 20px;
            border-radius: 4px;
            border: 2px solid;
        }
        
        .legend-start {
            background: rgba(16, 185, 129, 0.2);
            border-color: #10b981;
        }
        
        .legend-screen {
            background: rgba(59, 130, 246, 0.2);
            border-color: #3b82f6;
        }
        
        .legend-decision {
            background: rgba(245, 158, 11, 0.2);
            border-color: #f59e0b;
        }
        
        .legend-record {
            background: rgba(139, 92, 246, 0.2);
            border-color: #8b5cf6;
        }
        
        .legend-assignment {
            background: rgba(6, 182, 212, 0.2);
            border-color: #06b6d4;
        }
        
        /* Details Panel */
        #details-panel {
            position: fixed;
            top: 0;
            right: -480px;
            width: 480px;
            height: 100vh;
            background: linear-gradient(165deg, rgba(26, 26, 46, 0.98) 0%, rgba(15, 23, 42, 0.98) 100%);
            backdrop-filter: blur(30px) saturate(180%);
            border-left: 2px solid transparent;
            border-image: linear-gradient(180deg, rgba(34, 211, 238, 0.5), rgba(139, 92, 246, 0.5)) 1;
            overflow-y: auto;
            transition: right 0.4s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.4s ease;
            padding: 0;
            opacity: 0;
            z-index: 50;
            box-shadow: -8px 0 32px rgba(0, 0, 0, 0.6), inset 1px 0 1px rgba(255, 255, 255, 0.05);
        }

        #details-panel.open {
            right: 0;
            padding: 28px;
            opacity: 1;
        }

        #details-panel .close-button {
            position: sticky;
            top: 0;
            float: right;
            background: linear-gradient(135deg, rgba(239, 68, 68, 0.15) 0%, rgba(220, 38, 38, 0.15) 100%);
            border: 2px solid rgba(239, 68, 68, 0.5);
            color: #fca5a5;
            padding: 8px 18px;
            border-radius: 8px;
            cursor: pointer;
            font-size: 13px;
            font-weight: 700;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            margin-bottom: 24px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            box-shadow: 0 4px 12px rgba(239, 68, 68, 0.2);
        }

        #details-panel .close-button:hover {
            background: linear-gradient(135deg, rgba(239, 68, 68, 0.3) 0%, rgba(220, 38, 38, 0.3) 100%);
            border-color: rgba(239, 68, 68, 0.8);
            color: #fee2e2;
            transform: translateY(-2px);
            box-shadow: 0 6px 20px rgba(239, 68, 68, 0.4);
        }

        #details-panel h2 {
            color: #67e8f9;
            font-size: 22px;
            font-weight: 700;
            margin-bottom: 20px;
            padding: 16px 20px;
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.08) 0%, rgba(6, 182, 212, 0.08) 100%);
            border: 1px solid rgba(34, 211, 238, 0.2);
            border-radius: 12px;
            clear: both;
            position: relative;
            overflow: hidden;
            text-shadow: 0 2px 8px rgba(34, 211, 238, 0.3);
            box-shadow: 0 4px 16px rgba(34, 211, 238, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.05);
        }

        #details-panel h2::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            height: 3px;
            background: linear-gradient(90deg, transparent, #22d3ee, transparent);
            opacity: 0.6;
        }

        #details-panel .element-type-badge {
            display: inline-block;
            padding: 5px 12px;
            border-radius: 8px;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.8px;
            margin-left: 10px;
            background: linear-gradient(135deg, rgba(139, 92, 246, 0.2) 0%, rgba(124, 58, 237, 0.2) 100%);
            border: 1px solid rgba(139, 92, 246, 0.4);
            color: #c4b5fd;
            box-shadow: 0 2px 8px rgba(139, 92, 246, 0.2);
        }

        #details-panel .detail-section {
            margin-bottom: 24px;
            background: linear-gradient(135deg, rgba(30, 41, 59, 0.5) 0%, rgba(15, 23, 42, 0.5) 100%);
            padding: 16px;
            border-radius: 12px;
            border: 1px solid rgba(148, 163, 184, 0.1);
            backdrop-filter: blur(10px);
        }

        #details-panel .detail-label {
            color: #94a3b8;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 1px;
            margin-bottom: 10px;
            display: flex;
            align-items: center;
            gap: 8px;
        }

        #details-panel .detail-label::before {
            content: '▪';
            color: #22d3ee;
            font-size: 16px;
        }

        #details-panel .detail-value {
            color: #e2e8f0;
            font-size: 14px;
            line-height: 1.7;
            background: linear-gradient(135deg, rgba(34, 211, 238, 0.08) 0%, rgba(6, 182, 212, 0.08) 100%);
            padding: 12px 16px;
            border-radius: 8px;
            border: 1px solid rgba(34, 211, 238, 0.25);
            word-wrap: break-word;
            box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.1);
        }

        #details-panel .field-item {
            position: relative;
            background: linear-gradient(135deg, rgba(59, 130, 246, 0.12) 0%, rgba(37, 99, 235, 0.12) 100%);
            padding: 14px;
            border-radius: 10px;
            margin-bottom: 12px;
            border: 1px solid rgba(59, 130, 246, 0.3);
            transition: all 0.3s ease;
            backdrop-filter: blur(10px);
        }

        #details-panel .field-item::before {
            content: '';
            position: absolute;
            left: 0;
            top: 0;
            bottom: 0;
            width: 3px;
            background: linear-gradient(180deg, #60a5fa 0%, #3b82f6 100%);
            border-radius: 10px 0 0 10px;
        }

        #details-panel .field-item:hover {
            background: linear-gradient(135deg, rgba(59, 130, 246, 0.2) 0%, rgba(37, 99, 235, 0.2) 100%);
            border-color: rgba(59, 130, 246, 0.5);
            transform: translateX(4px);
            box-shadow: 0 4px 12px rgba(59, 130, 246, 0.2);
        }

        #details-panel .field-name {
            color: #93c5fd;
            font-weight: 700;
            font-size: 14px;
            margin-bottom: 6px;
            text-shadow: 0 1px 2px rgba(59, 130, 246, 0.3);
        }

        #details-panel .field-type {
            color: #cbd5e1;
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            opacity: 0.8;
        }

        #details-panel .condition-item {
            position: relative;
            background: linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(217, 119, 6, 0.12) 100%);
            padding: 14px;
            border-radius: 10px;
            margin-bottom: 12px;
            border: 1px solid rgba(245, 158, 11, 0.3);
            transition: all 0.3s ease;
            backdrop-filter: blur(10px);
        }

        #details-panel .condition-item::before {
            content: '';
            position: absolute;
            left: 0;
            top: 0;
            bottom: 0;
            width: 3px;
            background: linear-gradient(180deg, #fbbf24 0%, #f59e0b 100%);
            border-radius: 10px 0 0 10px;
        }

        #details-panel .condition-item:hover {
            background: linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(217, 119, 6, 0.2) 100%);
            border-color: rgba(245, 158, 11, 0.5);
            transform: translateX(4px);
            box-shadow: 0 4px 12px rgba(245, 158, 11, 0.2);
        }

        #details-panel .rule-item {
            position: relative;
            background: linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(5, 150, 105, 0.12) 100%);
            padding: 14px;
            border-radius: 10px;
            margin-bottom: 12px;
            border: 1px solid rgba(16, 185, 129, 0.3);
            transition: all 0.3s ease;
            backdrop-filter: blur(10px);
        }

        #details-panel .rule-item::before {
            content: '';
            position: absolute;
            left: 0;
            top: 0;
            bottom: 0;
            width: 3px;
            background: linear-gradient(180deg, #10b981 0%, #059669 100%);
            border-radius: 10px 0 0 10px;
        }

        #details-panel .rule-item:hover {
            background: linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(5, 150, 105, 0.2) 100%);
            border-color: rgba(16, 185, 129, 0.5);
            transform: translateX(4px);
            box-shadow: 0 4px 12px rgba(16, 185, 129, 0.2);
        }

        #details-panel .rule-label {
            color: #6ee7b7;
            font-weight: 700;
            font-size: 14px;
            margin-bottom: 8px;
            text-shadow: 0 1px 2px rgba(16, 185, 129, 0.3);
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
            background: rgba(34, 211, 238, 0.15);
            padding: 6px 12px;
            border-radius: 6px;
            border: 1px solid rgba(34, 211, 238, 0.3);
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        
        .stat-value {
            font-size: 16px;
            font-weight: 700;
            color: #22d3ee;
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
    private sanitizeId(id: string): string {
        return id.replace(/[^a-zA-Z0-9_]/g, '_');
    }

    /**
     * Escape labels for Mermaid
     */
    private escapeLabel(label: string): string {
        return label.replace(/"/g, '&quot;');
    }

    /**
     * Escape HTML
     */
    private escapeHtml(text: string): string {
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
    private countElementsByType(flow: SalesforceFlow, type: string): number {
        return flow.elements.filter(e => e.type === type).length;
    }

    /**
     * Count record operations
     */
    private countRecordOperations(flow: SalesforceFlow): number {
        return flow.elements.filter(e => 
            e.type === 'recordCreate' || 
            e.type === 'recordUpdate' || 
            e.type === 'recordLookup'
        ).length;
    }
}

