/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { BaseTemplate, TemplateConfig } from '../BaseTemplate';

describe('BaseTemplate', () => {
  const minimalConfig: TemplateConfig = {
    title: 'Test Title',
    illustration: { type: 'none', content: '' },
    heading: { text: 'Test Heading' },
    content: { type: 'simple' },
  };

  describe('generate', () => {
    it('should produce HTML with doctype, head, and body', () => {
      const html = BaseTemplate.generate(minimalConfig);
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<head>');
      expect(html).toContain('</head>');
      expect(html).toContain('<body>');
      expect(html).toContain('</body>');
      expect(html).toContain('</html>');
    });

    it('should include the escaped title in the head', () => {
      const config: TemplateConfig = {
        ...minimalConfig,
        title: '<script>alert("xss")</script>',
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('<title>&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;</title>');
      expect(html).not.toContain('<title><script>');
    });

    it('should use default containerMaxWidth of 640px', () => {
      const html = BaseTemplate.generate(minimalConfig);
      expect(html).toContain('--template-container-max-width: 640px');
    });

    it('should use custom containerMaxWidth when provided', () => {
      const config: TemplateConfig = { ...minimalConfig, containerMaxWidth: '400px' };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('--template-container-max-width: 400px');
    });
  });

  describe('illustration types', () => {
    it('should render nothing for type none', () => {
      const html = BaseTemplate.generate(minimalConfig);
      expect(html).not.toContain('illustration-container');
    });

    it('should render spinner for type spinner', () => {
      const config: TemplateConfig = {
        ...minimalConfig,
        illustration: { type: 'spinner', content: '' },
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('class="spinner"');
      expect(html).toContain('aria-label="Loading"');
    });

    it('should render svg content for type svg', () => {
      const svgContent = '<svg><circle r="10"/></svg>';
      const config: TemplateConfig = {
        ...minimalConfig,
        illustration: { type: 'svg', content: svgContent },
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('illustration-container');
      expect(html).toContain(svgContent);
    });
  });

  describe('heading', () => {
    it('should render heading text escaped', () => {
      const config: TemplateConfig = {
        ...minimalConfig,
        heading: { text: 'Hello <World>' },
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('<span>Hello &lt;World&gt;</span>');
    });

    it('should render heading with icon when provided', () => {
      const config: TemplateConfig = {
        ...minimalConfig,
        heading: { text: 'Error', icon: '<svg class="err-icon"/>' },
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('<svg class="err-icon"/>');
    });

    it('should use default className "title" when not specified', () => {
      const html = BaseTemplate.generate(minimalConfig);
      expect(html).toContain('class="title"');
    });

    it('should use custom className when specified', () => {
      const config: TemplateConfig = {
        ...minimalConfig,
        heading: { text: 'Test', className: 'title error-title' },
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('class="title error-title"');
    });

    it('should apply color style when provided', () => {
      const config: TemplateConfig = {
        ...minimalConfig,
        heading: { text: 'Test', color: 'red' },
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('color: red;');
    });
  });

  describe('content', () => {
    it('should render simple message when provided', () => {
      const config: TemplateConfig = {
        ...minimalConfig,
        content: { type: 'simple', message: 'Hello world' },
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('class="subtitle"');
      expect(html).toContain('Hello world');
    });

    it('should render nothing for simple type without message', () => {
      const html = BaseTemplate.generate(minimalConfig);
      expect(html).not.toContain('class="subtitle"');
    });

    it('should render customHtml directly for structured content', () => {
      const customHtml = '<div class="custom">Custom content</div>';
      const config: TemplateConfig = {
        ...minimalConfig,
        content: { type: 'structured', customHtml },
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain(customHtml);
    });
  });

  describe('actions', () => {
    it('should not render actions section when no actions provided', () => {
      const html = BaseTemplate.generate(minimalConfig);
      expect(html).not.toContain('class="actions"');
    });

    it('should render action buttons with label, type, and onClick', () => {
      const config: TemplateConfig = {
        ...minimalConfig,
        actions: [{ label: 'Retry', type: 'primary', onClick: 'retryVisualization' }],
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('class="actions"');
      expect(html).toContain('btn-primary');
      expect(html).toContain('data-action="retryVisualization"');
      expect(html).toContain('Retry');
    });

    it('should render action icon when provided', () => {
      const config: TemplateConfig = {
        ...minimalConfig,
        actions: [
          {
            label: 'Copy',
            icon: '<svg class="copy-icon"/>',
            type: 'secondary',
            onClick: 'copyError',
          },
        ],
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('<svg class="copy-icon"/>');
    });

    it('should use ariaLabel when provided, label otherwise', () => {
      const config: TemplateConfig = {
        ...minimalConfig,
        actions: [
          {
            label: 'Retry',
            type: 'primary',
            onClick: 'retryVisualization',
            ariaLabel: 'Retry visualization',
          },
        ],
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('aria-label="Retry visualization"');
    });
  });

  describe('scripts', () => {
    it('should include scripts in a script tag when provided', () => {
      const config: TemplateConfig = {
        ...minimalConfig,
        scripts: 'console.log("test");',
      };
      const html = BaseTemplate.generate(config);
      expect(html).toContain('<script>console.log("test");</script>');
    });

    it('should not include script tag when no scripts provided', () => {
      const html = BaseTemplate.generate(minimalConfig);
      expect(html).not.toContain('<script>');
    });
  });

  describe('snapshots', () => {
    it('should match snapshot for minimal config', () => {
      expect(BaseTemplate.generate(minimalConfig)).toMatchSnapshot();
    });

    it('should match snapshot with all features enabled', () => {
      const fullConfig: TemplateConfig = {
        title: 'Full Test',
        illustration: { type: 'spinner', content: '' },
        heading: { text: 'Heading', icon: '<svg/>', className: 'title custom', color: 'red' },
        content: { type: 'simple', message: 'A message' },
        actions: [
          { label: 'Primary', type: 'primary', onClick: 'retryVisualization' },
          {
            label: 'Secondary',
            type: 'secondary',
            onClick: 'copyError',
            ariaLabel: 'Other action',
          },
        ],
        scripts: 'init();',
        containerMaxWidth: '800px',
      };
      expect(BaseTemplate.generate(fullConfig)).toMatchSnapshot();
    });
  });
});
