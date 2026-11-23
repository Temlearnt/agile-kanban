/* eslint @typescript-eslint/no-require-imports: off */
const vscode = require('vscode');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function activate(context) {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const cfg = () => vscode.workspace.getConfiguration('flowboard');
  const cli = () => cfg().get('cliPath', 'flowboard');
  const tasksDir = root ? path.join(root, '.flowboard', 'tasks') : '';

  const resolveApiCreds = () => {
    const auth = readJsonSafe(path.join(os.homedir(), '.flowboard', 'auth.json'));
    const sysCfg = readJsonSafe(path.join(os.homedir(), '.flowboard', 'config.json'));
    const proj = root ? readJsonSafe(path.join(root, '.kanban', 'project.json')) : null;
    const siteUrl = (cfg().get('siteUrl', '') || process.env.FLOWBOARD_SITE_URL || sysCfg?.siteUrl || auth?.siteUrl || '').replace(/\/+$/, '');
    const token = cfg().get('token', '') || process.env.FLOWBOARD_TOKEN || auth?.patToken || auth?.session?.access_token || '';
    return { siteUrl, token, projectKey: proj?.key || '' };
  };

  const treeChanged = new vscode.EventEmitter();
  const provider = {
    onDidChangeTreeData: treeChanged.event,
    getTreeItem(item) { return item; },
    async getChildren() {
      const { siteUrl, token, projectKey } = resolveApiCreds();
      if (siteUrl && token && projectKey && typeof fetch === 'function') {
        try {
          const res = await fetch(`${siteUrl}/api/items?project=${encodeURIComponent(projectKey)}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const body = await res.json();
            const items = Array.isArray(body.items) ? body.items.slice(0, 40) : [];
            if (items.length > 0) {
              return items.map((entry) => {
                const label = `${entry.key} · ${entry.title}`;
                const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
                item.description = `[${entry.status}] ${entry.priority}`;
                item.tooltip = `${entry.key} (${entry.type})\nStatus: ${entry.status}\nPriority: ${entry.priority}`;
                const localMd = tasksDir ? path.join(tasksDir, `${String(entry.key).toUpperCase()}.md`) : '';
                if (localMd && fs.existsSync(localMd)) {
                  item.command = { command: 'vscode.open', title: 'Buka konteks', arguments: [vscode.Uri.file(localMd)] };
                } else {
                  item.command = { command: 'flowboard.context', title: 'Unduh konteks', arguments: [entry.key] };
                }
                return item;
              });
            }
          }
        } catch {
          // fallback to local markdown files
        }
      }

      if (!tasksDir || !fs.existsSync(tasksDir)) return [];
      return fs.readdirSync(tasksDir).filter((file) => /^([A-Z0-9]+-\d+)\.md$/i.test(file)).map((file) => {
        const key = path.basename(file, '.md').toUpperCase();
        const item = new vscode.TreeItem(key, vscode.TreeItemCollapsibleState.None);
        item.description = 'Buka konteks lokal';
        item.command = { command: 'vscode.open', title: 'Buka konteks', arguments: [vscode.Uri.file(path.join(tasksDir, file))] };
        return item;
      });
    },
  };

  context.subscriptions.push(vscode.window.registerTreeDataProvider('flowboard.tasks', provider));
  const runCli = (args) =>
    new Promise((resolve, reject) =>
      execFile(cli(), args, { cwd: root }, (error, stdout, stderr) =>
        error ? reject(new Error(stderr || error.message)) : resolve(stdout)
      )
    );

  context.subscriptions.push(vscode.commands.registerCommand('flowboard.refreshTasks', () => treeChanged.fire(undefined)));

  context.subscriptions.push(vscode.commands.registerCommand('flowboard.context', async (preselectedKey) => {
    const key = typeof preselectedKey === 'string' && preselectedKey
      ? preselectedKey
      : await vscode.window.showInputBox({
          prompt: 'Key item FlowBoard',
          placeHolder: 'FB-123',
          validateInput: (value) => (/^[A-Z0-9]+-\d+$/i.test(value) ? undefined : 'Gunakan format FB-123.'),
        });
    if (!key) return;
    try {
      await runCli(['context', key]);
      treeChanged.fire(undefined);
      const file = vscode.Uri.file(path.join(tasksDir, `${key.toUpperCase()}.md`));
      await vscode.window.showTextDocument(file);
    } catch (error) {
      vscode.window.showErrorMessage(`FlowBoard: ${error.message}`);
    }
  }));

  context.subscriptions.push(vscode.commands.registerCommand('flowboard.moveStatus', async () => {
    const itemKey = await vscode.window.showInputBox({ prompt: 'Key item yang akan dipindah', placeHolder: 'FB-123' });
    if (!itemKey) return;
    const columnId = await vscode.window.showQuickPick(['backlog', 'todo', 'in_progress', 'review', 'done'], {
      placeHolder: 'Pilih kolom status tujuan',
    });
    if (!columnId) return;
    const { siteUrl, token, projectKey } = resolveApiCreds();
    if (siteUrl && token && projectKey && typeof fetch === 'function') {
      try {
        const res = await fetch(`${siteUrl}/api/items`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ project: projectKey, itemKey, columnId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        treeChanged.fire(undefined);
        vscode.window.showInformationMessage(`FlowBoard: ${itemKey} dipindah ke ${columnId}.`);
        return;
      } catch (err) {
        vscode.window.showErrorMessage(`FlowBoard: ${err.message}`);
        return;
      }
    }
    try {
      const out = await runCli(['task', 'move', itemKey, columnId]);
      treeChanged.fire(undefined);
      vscode.window.showInformationMessage(out.trim() || `${itemKey} dipindah ke ${columnId}.`);
    } catch (err) {
      vscode.window.showErrorMessage(`FlowBoard: ${err.message}`);
    }
  }));

  context.subscriptions.push(vscode.commands.registerCommand('flowboard.copyMcpConfig', async () => {
    const { siteUrl, projectKey } = resolveApiCreds();
    const snippet = JSON.stringify(
      {
        mcpServers: {
          flowboard: {
            command: 'node',
            args: [path.join(root || '.', 'mcp', 'server.mjs')],
            env: {
              FLOWBOARD_SITE_URL: siteUrl || 'https://flowboard.example.com',
              FLOWBOARD_PROJECT: projectKey || 'your-project-key',
              FLOWBOARD_TOKEN: 'fb_pat_REPLACE_WITH_YOUR_TOKEN',
            },
          },
        },
      },
      null,
      2
    );
    await vscode.env.clipboard.writeText(snippet);
    vscode.window.showInformationMessage('Konfigurasi MCP FlowBoard disalin ke clipboard.');
  }));

  context.subscriptions.push(vscode.commands.registerCommand('flowboard.branch', async () => {
    if (!root) return vscode.window.showErrorMessage('Buka folder proyek terlebih dahulu.');
    const key = await vscode.window.showInputBox({ prompt: 'Key item untuk nama branch', placeHolder: 'FB-123' });
    if (!key || !/^[A-Z0-9]+-\d+$/i.test(key)) return;
    execFile('git', ['switch', '-c', `feature/${key.toLowerCase()}`], { cwd: root }, (error) =>
      error
        ? vscode.window.showErrorMessage(`Git: ${error.message}`)
        : vscode.window.showInformationMessage(`Branch feature/${key.toLowerCase()} dibuat.`)
    );
  }));

  for (const [command, cliCommand] of [
    ['flowboard.pull', 'pull'],
    ['flowboard.push', 'push'],
  ]) {
    context.subscriptions.push(vscode.commands.registerCommand(command, async () => {
      try {
        const output = await runCli([cliCommand]);
        treeChanged.fire(undefined);
        vscode.window.showInformationMessage(output.trim().slice(0, 250) || `FlowBoard ${cliCommand} selesai.`);
      } catch (error) {
        vscode.window.showErrorMessage(`FlowBoard: ${error.message}`);
      }
    }));
  }
}

function deactivate() {}
module.exports = { activate, deactivate };
