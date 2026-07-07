/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { LoadingTemplate } from '../LoadingTemplate';

describe('LoadingTemplate', () => {
  describe('generate', () => {
    it('should use default heading when no message is provided', () => {
      const html = LoadingTemplate.generate();
      expect(html).toContain('Creating your Visualization');
    });

    it('should use custom message as heading when provided', () => {
      const html = LoadingTemplate.generate('Processing metadata...');
      expect(html).toContain('Processing metadata...');
    });

    it('should produce valid HTML with doctype', () => {
      const html = LoadingTemplate.generate();
      expect(html).toContain('<!DOCTYPE html>');
    });

    it('should include spinner element', () => {
      const html = LoadingTemplate.generate();
      expect(html).toContain('class="spinner"');
      expect(html).toContain('aria-label="Loading"');
    });

    it('should include subtitle text about Agentforce', () => {
      const html = LoadingTemplate.generate();
      expect(html).toContain('When Agentforce creates the visualization');
    });

    it('should set title to Loading...', () => {
      const html = LoadingTemplate.generate();
      expect(html).toContain('<title>Loading...</title>');
    });
  });

  describe('snapshots', () => {
    it('should match snapshot for default loading state', () => {
      expect(LoadingTemplate.generate()).toMatchSnapshot();
    });

    it('should match snapshot with custom message', () => {
      expect(LoadingTemplate.generate('Processing metadata...')).toMatchSnapshot();
    });
  });
});
