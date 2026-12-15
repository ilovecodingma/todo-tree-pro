import * as vscode from 'vscode';
import { countByPriority, groupItems, priorityLabel } from './core/group';
import { isValidKey } from './core/license';
import { exportMarkdown } from './core/markdown';
import { isScannable, scanText } from './core/parser';
import { GroupBy, TodoGroup, TodoItem } from './core/types';

const KEY_EMAIL = 'todoTreePro.email';
const KEY_KEY = 'todoTreePro.key';

type Node = { kind: 'group'; group: TodoGroup } | { kind: 'item'; item: TodoItem };

class TodoProvider implements vscode.TreeDataProvider<Node> {
  private readonly emitter = new vscode.EventEmitter<Node | undefined>();
  readonly onDidChangeTreeData = this.emitter.event;
  items: TodoItem[] = [];
  groups: TodoGroup[] = [];
  errors: string[] = [];

  constructor(private readonly isPro: () => boolean) {}

  mode(): GroupBy {
    const m = vscode.workspace.getConfiguration('todoTreePro').get<GroupBy>('groupBy', 'file');
    return m === 'priority' && !this.isPro() ? 'file' : m;
  }

  regroup(): void {
    this.groups = groupItems(this.items, this.mode(), this.isPro());
    this.emitter.fire(undefined);
  }

  async scan(): Promise<void> {
    const cfg = vscode.workspace.getConfiguration('todoTreePro');
    const exclude = cfg.get<string>('exclude', '**/{node_modules,.git}/**');
    const maxFiles = cfg.get<number>('maxFiles', 5000);
    const maxBytes = cfg.get<number>('maxFileSizeKb', 512) * 1024;
    const custom = this.isPro() ? cfg.get<string[]>('customTags', []) : [];
    const files = await vscode.workspace.findFiles('**/*', exclude, maxFiles);
    const dec = new TextDecoder('utf-8');
    const found: TodoItem[] = [];
    for (const uri of files) {
      if (!isScannable(uri.fsPath)) continue;
      try {
        const bytes = await vscode.workspace.fs.readFile(uri);
        if (bytes.length > maxBytes || bytes.subarray(0, 4096).includes(0)) continue;
        found.push(...scanText(dec.decode(bytes), vscode.workspace.asRelativePath(uri, false), { customTags: custom }));
      } catch {
        // unreadable file: skip
      }
    }
    this.items = found;
    this.regroup();
  }

  getTreeItem(n: Node): vscode.TreeItem {
    if (n.kind === 'group') {
      const t = new vscode.TreeItem(`${n.group.label} (${n.group.items.length})`, vscode.TreeItemCollapsibleState.Expanded);
      t.contextValue = 'group';
      return t;
    }
    const it = n.item;
    const t = new vscode.TreeItem(`${it.tag}${it.priority !== 'none' ? ' [' + priorityLabel(it.priority) + ']' : ''}: ${it.text || '(no text)'}`);
    t.description = `${it.file}:${it.line + 1}`;
    t.tooltip = `${it.file}:${it.line + 1}${it.assignee ? ' - ' + it.assignee : ''}`;
    t.iconPath = new vscode.ThemeIcon(it.priority === 'high' ? 'error' : it.priority === 'medium' ? 'warning' : 'circle-outline');
    t.command = { command: 'todoTreePro.open', title: 'Open', arguments: [it] };
    return t;
  }

  getChildren(n?: Node): Node[] {
    if (!n) return this.groups.map((g) => ({ kind: 'group', group: g }));
    if (n.kind === 'group') return n.group.items.map((i) => ({ kind: 'item', item: i }));
    return [];
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const isPro = () => isValidKey(context.globalState.get<string>(KEY_EMAIL, ''), context.globalState.get<string>(KEY_KEY, ''));
  const provider = new TodoProvider(isPro);
  const view = vscode.window.createTreeView('todoTreePro.view', { treeDataProvider: provider });
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 10);
  status.command = 'todoTreePro.refresh';
  status.show();
  context.subscriptions.push(view, status);

  const updateStatus = () => {
    const c = countByPriority(provider.items);
    status.text = `$(checklist) ${provider.items.length}`;
    status.tooltip = `Todo Tree Pro: ${provider.items.length} items (High ${c.high}, Medium ${c.medium}, Low ${c.low}). Click to refresh.`;
    view.description = `${provider.items.length}`;
  };

  let timer: NodeJS.Timeout | undefined;
  const refresh = async () => {
    status.text = '$(sync~spin) Scanning';
    await provider.scan();
    updateStatus();
  };
  const refreshSoon = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void refresh(), 800);
  };

  const reg = (id: string, fn: (...a: any[]) => unknown) => context.subscriptions.push(vscode.commands.registerCommand(id, fn));

  reg('todoTreePro.refresh', refresh);
  reg('todoTreePro.open', async (it: TodoItem) => {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders) return;
    const uri = vscode.Uri.joinPath(folders[0].uri, it.file);
    const doc = await vscode.workspace.openTextDocument(uri);
    const pos = new vscode.Position(it.line, it.column);
    await vscode.window.showTextDocument(doc, { selection: new vscode.Range(pos, pos) });
  });
  reg('todoTreePro.groupBy', async () => {
    const pick = await vscode.window.showQuickPick(
      [
        { label: 'File', value: 'file' },
        { label: 'Tag', value: 'tag' },
        { label: isPro() ? 'Priority' : 'Priority (Pro)', value: 'priority' },
      ],
      { placeHolder: 'Group items by' }
    );
    if (!pick) return;
    if (pick.value === 'priority' && !isPro()) {
      void vscode.window.showInformationMessage('Priority grouping is a Pro feature.', 'Activate license').then((a) => {
        if (a) void vscode.commands.executeCommand('todoTreePro.activate');
      });
      return;
    }
    await vscode.workspace.getConfiguration('todoTreePro').update('groupBy', pick.value, vscode.ConfigurationTarget.Workspace);
    provider.regroup();
  });
  reg('todoTreePro.export', async () => {
    if (!isPro()) {
      const a = await vscode.window.showInformationMessage('Markdown export is a Pro feature.', 'Activate license');
      if (a) await vscode.commands.executeCommand('todoTreePro.activate');
      return;
    }
    const name = vscode.workspace.name ?? 'workspace';
    const md = exportMarkdown(provider.items, {
      title: `TODO report - ${name}`,
      date: new Date().toISOString().slice(0, 10),
      groupBy: provider.mode(),
    });
    const doc = await vscode.workspace.openTextDocument({ content: md, language: 'markdown' });
    await vscode.window.showTextDocument(doc);
  });
  reg('todoTreePro.activate', async () => {
    const email = await vscode.window.showInputBox({ prompt: 'E-mail address used for the purchase', ignoreFocusOut: true });
    if (!email) return;
    const key = await vscode.window.showInputBox({ prompt: 'License key (XXXXX-XXXXX-XXXXX-XXXXX)', ignoreFocusOut: true });
    if (!key) return;
    if (isValidKey(email, key)) {
      await context.globalState.update(KEY_EMAIL, email.trim());
      await context.globalState.update(KEY_KEY, key.trim());
      void vscode.window.showInformationMessage('Todo Tree Pro activated. Thank you!');
      await refresh();
    } else {
      void vscode.window.showErrorMessage('License key does not match this e-mail address.');
    }
  });

  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument(refreshSoon),
    vscode.workspace.onDidCreateFiles(refreshSoon),
    vscode.workspace.onDidDeleteFiles(refreshSoon),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('todoTreePro')) refreshSoon();
    })
  );
  void refresh();
}

export function deactivate(): void {}
