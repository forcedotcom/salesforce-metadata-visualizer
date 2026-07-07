/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { UnsavedChangesTemplate } from '../UnsavedChangesTemplate';

describe('UnsavedChangesTemplate', () => {
  describe('generate', () => {
    it('should produce valid HTML with doctype', () => {
      const html = UnsavedChangesTemplate.generate();
      expect(html).toContain('<!DOCTYPE html>');
    });

    it('should set title to Unsaved Changes', () => {
      const html = UnsavedChangesTemplate.generate();
      expect(html).toContain('<title>Unsaved Changes</title>');
    });

    it('should include heading text', () => {
      const html = UnsavedChangesTemplate.generate();
      expect(html).toContain('Unsaved changes detected');
    });

    it('should include subtitle instructing user to save', () => {
      const html = UnsavedChangesTemplate.generate();
      expect(html).toContain('Save your file to get the latest metadata view');
    });
  });

  describe('snapshots', () => {
    it('should match snapshot', () => {
      expect(UnsavedChangesTemplate.generate()).toMatchSnapshot();
    });
  });
});
