// @ts-check
// Docusaurus configuration for the Salesforce Metadata Visualizer docs site.
// The authored markdown lives in the sibling `../docs` folder (tracked in git);
// this app only builds it. See docs-site/README.md for local-dev instructions.
import { themes as prismThemes } from 'prism-react-renderer';

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'Metadata Visualizer',
  tagline: 'Onboarding & reference hub for the Salesforce Metadata Visualizer',

  // Served from GitHub Pages under the repo name.
  url: 'https://forcedotcom.github.io',
  baseUrl: '/salesforce-metadata-visualizer/',

  organizationName: 'forcedotcom',
  projectName: 'salesforce-metadata-visualizer',

  // Fail the build on broken internal links so docs never rot silently.
  onBrokenLinks: 'throw',

  markdown: {
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: 'warn',
    },
  },
  themes: ['@docusaurus/theme-mermaid'],

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  presets: [
    [
      'classic',
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          // Author markdown in the repo-root `docs/` folder, one level up.
          path: '../docs',
          routeBasePath: '/',
          sidebarPath: './sidebars.js',
          editUrl:
            'https://github.com/forcedotcom/salesforce-metadata-visualizer/edit/main/docs/',
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      }),
    ],
  ],

  themeConfig:
    /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    ({
      navbar: {
        title: 'Metadata Visualizer',
        items: [
          {
            type: 'docSidebar',
            sidebarId: 'docsSidebar',
            position: 'left',
            label: 'Docs',
          },
          {
            href: 'https://github.com/forcedotcom/salesforce-metadata-visualizer',
            label: 'GitHub',
            position: 'right',
          },
        ],
      },
      footer: {
        style: 'dark',
        copyright:
          'Internal Salesforce documentation — not for external distribution.',
      },
      prism: {
        theme: prismThemes.github,
        darkTheme: prismThemes.dracula,
        additionalLanguages: ['bash', 'json', 'typescript'],
      },
    }),
};

export default config;
