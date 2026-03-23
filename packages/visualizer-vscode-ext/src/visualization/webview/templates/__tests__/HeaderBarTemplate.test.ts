/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { HeaderBarTemplate } from '../HeaderBarTemplate';

describe('HeaderBarTemplate', () => {
  const sampleHtml = `<!DOCTYPE html>
<html lang="en">
<head><title>Test</title></head>
<body><div class="container">Content</div></body>
</html>`;

  describe('wrapContent', () => {
    it('should inject styles into head', () => {
      const result = HeaderBarTemplate.wrapContent(sampleHtml, { fileName: 'test.xml' });
      expect(result).toContain('<style>');
      expect(result).toContain('.viz-header');
      expect(result).toContain('</head>');
    });

    it('should display the fileName in the header', () => {
      const result = HeaderBarTemplate.wrapContent(sampleHtml, {
        fileName: 'Account.object-meta.xml',
      });
      expect(result).toContain('Account.object-meta.xml');
      expect(result).toContain('viz-filename');
    });

    it('should wrap body content with viz-wrapper and viz-content divs', () => {
      const result = HeaderBarTemplate.wrapContent(sampleHtml, { fileName: 'test.xml' });
      expect(result).toContain('class="viz-wrapper"');
      expect(result).toContain('class="viz-content"');
      expect(result).toContain('</div></div></body>');
    });

    it('should inject settings button script before </body>', () => {
      const result = HeaderBarTemplate.wrapContent(sampleHtml, { fileName: 'test.xml' });
      expect(result).toContain('<script>');
      expect(result).toContain('openVizSettings');
    });

    it('should include settings gear button', () => {
      const result = HeaderBarTemplate.wrapContent(sampleHtml, { fileName: 'test.xml' });
      expect(result).toContain('viz-settings-btn');
      expect(result).toContain('Open Salesforce Metadata Visualizer Settings');
    });

    it('should escape HTML in fileName', () => {
      const result = HeaderBarTemplate.wrapContent(sampleHtml, {
        fileName: '<script>xss</script>',
      });
      expect(result).toContain('&lt;script&gt;xss&lt;/script&gt;');
      expect(result).not.toContain('class="viz-filename" title="<script>');
    });

    it('should handle HTML without head/body tags', () => {
      const simpleHtml = '<div>Simple content</div>';
      const result = HeaderBarTemplate.wrapContent(simpleHtml, { fileName: 'test.xml' });
      // Styles should be prepended, script appended
      expect(result).toContain('<style>');
      expect(result).toContain('openVizSettings');
      expect(result).toContain('Simple content');
    });
  });

  describe('getHeaderBarFragment', () => {
    it('should return headerHtml with viz-wrapper and viz-content opening tags', () => {
      const fragment = HeaderBarTemplate.getHeaderBarFragment({ fileName: 'test.xml' });
      expect(fragment.headerHtml).toContain('class="viz-wrapper"');
      expect(fragment.headerHtml).toContain('class="viz-content"');
      expect(fragment.headerHtml).toContain('viz-header');
    });

    it('should return styles containing header CSS', () => {
      const fragment = HeaderBarTemplate.getHeaderBarFragment({ fileName: 'test.xml' });
      expect(fragment.styles).toContain('<style>');
      expect(fragment.styles).toContain('.viz-header');
    });

    it('should return script containing openVizSettings', () => {
      const fragment = HeaderBarTemplate.getHeaderBarFragment({ fileName: 'test.xml' });
      expect(fragment.script).toContain('<script>');
      expect(fragment.script).toContain('openVizSettings');
    });

    it('should include fileName in the headerHtml', () => {
      const fragment = HeaderBarTemplate.getHeaderBarFragment({ fileName: 'MyFile.xml' });
      expect(fragment.headerHtml).toContain('MyFile.xml');
    });
  });
});
