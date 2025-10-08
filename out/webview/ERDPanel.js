"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ERDPanel = void 0;
const DiagramGenerator_1 = require("../preview/DiagramGenerator");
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
//# sourceMappingURL=ERDPanel.js.map