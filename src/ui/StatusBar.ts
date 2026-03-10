import * as vscode from 'vscode';

export class StatusBar implements vscode.Disposable {
  private statusBarItem: vscode.StatusBarItem;

  constructor() {
    this.statusBarItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right,
      100
    );
    this.statusBarItem.text = '$(book) Generate Docs';
    this.statusBarItem.tooltip = 'CodeAtlas: Generate Full Project Documentation';
    this.statusBarItem.command = 'codeatlas.generateFull';
    // Show immediately on creation — no conditions
    this.statusBarItem.show();
  }

  show() {
    this.statusBarItem.show();
  }

  hide() {
    this.statusBarItem.hide();
  }

  dispose() {
    this.statusBarItem.dispose();
  }
}