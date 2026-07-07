/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  injectBootstrap,
  rewriteDistPlaceholders,
  rewritePluginAssetUrls,
} from '../internal/htmlPipeline.js';

describe('htmlPipeline', () => {
  describe('injectBootstrap', () => {
    it('inserts the script before </head> when present', () => {
      const html = '<html><head><title>x</title></head><body></body></html>';
      const out = injectBootstrap(html, '<script>1</script>');
      expect(out).toContain('<script>1</script>\n</head>');
      expect(out.indexOf('<script>1</script>')).toBeLessThan(out.indexOf('</head>'));
    });

    it('falls back to </body> when no </head>', () => {
      const html = '<html><body></body></html>';
      const out = injectBootstrap(html, '<script>1</script>');
      expect(out).toContain('<script>1</script>\n</body>');
    });

    it('prepends when neither </head> nor </body> exists', () => {
      const out = injectBootstrap('<div>raw</div>', '<script>1</script>');
      expect(out.startsWith('<script>1</script>')).toBe(true);
      expect(out).toContain('<div>raw</div>');
    });
  });

  describe('rewriteDistPlaceholders', () => {
    it('rewrites @dist/ to base URL', () => {
      const html = '<link rel="stylesheet" href="@dist/design-system/platform.css">';
      const out = rewriteDistPlaceholders(html, '/platform');
      expect(out).toBe('<link rel="stylesheet" href="/platform/design-system/platform.css">');
    });

    it('strips trailing slash on base before joining', () => {
      const html = '<link href="@dist/x.css">';
      const out = rewriteDistPlaceholders(html, '/platform/');
      expect(out).toBe('<link href="/platform/x.css">');
    });

    it('leaves HTML alone if no @dist/ tokens', () => {
      const html = '<link href="/static/x.css">';
      expect(rewriteDistPlaceholders(html, '/platform')).toBe(html);
    });
  });

  describe('rewritePluginAssetUrls', () => {
    it('rebases relative <script src="./assets/...">', () => {
      const html = '<script type="module" crossorigin src="./assets/index-abc.js"></script>';
      const out = rewritePluginAssetUrls(html, '/ui/schema');
      expect(out).toContain('src="/ui/schema/assets/index-abc.js"');
    });

    it('rebases relative <link href="./assets/...">', () => {
      const html = '<link rel="stylesheet" crossorigin href="./assets/index-abc.css">';
      const out = rewritePluginAssetUrls(html, '/ui/schema');
      expect(out).toContain('href="/ui/schema/assets/index-abc.css"');
    });

    it('rebases unprefixed relative paths (e.g. assets/x.js)', () => {
      const html = '<script src="assets/x.js"></script>';
      const out = rewritePluginAssetUrls(html, '/ui/schema');
      expect(out).toContain('src="/ui/schema/assets/x.js"');
    });

    it('rebases future shapes like ./fonts/x.woff2', () => {
      const html = '<link rel="preload" as="font" href="./fonts/x.woff2">';
      const out = rewritePluginAssetUrls(html, '/ui/schema');
      expect(out).toContain('href="/ui/schema/fonts/x.woff2"');
    });

    it('leaves absolute and protocol-relative URLs alone', () => {
      const html = [
        '<script src="https://cdn.example.com/x.js"></script>',
        '<link href="//cdn.example.com/x.css">',
        '<link href="/already-rooted/x.css">',
        '<link href="data:text/css,base">',
      ].join('\n');
      const out = rewritePluginAssetUrls(html, '/ui/schema');
      expect(out).toBe(html);
    });

    it('strips trailing slash on the base before joining', () => {
      const html = '<script src="./assets/x.js"></script>';
      expect(rewritePluginAssetUrls(html, '/ui/schema/')).toContain('src="/ui/schema/assets/x.js"');
    });
  });
});
