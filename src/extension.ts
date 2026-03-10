import * as vscode from 'vscode';
import { ProjectScanner } from './scanners/ProjectScanner';
import { GeminiService } from './generators/GeminiService';
import { CAFileGenerator } from './generators/CAFileGenerator';
import { StatusBar } from './ui/StatusBar';
import { registerCAPreview } from './providers/CADocumentProvider';

export function activate(context: vscode.ExtensionContext) {
  console.log('CodeAtlas is now active!');

  // Status Bar — created and shown immediately on activation
  const statusBar = new StatusBar();
  statusBar.show();

  // ✅ Add to subscriptions so it stays alive the whole session
  context.subscriptions.push(statusBar);

  // Register .ca preview
  registerCAPreview(context);

  // Command 1 — Full Project Docs
  const generateFull = vscode.commands.registerCommand(
    'codeatlas.generateFull',
    async () => {
      const workspaceFolders = vscode.workspace.workspaceFolders;
      if (!workspaceFolders) {
        vscode.window.showErrorMessage('CodeAtlas: No workspace folder open!');
        return;
      }

      const rootPath = workspaceFolders[0].uri.fsPath;

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'CodeAtlas: Generating Full Project Docs...',
          cancellable: false,
        },
        async (progress) => {
          progress.report({ message: 'Scanning project files...' });
          const scanner = new ProjectScanner(rootPath);
          const scannedData = await scanner.scanAll();

          progress.report({ message: `Found ${scannedData.totalFiles} files. Analyzing with AI...` });
          const gemini = new GeminiService();
          const result = await gemini.generateDocs(scannedData);

          progress.report({ message: 'Generating flowchart...' });
          const caGenerator = new CAFileGenerator(rootPath);
          await caGenerator.writeFullProjectDoc(
            result.documentation,
            scannedData,
            result.flowchart
          );

          vscode.window.showInformationMessage(
            `✅ CodeAtlas: Docs + Flowchart generated! Check documentation/${scannedData.targetName}.ca`
          );
        }
      );
    }
  );

  // Command 2 — Specific File or Folder Docs
  const generateSpecific = vscode.commands.registerCommand(
    'codeatlas.generateSpecific',
    async (uri: vscode.Uri) => {
      if (!uri) {
        vscode.window.showErrorMessage('CodeAtlas: Please right-click a file or folder!');
        return;
      }

      const targetPath = uri.fsPath;
      const workspaceFolders = vscode.workspace.workspaceFolders;
      const rootPath = workspaceFolders ? workspaceFolders[0].uri.fsPath : targetPath;

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'CodeAtlas: Generating Documentation...',
          cancellable: false,
        },
        async (progress) => {
          progress.report({ message: 'Scanning target...' });
          const scanner = new ProjectScanner(targetPath);
          const scannedData = await scanner.scanAll();

          progress.report({ message: 'Analyzing with AI...' });
          const gemini = new GeminiService();
          const result = await gemini.generateDocs(scannedData);

          progress.report({ message: 'Generating flowchart...' });
          const caGenerator = new CAFileGenerator(rootPath);
          await caGenerator.writeSpecificDoc(
            result.documentation,
            scannedData,
            targetPath,
            result.flowchart
          );

          vscode.window.showInformationMessage(
            `✅ CodeAtlas: Docs + Flowchart generated! Check documentation/${scannedData.targetName}.ca`
          );
        }
      );
    }
  );

  context.subscriptions.push(generateFull, generateSpecific);
}

export function deactivate() {}