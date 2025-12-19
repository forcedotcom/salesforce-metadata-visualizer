const path = require('path');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const fs = require('fs');

// Import ESM SDK constants - using dynamic import in async function
async function getSdkConstants() {
  const sdk = await import('@salesforce/metadata-core-sdk');
  return {
    PLUGINS_DIST_DIR: sdk.PLUGINS_DIST_DIR,
    PLUGINS_DIR: sdk.PLUGINS_DIR,
  };
}

/**
 * Custom webpack plugin to clean the plugins directory before copying
 * This ensures old React artifacts are removed and don't accumulate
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

/**
 * Resolves the path to the plugins package using Node.js require.resolve.
 * This uses Node's built-in module resolution which handles workspace hoisting automatically.
 *
 * @returns {string} Absolute path to plugins package directory
 * @throws {Error} If plugins package cannot be found
 */
function resolvePluginsPackagePath() {
  const webpackConfigDir = __dirname;

  try {
    // Use require.resolve to find the package.json of @salesforce/metadata-plugins
    // Node.js will automatically search parent node_modules (workspace hoisting)
    const packageJsonPath = require.resolve('@salesforce/metadata-plugins/package.json', {
      paths: [webpackConfigDir, path.resolve(webpackConfigDir, '../../..')],
    });
    const pluginsPackagePath = path.dirname(packageJsonPath);

    // Verify it's the right package
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    if (packageJson.name !== '@salesforce/metadata-plugins') {
      throw new Error(
        `Package name mismatch: expected @salesforce/metadata-plugins, got ${packageJson.name}`
      );
    }

    return pluginsPackagePath;
  } catch (error) {
    // If require.resolve fails, provide helpful error message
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

/**
 * Resolves the path to the plugins package dist directory.
 * Uses resolvePluginsPackagePath() and appends dist/plugins.
 *
 * @returns {string} Absolute path to plugins/dist/plugins directory
 * @throws {Error} If plugins dist directory cannot be found
 */
async function resolvePluginsDistPath() {
  const pluginsPackagePath = resolvePluginsPackagePath();
  const { PLUGINS_DIST_DIR, PLUGINS_DIR } = await getSdkConstants();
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

// Make webpack config async to support ESM imports
module.exports = async () => {
  const { PLUGINS_DIST_DIR, PLUGINS_DIR } = await getSdkConstants();
  const pluginsDistPath = await resolvePluginsDistPath();
  const distPath = path.resolve(__dirname, 'dist');
  const pluginsDestinationPath = path.join(distPath, PLUGINS_DIR);

  return {
  target: 'node',
  mode: 'none',
  entry: './src/extension.ts',
  output: {
    path: distPath,
    filename: 'extension.js',
    libraryTarget: 'commonjs2',
  },
  externals: {
    vscode: 'commonjs vscode',
  },
  plugins: [
    // Clean plugins directory before copying to prevent accumulation of old artifacts
    new CleanPluginsPlugin(pluginsDestinationPath),
    // Copy React builds from plugins package to extension package
    new CopyWebpackPlugin({
      patterns: [
        {
          from: pluginsDistPath,
          to: PLUGINS_DIR,
          // Copy only React builds: directories that contain ui/ subdirectory
          // Use glob pattern to match only plugin directories with ui/ folder
          globOptions: {
            // Only copy directories that have ui/ subdirectory
            // This matches: permissionset/ui/, flow/ui/, etc.
            ignore: [
              '**/node_modules/**',
              '**/src/**',
              '**/*.ts',
              '**/*.tsx',
              '**/__tests__/**',
              // Exclude plugin directories that don't have ui/ folder
              '**/!(*/ui)/**', // This doesn't work, so we'll copy all and filter
            ],
          },
          // Filter: only copy files/directories that are part of React builds (ui/ folders)
          filter: (resourcePath, absolutePath) => {
            // Allow all files within ui/ directories
            if (resourcePath.includes('/ui/') || resourcePath.endsWith('/ui')) {
              return true;
            }
            // Allow plugin directories themselves (permissionset/, flow/, etc.)
            const stat = fs.statSync(absolutePath);
            if (stat.isDirectory()) {
              // Check if this directory contains a ui/ subdirectory
              const uiPath = path.join(absolutePath, 'ui');
              return fs.existsSync(uiPath);
            }
            return false;
          },
          // Don't fail if source doesn't exist (for development flexibility)
          noErrorOnMissing: true,
        },
      ],
    }),
  ],
  resolve: {
    extensions: ['.js', '.ts'], // Prioritize .js to avoid loading .d.ts files
    conditionNames: ['require', 'node', 'default'],
    mainFields: ['main', 'module'],
    symlinks: true, // Enable symlink resolution for npm linked packages
    modules: [
      path.resolve(__dirname, 'node_modules'),
      path.resolve(__dirname, '../../node_modules'), // Root node_modules for workspace hoisting
    ],
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: [
          /node_modules/,
          /\.d\.ts$/, // Exclude TypeScript declaration files
        ],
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
  // Use full source maps in development for accurate breakpoint mapping
  devtool: process.env.NODE_ENV === 'production' ? 'hidden-source-map' : 'source-map',
  infrastructureLogging: {
    level: 'log',
  },
  ignoreWarnings: [/require\.extensions/],
  };
};
