/* eslint @typescript-eslint/no-require-imports: off */
const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

function activate(context) {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const cli = vscode.workspace.getConfiguration('flowboard').get('cliPath', 'flowboard');
  const tasksDir = root ? path.join(root, '.flowboard', 'tasks') : '';
  const treeChanged = new vscode.EventEmitter();
  const provider = {
    onDidChangeTreeData: treeChanged.event,
    getTreeItem(item) { return item; },
    getChildren() {
      if (!tasksDir || !fs.existsSync(tasksDir)) return [];
      return fs.readdirSync(tasksDir).filter((file) => /^([A-Z0-9]+-\d+)\.md$/i.test(file)).map((file) => {
        const key = path.basename(file, '.md').toUpperCase();
        const item = new vscode.TreeItem(key, vscode.TreeItemCollapsibleState.None);
        item.description = 'Buka konteks lokal'; item.command = { command: 'vscode.open', title: 'Buka konteks', arguments: [vscode.Uri.file(path.join(tasksDir, file))] };
        return item;
      });
    },
  };
  context.subscriptions.push(vscode.window.registerTreeDataProvider('flowboard.tasks', provider));
  const runCli = (args) => new Promise((resolve, reject) => execFile(cli, args, { cwd: root }, (error, stdout, stderr) => error ? reject(new Error(stderr || error.message)) : resolve(stdout)));
  context.subscriptions.push(vscode.commands.registerCommand('flowboard.refreshTasks', () => treeChanged.fire(undefined)));
  context.subscriptions.push(vscode.commands.registerCommand('flowboard.context', async () => {
    const key = await vscode.window.showInputBox({ prompt: 'Key item FlowBoard', placeHolder: 'FB-123', validateInput: (value) => /^[A-Z0-9]+-\d+$/i.test(value) ? undefined : 'Gunakan format FB-123.' });
    if (!key) return;
    try { await runCli(['context', key]); treeChanged.fire(undefined); const file = vscode.Uri.file(path.join(tasksDir, `${key.toUpperCase()}.md`)); await vscode.window.showTextDocument(file); }
    catch (error) { vscode.window.showErrorMessage(`FlowBoard: ${error.message}`); }
  }));
  context.subscriptions.push(vscode.commands.registerCommand('flowboard.branch', async () => {
    if (!root) return vscode.window.showErrorMessage('Buka folder proyek terlebih dahulu.');
    const key = await vscode.window.showInputBox({ prompt: 'Key item untuk nama branch', placeHolder: 'FB-123' });
    if (!key || !/^[A-Z0-9]+-\d+$/i.test(key)) return;
    execFile('git', ['switch', '-c', `feature/${key.toLowerCase()}`], { cwd: root }, (error) => error ? vscode.window.showErrorMessage(`Git: ${error.message}`) : vscode.window.showInformationMessage(`Branch feature/${key.toLowerCase()} dibuat.`));
  }));
  for (const [command, cliCommand] of [['flowboard.pull', 'pull'], ['flowboard.push', 'push']]) {
    context.subscriptions.push(vscode.commands.registerCommand(command, async () => {
      try { const output = await runCli([cliCommand]); vscode.window.showInformationMessage(output.trim().slice(0, 250) || `FlowBoard ${cliCommand} selesai.`); }
      catch (error) { vscode.window.showErrorMessage(`FlowBoard: ${error.message}`); }
    }));
  }
}

function deactivate() {}
module.exports = { activate, deactivate };
