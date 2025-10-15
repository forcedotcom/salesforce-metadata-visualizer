const path = require("path");
const CopyPlugin = require("copy-webpack-plugin");

// Configuration for the extension entry point
const extensionConfig = {
  target: "node",
  mode: "none",
  entry: "./src/extension.ts",
  output: {
    path: path.resolve(__dirname, "out"),
    filename: "extension.js",
    libraryTarget: "commonjs2",
  },
  externals: {
    vscode: "commonjs vscode",
    // Don't bundle plugin packages - load them dynamically from node_modules
    "sf-metadata-viz-plugin": "commonjs sf-metadata-viz-plugin",
  },
  resolve: {
    extensions: [".ts", ".js"],
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: /node_modules/,
        use: [
          {
            loader: "ts-loader",
          },
        ],
      },
      {
        test: /\.node$/,
        loader: "ignore-loader",
      },
    ],
  },
  plugins: [
    new CopyPlugin({
      patterns: [
        { from: "src/assets", to: "assets" },
        { from: "src/templates", to: "templates" }
      ],
    }),
  ],
  devtool: "nosources-source-map",
  infrastructureLogging: {
    level: "log",
  },
};

// Configuration for the library entry point
const libraryConfig = {
  target: "node",
  mode: "none",
  entry: "./src/index.ts",
  output: {
    path: path.resolve(__dirname, "out/sdk"),
    filename: "index.js",
    libraryTarget: "commonjs2",
  },
  externals: {
    vscode: "commonjs vscode",
    // Don't bundle plugin packages - load them dynamically from node_modules
    "sf-metadata-viz-plugin": "commonjs sf-metadata-viz-plugin",
  },
  resolve: {
    extensions: [".ts", ".js"],
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: /node_modules/,
        use: [
          {
            loader: "ts-loader",
          },
        ],
      },
      {
        test: /\.node$/,
        loader: "ignore-loader",
      },
    ],
  },
  devtool: "nosources-source-map",
  infrastructureLogging: {
    level: "log",
  },
};

module.exports = [extensionConfig, libraryConfig];
