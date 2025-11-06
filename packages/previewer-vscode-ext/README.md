# Salesforce Metadata Previewer VSCode Extension

## Quick Start

### Prerequisites

1. **Build dependencies**:

   ```bash
   # From workspace root
   cd /Users/hsinghbisht/blt/a4d/salesforce-metadata-visualizer

   # Build framework
   npm run build --workspace=packages/framework

   # Build previewer plugins
   cd ../salesforce-metadata-plugins
   npm run build:previewer

   # Build previewer extension
   cd ../salesforce-metadata-visualizer
   npm run build --workspace=packages/previewer-vscode-ext
   ```

### Running the Extension

#### Option 1: Using VS Code Debugger (Recommended)

1. **Open the workspace**:

   ```bash
   cd /Users/hsinghbisht/blt/a4d/salesforce-metadata-visualizer
   code .
   ```

2. **Start webpack watch mode** (in a terminal):

   ```bash
   cd packages/previewer-vscode-ext
   npm run watch
   ```

   Keep this terminal running to auto-recompile on changes.

3. **Launch Extension**:
   - Press `F5` or go to **Run and Debug** → **Run Extension**
   - A new VS Code window (Extension Development Host) will open
   - The previewer extension will be active in this window

4. **Test the Extension**:
   - Open a file that matches preview patterns (e.g., `**/lwc/**/*.js` or `**/react/**/*.jsx`)
   - Right-click → **Show Component Preview** or use Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`)
   - Command: `Salesforce: Show Component Preview`

#### Option 2: Manual Build and Package

1. **Build the extension**:

   ```bash
   cd packages/previewer-vscode-ext
   npm run build
   ```

2. **Package the extension**:

   ```bash
   npm run package
   ```

3. **Install locally**:
   ```bash
   code --install-extension dist/salesforce-metadata-previewer-vscode-*.vsix
   ```

### Available Commands

Once the extension is running, you can use these commands:

- `salesforce-previewer.showPreview` - Show component preview
- `salesforce-previewer.refreshPreview` - Refresh current preview
- `salesforce-previewer.closePreview` - Close preview
- `salesforce-previewer.startServer` - Start preview server
- `salesforce-previewer.stopServer` - Stop preview server
- `salesforce-previewer.restartServer` - Restart preview server
- `salesforce-previewer.serverStatus` - Show server status
- `salesforce-previewer.switchToEasyMode` - Switch to full-screen mode
- `salesforce-previewer.switchToProMode` - Switch to side-by-side mode

### Testing

1. **Open a test file**:
   - Create or open an LWC component file (e.g., `force-app/main/default/lwc/myComponent/myComponent.js`)
   - Or open a React component file (e.g., `src/components/MyComponent.jsx`)

2. **Trigger preview**:
   - Right-click on the file → **Show Component Preview**
   - Or use Command Palette: `Salesforce: Show Component Preview`

3. **Verify behavior**:
   - Preview panel should open
   - Server should auto-start (if not already running)
   - Preview should load in iframe
   - Hot reload should work on file changes

### Debugging

- **Extension logs**: Check the Debug Console in the Extension Development Host window
- **Output channel**: View → Output → Select "Salesforce Metadata Previewer"
- **Server logs**: Check server status via `Salesforce: Show Server Status` command

### Troubleshooting

**Extension doesn't activate**:

- Check that dependencies are built: `npm run build --workspace=packages/framework` and `npm run build:previewer` in plugins package
- Check Debug Console for activation errors

**Preview doesn't show**:

- Verify file matches supported patterns (`**/lwc/**/*.js`, `**/react/**/*.jsx`, etc.)
- Check server status: `Salesforce: Show Server Status`
- Check Output panel for errors

**Server won't start**:

- Check if port is already in use
- Verify runtime dependencies are installed (LWR for LWC, Vite for React)
- Check server logs in Output panel
