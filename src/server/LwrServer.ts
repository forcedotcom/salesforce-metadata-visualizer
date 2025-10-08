import * as path from 'path';
import * as fs from 'fs';
import * as vscode from 'vscode';
import { spawn, ChildProcess } from 'child_process';

/**
 * Official LWR server manager
 * Manages LWR server lifecycle and component syncing
 */
export class LwrServer {
  private lwrProcess: ChildProcess | null = null;
  private port: number = 3333;
  private isRunning: boolean = false;
  private lwrProjectPath: string;
  private lwrModulesPath: string;
  private extensionPath: string;
  private workspaceStoragePath: string;

  constructor(extensionPath: string, workspaceStoragePath: string) {
    this.extensionPath = extensionPath;
    this.workspaceStoragePath = workspaceStoragePath;
    
    // LWR project will be in workspace storage (writable!)
    this.lwrProjectPath = path.join(workspaceStoragePath, 'lwr-preview');
    this.lwrModulesPath = path.join(this.lwrProjectPath, 'src', 'modules', 'c');
    
    console.log(`📁 Extension Path (read-only): ${extensionPath}`);
    console.log(`📁 Workspace Storage Path (writable): ${workspaceStoragePath}`);
    console.log(`📁 LWR Project Path: ${this.lwrProjectPath}`);
    console.log(`📁 LWR Modules Path: ${this.lwrModulesPath}`);
  }


  /**
   * Ensure LWR project exists in workspace storage
   * Copies template from extension on first use
   */
  private async ensureLwrProjectExists(): Promise<void> {
    // Check if LWR project already exists in workspace storage
    if (fs.existsSync(this.lwrProjectPath)) {
      console.log('✅ LWR project already exists in workspace storage');
      return;
    }

    console.log('🔨 Initializing LWR project in workspace storage...');

    // Find template in extension
    const templatePath = path.join(this.extensionPath, 'lwr-preview-template');

    if (!fs.existsSync(templatePath)) {
      throw new Error(`LWR template not found at: ${templatePath}`);
    }

    // Ensure workspace storage directory exists
    if (!fs.existsSync(this.workspaceStoragePath)) {
      fs.mkdirSync(this.workspaceStoragePath, { recursive: true });
    }

    // Copy template to workspace storage (EXCLUDING node_modules - LWR runs from template)
    console.log('📦 Copying template configuration (instant - no node_modules)...');
    this.copyDirectoryRecursive(templatePath, this.lwrProjectPath, ['node_modules']);

    // Create symlink to template's node_modules so LWR can find npm packages
    const nodeModulesLink = path.join(this.lwrProjectPath, 'node_modules');
    const nodeModulesTarget = path.join(templatePath, 'node_modules');
    
    if (!fs.existsSync(nodeModulesLink)) {
      try {
        fs.symlinkSync(nodeModulesTarget, nodeModulesLink, 'junction');
        console.log('🔗 Created symlink to node_modules');
      } catch (symlinkError) {
        console.warn('⚠️ Could not create symlink, copying node_modules instead (this may take a moment)...');
        this.copyDirectoryRecursive(nodeModulesTarget, nodeModulesLink);
      }
    }

    console.log('✅ LWR project initialized in workspace storage');
    console.log(`   Template: ${templatePath}`);
    console.log(`   Target: ${this.lwrProjectPath}`);
    console.log(`   💡 LWR will run from workspace storage with template's node_modules`);
  }

  /**
   * Recursively copy directory
   */
  private copyDirectoryRecursive(src: string, dest: string, exclude: string[] = []): void {
    // Create destination directory
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }

    // Read all entries in source directory
    const entries = fs.readdirSync(src, { withFileTypes: true });

    for (const entry of entries) {
      // Skip excluded directories/files
      if (exclude.includes(entry.name)) {
        console.log(`   Skipping: ${entry.name}`);
        continue;
      }

      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);

      if (entry.isDirectory()) {
        // Recursively copy subdirectories
        this.copyDirectoryRecursive(srcPath, destPath, exclude);
      } else {
        // Copy file
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }


  /**
   * Start the LWR server
   */
  public async start(): Promise<number> {
    // Ensure LWR project exists first
    await this.ensureLwrProjectExists();

    if (this.isRunning) {
      console.log(`⚠️ LWR Server already running on port ${this.port}`);
      return this.port;
    }

    return new Promise((resolve, reject) => {
      try {
        console.log(`🚀 Starting LWR server...`);
        console.log(`📂 Working directory: ${this.lwrProjectPath}`);
        console.log(`🔍 Platform: ${process.platform}`);
        console.log(`🔍 Node version: ${process.version}`);
        console.log(`🔍 PATH: ${process.env.PATH?.substring(0, 200)}...`);

        // Check if LWR project exists
        if (!fs.existsSync(this.lwrProjectPath)) {
          throw new Error(`LWR project path does not exist: ${this.lwrProjectPath}`);
        }

        const lwrConfig = path.join(this.lwrProjectPath, 'lwr.config.json');
        if (!fs.existsSync(lwrConfig)) {
          throw new Error(`lwr.config.json not found at: ${lwrConfig}`);
        }

        // Start LWR dev server
        // Run lwr CLI from template (where node_modules actually is)
        const templatePath = path.join(this.extensionPath, 'lwr-preview-template');
        const lwrCliPath = path.join(templatePath, 'node_modules', 'lwr', 'build', 'es', 'cli', 'cli.js');
        
        console.log(`🔍 Running command: node ${lwrCliPath} dev --port ${this.port}`);
        console.log(`🔍 Working directory: ${this.lwrProjectPath}`);
        console.log(`🔍 LWR CLI path exists: ${fs.existsSync(lwrCliPath)}`);
        
        // Run LWR from template, but use workspace storage as working directory
        this.lwrProcess = spawn('node', [lwrCliPath, 'dev', '--port', String(this.port)], {
          cwd: this.lwrProjectPath,  // Runtime data (synced components) in workspace storage
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { 
            ...process.env, 
            NODE_OPTIONS: '--no-warnings',
            NODE_PATH: path.join(templatePath, 'node_modules')  // Tell Node where to find modules
          }
        });

        // Handle stdout
        this.lwrProcess.stdout?.on('data', (data: Buffer) => {
          const output = data.toString();
          console.log(`[LWR] ${output.trim()}`);
          
          // Check if server started successfully
          if (output.includes('Server started') || output.includes(`http://localhost:${this.port}`)) {
            this.isRunning = true;
            console.log(`✅ LWR Server started on http://localhost:${this.port}`);
            resolve(this.port);
          }
        });

        // Handle stderr
        this.lwrProcess.stderr?.on('data', (data: Buffer) => {
          const error = data.toString();
          console.error(`[LWR Error] ${error.trim()}`);
        });

        // Handle process exit
        this.lwrProcess.on('exit', (code) => {
          console.log(`[LWR] Process exited with code ${code}`);
          this.isRunning = false;
          this.lwrProcess = null;
        });

        // Handle process error
        this.lwrProcess.on('error', (error) => {
          console.error(`[LWR] Process error:`, error);
          reject(error);
        });

        // Timeout after 30 seconds
        setTimeout(() => {
          if (!this.isRunning) {
            console.log(`⏱️ LWR server start timeout - assuming it's running`);
            this.isRunning = true;
            resolve(this.port);
          }
        }, 30000);

      } catch (error) {
        console.error(`❌ Failed to start LWR server:`, error);
        reject(error);
      }
    });
  }

  /**
   * Stop the LWR server
   */
  public async stop(): Promise<void> {
    if (this.lwrProcess) {
      console.log(`🛑 Stopping LWR server...`);
      this.lwrProcess.kill();
      this.lwrProcess = null;
      this.isRunning = false;
      console.log(`✅ LWR server stopped`);
    }
  }

  /**
   * Get the server port
   */
  public getPort(): number {
    return this.port;
  }

  /**
   * Check if server is running
   */
  public isServerRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Sync component from SFDX to LWR modules
   */
  public async syncComponent(namespace: string, componentName: string): Promise<boolean> {
    console.log(`🔄 Syncing component: ${namespace}/${componentName}`);

    try {
      // Find component in SFDX structure
      const componentPath = await this.findComponentInSfdx(componentName);
      if (!componentPath) {
        console.log(`❌ Component not found: ${componentName}`);
        return false;
      }

      console.log(`✅ Found component at: ${componentPath}`);

      // Create target directory in LWR modules
      const targetPath = path.join(this.lwrModulesPath, componentName);
      if (!fs.existsSync(targetPath)) {
        fs.mkdirSync(targetPath, { recursive: true });
      }

      // Copy all component files
      const files = fs.readdirSync(componentPath);
      for (const file of files) {
        const srcFile = path.join(componentPath, file);
        const destFile = path.join(targetPath, file);
        
        if (fs.statSync(srcFile).isFile()) {
          fs.copyFileSync(srcFile, destFile);
          console.log(`📄 Copied: ${file}`);
        }
      }

      // Create preview wrapper for this component
      await this.createPreviewWrapper(namespace, componentName);

      console.log(`✅ Component synced successfully`);
      return true;

    } catch (error) {
      console.error(`❌ Failed to sync component:`, error);
      return false;
    }
  }

  /**
   * Create a preview wrapper component that imports and renders the target component
   */
  private async createPreviewWrapper(namespace: string, componentName: string): Promise<void> {
    const wrapperName = `${componentName}Preview`;
    const wrapperPath = path.join(this.lwrModulesPath, wrapperName);

    if (!fs.existsSync(wrapperPath)) {
      fs.mkdirSync(wrapperPath, { recursive: true });
    }

    // Create JS file with import
    const jsContent = `import { LightningElement } from "lwc";
import ${componentName} from "${namespace}/${componentName}";

export default class ${componentName.charAt(0).toUpperCase() + componentName.slice(1)}Preview extends LightningElement {
  componentConstructor = ${componentName};
}
`;

    // Create HTML file with lwc:dynamic
    const htmlContent = `<template>
  <div class="preview-wrapper">
    <div class="preview-header">
      <h1>⚡ Lightning Web Component Preview</h1>
      <div class="component-name">${namespace}/${componentName}</div>
    </div>
    <div class="component-container">
      <lwc:component lwc:is={componentConstructor}></lwc:component>
    </div>
  </div>
</template>
`;

    // Create CSS file
    const cssContent = `.preview-wrapper {
  min-height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.preview-header {
  background: white;
  padding: 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.preview-header h1 {
  margin: 0 0 8px 0;
  font-size: 24px;
  color: #1a1a1a;
}

.component-name {
  font-family: "Courier New", monospace;
  color: #667eea;
  font-size: 14px;
}

.component-container {
  background: white;
  padding: 40px;
  min-height: 400px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}
`;

    fs.writeFileSync(path.join(wrapperPath, `${wrapperName}.js`), jsContent);
    fs.writeFileSync(path.join(wrapperPath, `${wrapperName}.html`), htmlContent);
    fs.writeFileSync(path.join(wrapperPath, `${wrapperName}.css`), cssContent);

    console.log(`✅ Created preview wrapper: ${wrapperName}`);
  }

  /**
   * Find component in SFDX project structure
   */
  private async findComponentInSfdx(componentName: string): Promise<string | null> {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    
    if (workspaceFolders && workspaceFolders.length > 0) {
      console.log(`📂 Searching in workspace: ${workspaceFolders[0].uri.fsPath}`);
      
      // Search patterns for SFDX structure
      const searchPatterns = [
        `**/force-app/main/default/lwc/${componentName}`,
        `**/lwc/${componentName}`,
        `**/test-lwc/${componentName}`
      ];

      for (const pattern of searchPatterns) {
        const files = await vscode.workspace.findFiles(
          `${pattern}/*.js`,
          '**/node_modules/**'
        );
        
        if (files.length > 0) {
          const componentDir = path.dirname(files[0].fsPath);
          console.log(`✅ Found using pattern: ${pattern}`);
          return componentDir;
        }
      }
    }

    // Fallback: Direct file system search
    const possiblePaths = [
      path.join(process.cwd(), 'force-app', 'main', 'default', 'lwc', componentName),
      path.join(process.cwd(), 'lwc', componentName),
      path.join(process.cwd(), 'test-lwc', componentName),
      path.join(process.cwd(), 'src', 'lwc', componentName)
    ];

    for (const componentPath of possiblePaths) {
      if (fs.existsSync(componentPath)) {
        console.log(`✅ Found at: ${componentPath}`);
        return componentPath;
      }
    }

    return null;
  }

  /**
   * Get preview URL for a component
   */
  public getPreviewUrl(namespace: string, componentName: string): string {
    // Use LWR preview route with dynamic component loading
    return `http://localhost:${this.port}/preview/${namespace}/${componentName}`;
  }
}
