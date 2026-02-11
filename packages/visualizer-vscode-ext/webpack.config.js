import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import CopyWebpackPlugin from 'copy-webpack-plugin';
import fs from 'fs';
import { PLUGINS_DIST_DIR, PLUGINS_DIR } from '@salesforce/metadata-core-sdk';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

/**
 * Custom webpack plugin to clean the plugins directory before copying
 */
class CleanPluginsPlugin {
  constructor(destinationPath) {
    this.destinationPath = destinationPath;
  }

  apply(compiler) {
    compiler.hooks.beforeRun.tap('CleanPluginsPlugin', () => {
      if (fs.existsSync(this.destinationPath)) {
        console.log(`[webpack] Cleaning plugins directory: ${this.destinationPath}`);
        fs.rmSync(this.destinationPath, { recursive: true, force: true });
      }
    });
  }
}

function resolvePluginsPackagePath() {
  try {
    const packageJsonPath = require.resolve('@salesforce/metadata-plugins/package.json', {
      paths: [__dirname, path.resolve(__dirname, '../../..')],
    });
    const pluginsPackagePath = path.dirname(packageJsonPath);
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    if (packageJson.name !== '@salesforce/metadata-plugins') {
      throw new Error(
        `Package name mismatch: expected @salesforce/metadata-plugins, got ${packageJson.name}`
      );
    }
    return pluginsPackagePath;
  } catch (error) {
    throw new Error(
      `Cannot find @salesforce/metadata-plugins package.\n\n` +
        `Error: ${error.message}\n\n` +
        `Solutions:\n` +
        `1. Install plugins package: npm install @salesforce/metadata-plugins\n` +
        `2. Verify @salesforce/metadata-plugins exists in node_modules\n` +
        `3. Ensure package is properly installed in workspace`
    );
  }
}

function resolvePluginsDistPath() {
  const pluginsPackagePath = resolvePluginsPackagePath();
  const distPath = path.join(pluginsPackagePath, PLUGINS_DIST_DIR, PLUGINS_DIR);
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Plugins package found but dist directory does not exist.\n\n` +
        `Package path: ${pluginsPackagePath}\n` +
        `Expected dist path: ${distPath}\n\n` +
        `Solution:\n` +
        `Build plugins package separately: cd ${pluginsPackagePath} && npm run build:react-apps\n\n` +
        `Note: Plugins must be built independently before building the extension.`
    );
  }
  console.log(`[webpack] Found plugins dist: ${distPath}`);
  return distPath;
}

/**
 * Resolve platform CSS path from @salesforce/metadata-core-sdk
 *
 * Looks for platform CSS files in this order:
 * 1. vscode.min.css (VSCode-specific styling)
 * 2. default.min.css (fallback styling)
 *
 * @returns {string} Path to platform CSS file
 * @throws {Error} If no platform CSS files are found
 */
function resolvePlatformCSSPath() {
  try {
    const require = createRequire(import.meta.url);
    const designSystemPath = require.resolve('@salesforce/metadata-core-sdk/design-system');
    const chunksDir = path.join(path.dirname(designSystemPath), 'chunks');
    const vscodeCSS = path.join(chunksDir, 'vscode.min.css');
    const defaultCSS = path.join(chunksDir, 'default.min.css');

    console.log(`[webpack] Searching for platform CSS in: ${chunksDir}`);

    if (fs.existsSync(vscodeCSS)) {
      console.log(`[webpack] ✅ Using VSCode platform CSS: ${vscodeCSS}`);
      return vscodeCSS;
    } else if (fs.existsSync(defaultCSS)) {
      console.log(`[webpack] ⚠️  VSCode CSS not found, using default platform CSS: ${defaultCSS}`);
      return defaultCSS;
    }

    // Provide detailed error information
    console.error(`[webpack] ❌ No platform CSS found in ${chunksDir}`);
    console.error(`[webpack]    Expected files:`);
    console.error(`[webpack]      - ${vscodeCSS}`);
    console.error(`[webpack]      - ${defaultCSS}`);

    // List what files actually exist in chunks directory
    try {
      const existingFiles = fs.readdirSync(chunksDir);
      console.error(`[webpack]    Found files: ${existingFiles.join(', ')}`);
    } catch (dirError) {
      console.error(`[webpack]    Chunks directory does not exist or is not accessible`);
    }

    throw new Error(`No platform CSS found in ${chunksDir}. Expected vscode.min.css or default.min.css.`);
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND') {
      throw new Error('Failed to resolve @salesforce/metadata-core-sdk/design-system. Ensure the package is installed.');
    }
    throw error;
  }
}

const pluginsDistPath = resolvePluginsDistPath();
const platformCSSPath = resolvePlatformCSSPath();
const distPath = path.resolve(__dirname, 'dist');
const pluginsDestinationPath = path.join(distPath, PLUGINS_DIR);

export default {
  target: 'node',
  mode: 'none',
  entry: './src/extension.ts',
  output: {
    path: distPath,
    filename: 'extension.cjs',
    libraryTarget: 'commonjs2',
  },
  externals: {
    vscode: 'commonjs vscode',
  },
  plugins: [
    new CleanPluginsPlugin(pluginsDestinationPath),
    new CopyWebpackPlugin({
      patterns: [
        // Copy plugin UI builds to extension
        {
          from: pluginsDistPath,
          to: PLUGINS_DIR,
          globOptions: {
            ignore: [
              '**/node_modules/**',
              '**/src/**',
              '**/*.ts',
              '**/*.tsx',
              '**/__tests__/**',
            ],
          },
          filter: (resourcePath, absolutePath) => {
            if (resourcePath.includes('/ui/') || resourcePath.endsWith('/ui')) {
              return true;
            }
            const stat = fs.statSync(absolutePath);
            if (stat.isDirectory()) {
              const uiPath = path.join(absolutePath, 'ui');
              return fs.existsSync(uiPath);
            }
            return false;
          },
          noErrorOnMissing: true,
        },
        // Copy platform-specific CSS from design-system package
        // This provides the actual styling that replaces virtual platform-styles.css
        {
          from: platformCSSPath,
          to: path.join('design-system', 'platform.css'),
          noErrorOnMissing: false, // Fail build if platform CSS is missing
          info: {
            // Add informative logging for platform CSS copying
            minimized: false,
          },
        },
      ],
    }),
  ],
  resolve: {
    extensions: ['.js', '.ts'],
    conditionNames: ['import', 'node', 'require', 'default'],
    mainFields: ['main', 'module'],
    symlinks: true,
    modules: [
      path.resolve(__dirname, 'node_modules'),
      path.resolve(__dirname, '../../node_modules'),
    ],
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: [/node_modules/, /\.d\.ts$/],
        use: [
          {
            loader: 'ts-loader',
            options: {
              compilerOptions: {
                declaration: false,
                declarationMap: false,
              },
            },
          },
        ],
      },
      {
        test: /\.(hbs|css)$/,
        type: 'asset/source',
      },
      {
        test: /\.js$/,
        resourceQuery: /raw/,
        type: 'asset/source',
      },
    ],
  },
  devtool: process.env.NODE_ENV === 'production' ? 'hidden-source-map' : 'source-map',
  infrastructureLogging: {
    level: 'log',
  },
  ignoreWarnings: [/require\.extensions/],
};
