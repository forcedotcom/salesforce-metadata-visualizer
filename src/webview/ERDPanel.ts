import { DiagramGenerator } from '../preview/DiagramGenerator';
import { SalesforceObject } from '../parser/ObjectParser';

/**
 * ERD Panel - Generates ERD (Entity Relationship Diagram) visualizations
 * This class is responsible for generating ERD-specific HTML content
 * and does not manage the webview panel lifecycle
 */
export class ERDPanel {
  private readonly _diagramGenerator: DiagramGenerator;

  constructor() {
    this._diagramGenerator = new DiagramGenerator();
  }

  /**
   * Generate ERD view HTML for Salesforce objects
   * @param objects All Salesforce objects to visualize
   * @param highlightedObject Optional object name to highlight
   * @returns HTML string for the ERD visualization
   */
  public generateERDView(objects: SalesforceObject[], highlightedObject?: string): string {
    const mermaidCode = this._diagramGenerator.generateMermaidERD(objects, highlightedObject);
    const html = this._diagramGenerator.generateHTML(mermaidCode, objects, highlightedObject);
    return html;
  }
}
