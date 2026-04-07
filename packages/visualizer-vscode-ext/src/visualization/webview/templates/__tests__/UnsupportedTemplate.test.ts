/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { UnsupportedTemplate } from '../UnsupportedTemplate';

describe('UnsupportedTemplate', () => {
  describe('generate', () => {
    it('should show specific filename message when fileName is provided', () => {
      const html = UnsupportedTemplate.generate('MyObject.cls');
      expect(html).toContain('&quot;MyObject.cls&quot; doesn&#039;t support visualization.');
    });

    it('should show generic message when no fileName is provided', () => {
      const html = UnsupportedTemplate.generate();
      expect(html).toContain('The selected file type doesn&#039;t support visualization');
    });

    it('should show generic message when default "this file" is used', () => {
      const html = UnsupportedTemplate.generate('this file');
      expect(html).toContain('The selected file type doesn&#039;t support visualization');
    });

    it('should set title to "Visualization not supported"', () => {
      const html = UnsupportedTemplate.generate();
      expect(html).toContain('Visualization not supported');
    });

    it('should produce valid HTML with doctype', () => {
      const html = UnsupportedTemplate.generate('test.xml');
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<html');
      expect(html).toContain('</html>');
    });

    it('should set containerMaxWidth to 400px', () => {
      const html = UnsupportedTemplate.generate();
      expect(html).toContain('--template-container-max-width: 400px');
    });
  });

  describe('snapshots', () => {
    it('should match snapshot for default (no filename)', () => {
      expect(UnsupportedTemplate.generate()).toMatchSnapshot();
    });

    it('should match snapshot with specific filename', () => {
      expect(UnsupportedTemplate.generate('Account.cls')).toMatchSnapshot();
    });
  });
});
