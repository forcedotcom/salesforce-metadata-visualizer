const path = require('path');

module.exports = {
  target: 'node',
  mode: 'none',
  entry: './src/extension.ts',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'extension.js',
    libraryTarget: 'commonjs2',
  },
  externals: {
    vscode: 'commonjs vscode',
    'salesforce-metadata-visualizer': 'commonjs salesforce-metadata-visualizer',
    'salesforce-metadata-visualizer-plugins': 'commonjs salesforce-metadata-visualizer-plugins',
  },
  resolve: {
    extensions: ['.ts', '.js'],
    conditionNames: ['require', 'node', 'default', 'types'],
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: /node_modules/,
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
    ],
  },
  devtool: 'nosources-source-map',
  infrastructureLogging: {
    level: 'log',
  },
};
