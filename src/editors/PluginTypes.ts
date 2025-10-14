import * as vscode from 'vscode';

export interface MetadataEditorPlugin {
  id: string;
  displayName: string;
  filePattern: string | string[];
  viewType: string;
  priority?: 'default' | 'option';
  register(context: vscode.ExtensionContext): vscode.Disposable;
  getProvider?(): vscode.CustomTextEditorProvider | any;
  enableContainer?: boolean;
}


