const path = require("path");

module.exports = {
  target: "node",
  mode: "none",
  entry: "./src/extension.ts",
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "extension.js",
    libraryTarget: "commonjs2",
  },
  externals: {
    vscode: "commonjs vscode",
  },
  resolve: {
    extensions: [".ts", ".js"],
    alias: {
      // Resolve plugin imports to the local source
      "salesforce-metadata-visualizer/sdk": path.resolve(__dirname, "src/sdk"),
      "salesforce-metadata-visualizer/core": path.resolve(
        __dirname,
        "src/core"
      ),
    },
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: /node_modules/,
        use: [
          {
            loader: "ts-loader",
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
  // Use full source maps in development for accurate breakpoint mapping
  devtool: process.env.NODE_ENV === "production" ? "hidden-source-map" : "source-map",
  infrastructureLogging: {
    level: "log",
  },
};
