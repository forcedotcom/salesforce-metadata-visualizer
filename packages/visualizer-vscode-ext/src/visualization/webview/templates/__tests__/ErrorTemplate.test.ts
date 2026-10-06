/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ErrorCategory, PluginError } from '@salesforce/metadata-core-sdk';
import { ErrorTemplate } from '../ErrorTemplate';

describe('ErrorTemplate', () => {
  const fullError: PluginError = {
    category: ErrorCategory.Parsing,
    message: 'Invalid XML at line 5',
    stackTrace: 'Error: Invalid XML\n  at Parser.parse (parser.ts:42)',
    filePath: '/src/objects/Account.object-meta.xml',
  };

  describe('generate with full error', () => {
    it('should produce HTML containing the error category heading', () => {
      const html = ErrorTemplate.generate(fullError);
      expect(html).toContain('Parsing Error');
    });

    it('should display the escaped error message', () => {
      const html = ErrorTemplate.generate(fullError);
      expect(html).toContain('Invalid XML at line 5');
    });

    it('should display the file name from filePath', () => {
      const html = ErrorTemplate.generate(fullError);
      expect(html).toContain('Account.object-meta.xml');
    });

    it('should include stack trace section when stackTrace is present', () => {
      const html = ErrorTemplate.generate(fullError);
      expect(html).toContain('Stack Trace');
      expect(html).toContain('Error: Invalid XML');
    });

    it('should include Copy Error button when stackTrace exists', () => {
      const html = ErrorTemplate.generate(fullError);
      expect(html).toContain('Copy Error');
      expect(html).toContain('copyError');
    });

    it('should always include Retry button', () => {
      const html = ErrorTemplate.generate(fullError);
      expect(html).toContain('Retry');
      expect(html).toContain('retryVisualization');
    });

    it('renders the allowlisted Close action only when requested', () => {
      const withoutClose = ErrorTemplate.generate(fullError);
      const withClose = ErrorTemplate.generate(fullError, {
        showRetry: false,
        showFile: false,
        showClose: true,
      });

      expect(withoutClose).not.toContain('data-action="closeVisualizer"');
      expect(withClose).toContain('Close');
      expect(withClose).toContain('data-action="closeVisualizer"');
      expect(withClose).not.toContain('data-action="retryVisualization"');
    });
  });

  describe('generate with null error', () => {
    it('should produce empty state with No Errors heading', () => {
      const html = ErrorTemplate.generate(null);
      expect(html).toContain('No Errors');
    });

    it('should show smooth-running message', () => {
      const html = ErrorTemplate.generate(null);
      expect(html).toContain('All visualizations are running smoothly.');
    });

    it('should not contain error-item or stack trace', () => {
      const html = ErrorTemplate.generate(null);
      expect(html).not.toContain('error-item');
      expect(html).not.toContain('Stack Trace');
    });
  });

  describe('generate without stackTrace', () => {
    const errorNoStack: PluginError = {
      category: ErrorCategory.Validation,
      message: 'Missing required field',
      filePath: '/src/fields/Name.field-meta.xml',
    };

    it('should not include stack trace section', () => {
      const html = ErrorTemplate.generate(errorNoStack);
      expect(html).not.toContain('Stack Trace');
    });

    it('should not include Copy Error button', () => {
      const html = ErrorTemplate.generate(errorNoStack);
      expect(html).not.toContain('Copy Error');
    });

    it('should still include Retry button', () => {
      const html = ErrorTemplate.generate(errorNoStack);
      expect(html).toContain('Retry');
    });
  });

  describe('HTML escaping', () => {
    it('should escape special characters in error message', () => {
      const error: PluginError = {
        category: ErrorCategory.Parsing,
        message: '<script>alert("xss")</script>',
        filePath: '/test.xml',
      };
      const html = ErrorTemplate.generate(error);
      expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
      expect(html).not.toContain('<script>alert("xss")</script>');
    });

    it('should escape special characters in stackTrace', () => {
      const error: PluginError = {
        category: ErrorCategory.Parsing,
        message: 'test error',
        stackTrace: 'at <anonymous>',
        filePath: '/test.xml',
      };
      const html = ErrorTemplate.generate(error);
      expect(html).toContain('at &lt;anonymous&gt;');
    });
  });

  describe('getDisplayFileName logic', () => {
    it('should show "Unknown" when filePath is undefined', () => {
      const error: PluginError = {
        category: ErrorCategory.Network,
        message: 'Connection failed',
      };
      const html = ErrorTemplate.generate(error);
      expect(html).toContain('Unknown');
    });

    it('should extract basename from full file path', () => {
      const html = ErrorTemplate.generate(fullError);
      expect(html).toContain('Account.object-meta.xml');
    });
  });

  describe('snapshots', () => {
    it('should match snapshot for full error with stack trace', () => {
      expect(ErrorTemplate.generate(fullError)).toMatchSnapshot();
    });

    it('should match snapshot for null error (empty state)', () => {
      expect(ErrorTemplate.generate(null)).toMatchSnapshot();
    });

    it('should match snapshot for error without stack trace', () => {
      const error: PluginError = {
        category: ErrorCategory.Validation,
        message: 'Missing required field',
        filePath: '/src/fields/Name.field-meta.xml',
      };
      expect(ErrorTemplate.generate(error)).toMatchSnapshot();
    });
  });
});
