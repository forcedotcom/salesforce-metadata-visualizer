/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { HtmlUtils } from '../HtmlUtils';

describe('HtmlUtils', () => {
  describe('escapeHtml', () => {
    it('should escape ampersand', () => {
      expect(HtmlUtils.escapeHtml('foo & bar')).toBe('foo &amp; bar');
    });

    it('should escape less-than', () => {
      expect(HtmlUtils.escapeHtml('<div>')).toBe('&lt;div&gt;');
    });

    it('should escape greater-than', () => {
      expect(HtmlUtils.escapeHtml('a > b')).toBe('a &gt; b');
    });

    it('should escape double quotes', () => {
      expect(HtmlUtils.escapeHtml('say "hello"')).toBe('say &quot;hello&quot;');
    });

    it('should escape single quotes', () => {
      expect(HtmlUtils.escapeHtml("it's")).toBe('it&#039;s');
    });

    it('should escape all special characters in combination', () => {
      expect(HtmlUtils.escapeHtml('<a href="x">&\'test\'')).toBe(
        '&lt;a href=&quot;x&quot;&gt;&amp;&#039;test&#039;'
      );
    });

    it('should return the same string when no special characters', () => {
      expect(HtmlUtils.escapeHtml('hello world 123')).toBe('hello world 123');
    });

    it('should return empty string for empty input', () => {
      expect(HtmlUtils.escapeHtml('')).toBe('');
    });

    it('should handle strings with only special characters', () => {
      expect(HtmlUtils.escapeHtml('<>&"\'')).toBe('&lt;&gt;&amp;&quot;&#039;');
    });

    it('should handle multiline strings', () => {
      const input = 'line1 <b>\nline2 & "test"';
      const expected = 'line1 &lt;b&gt;\nline2 &amp; &quot;test&quot;';
      expect(HtmlUtils.escapeHtml(input)).toBe(expected);
    });

    it('should handle unicode characters without escaping them', () => {
      expect(HtmlUtils.escapeHtml('hello 世界 🌍')).toBe('hello 世界 🌍');
    });
  });
});
