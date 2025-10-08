import { CustomApplication } from '../parser/CustomApplicationParser';
export declare class AppPreviewGenerator {
    /**
     * Generate HTML for the custom app visualizer
     */
    generateHTML(app: CustomApplication, fileName: string): string;
    /**
     * Generate HTML for navigation tabs
     */
    private generateTabsHTML;
    /**
     * Generate HTML for tab contents
     */
    private generateTabContentsHTML;
    /**
     * Generate content for individual tab
     */
    private getTabContentHTML;
}
//# sourceMappingURL=AppPreviewGenerator.d.ts.map