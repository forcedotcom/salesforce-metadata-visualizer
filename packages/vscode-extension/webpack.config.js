const path = require('path');

module.exports = {
  target: 'node',
  mode: 'none',
  entry: './src/extension.ts',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'extension.js',
    libraryTarget: 'commonjs2',
    clean: true,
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
};
