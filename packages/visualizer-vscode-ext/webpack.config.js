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

const pluginsDistPath = resolvePluginsDistPath();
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
