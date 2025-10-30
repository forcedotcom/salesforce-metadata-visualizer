const path = require('path');
const ChunkArchivePlugin = require('./webpack-plugins/ChunkArchivePlugin');

module.exports = {
  target: 'node',
  mode: 'none',
  entry: './src/extension.ts',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'extension.js',
    chunkFilename: (pathData) => {
      // If chunk has a name from cacheGroups, use it
      if (pathData.chunk.name && pathData.chunk.name !== 'main') {
        return `${pathData.chunk.name}.chunk.js`;
      }
      // Otherwise use numeric ID
      return '[id].chunk.js';
    },
    libraryTarget: 'commonjs2',
    clean: true,
  },
  optimization: {
    splitChunks: {
      chunks: 'async',
      cacheGroups: {
        // Automatically split each plugin into separate chunks based on dynamic import paths
        // This automatically detects any plugin in /plugins/{pluginName}/ and creates a chunk named after it
        plugins: {
          test: /[\\/]plugins[\\/][^\\/]+[\\/]/,
          name: (module) => {
            const resource = module.resource || module.identifier();
            const matches = resource.match(/[\\/]plugins[\\/]([^\\/]+)[\\/]/);
            return matches ? matches[1] : 'plugin';
          },
          chunks: 'async',
          priority: 10,
        },
        // Default chunk for other async imports
        default: {
          chunks: 'async',
          minChunks: 2,
          priority: 5,
          reuseExistingChunk: true,
        },
      },
    },
  },
  externals: {
    vscode: 'commonjs vscode'
  },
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
  ignoreWarnings: [
    /require\.extensions/,
  ],
  plugins: [
    // Archive chunks only in production mode
    ...(process.env.NODE_ENV === 'production' ? [new ChunkArchivePlugin()] : [])
  ],
};
