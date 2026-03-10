import * as vscode from 'vscode';
import * as fs from 'fs';

export class CADocumentProvider implements vscode.TextDocumentContentProvider {
  static scheme = 'codeatlas';

  provideTextDocumentContent(uri: vscode.Uri): string {
    const filePath = uri.fsPath;
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath, 'utf-8');
    }
    return '';
  }
}

// ── Extract any section by tag ──
function extractSection(content: string, tag: string): string {
  if (tag === 'modules') {
    const start = content.indexOf('@modules');
    const end = content.lastIndexOf('@end');
    if (start !== -1 && end !== -1 && end > start) {
      return content.slice(start + 8, end).trim();
    }
    return '';
  }
  const match = content.match(new RegExp(`@${tag}\\s*([\\s\\S]*?)@end`));
  return match ? match[1].trim() : '';
}

function extractFlowchart(content: string): string {
  const match = content.match(/@flowchart\s*([\s\S]*?)@end/);
  return match ? match[1].trim() : '';
}

function extractMeta(content: string): Record<string, string> {
  const meta: Record<string, string> = {};
  const lines = content.split('\n');
  for (const line of lines) {
    const match = line.match(/^@(\w+)\s+(.+)$/);
    if (match && !['overview','abstraction','features','architecture','modules','dataflow','stats','flowchart','end','module','files','desc','pattern','frontend','backend','database','ai','complexity'].includes(match[1])) {
      meta[match[1]] = match[2].trim();
    }
  }
  return meta;
}

// ── formatSection: merges multi-line bullets AND plain paragraphs ──
function formatSection(content: string): string {
  const lines = content.split('\n');
  const blocks: string[] = [];

  type BlockType = 'bullet' | 'plain' | 'tag' | null;
  let currentType: BlockType = null;
  let currentText = '';

  const flush = () => {
    if (!currentText.trim()) return;
    if (currentType === 'bullet') {
      blocks.push(
        `<div style="display:block;width:100%;text-align:justify;text-justify:inter-word;margin-bottom:14px;">` +
        `<span class="feat-bullet">—</span> ${currentText.trim()}` +
        `</div>`
      );
    } else if (currentType === 'plain') {
      blocks.push(
        `<div style="display:block;width:100%;text-align:justify;text-justify:inter-word;margin-bottom:14px;">${currentText.trim()}</div>`
      );
    }
    currentText = '';
    currentType = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();

    // Empty line = paragraph break
    if (trimmed === '') {
      flush();
      continue;
    }

    // @tag line — always its own block
    if (trimmed.startsWith('@')) {
      flush();
      const tag = trimmed.match(/^@(\w+)/)?.[1] || '';
      const val = trimmed.replace(/^@\w+\s*/, '');
      blocks.push(
        `<div style="display:block;width:100%;margin-bottom:4px;">` +
        `<span class="tag">@${tag}</span>` +
        `${val ? ` <span class="val">${val}</span>` : ''}` +
        `</div>`
      );
      continue;
    }

    // Bullet line — start a new bullet block
    if (trimmed.startsWith('- ')) {
      flush();
      currentType = 'bullet';
      currentText = trimmed.slice(2);
      continue;
    }

    // Plain line — if already in a block (bullet or plain), merge as continuation
    // If it looks like a "new paragraph starter" (e.g. "Step X", "Note:", capital word + colon),
    // flush first then start a new plain block
    const isNewParagraphStart = /^(Step\s+\d+|Note:|To\s|The\s|When\s|If\s|This\s|Each\s)/i.test(trimmed);

    if (currentType === null || isNewParagraphStart) {
      flush();
      currentType = 'plain';
      currentText = trimmed;
    } else {
      // Continuation — append with a space
      currentText += ' ' + trimmed;
    }
  }

  flush();
  return blocks.join('');
}

// ── Parse @modules into structured list ──
function parseModules(modulesContent: string): Array<{ folder: string; files: string[] }> {
  const modules: Array<{ folder: string; files: string[] }> = [];
  const lines = modulesContent.split('\n');

  let currentFolder = '';
  let currentFiles: string[] = [];

  lines.forEach(line => {
    const trimmed = line.trim();
    if (trimmed.startsWith('@module ')) {
      if (currentFolder) {
        modules.push({ folder: currentFolder, files: currentFiles });
      }
      currentFolder = trimmed.replace('@module ', '').trim();
      currentFiles = [];
    } else if (trimmed.startsWith('@files ')) {
      const filesStr = trimmed.replace('@files ', '').trim();
      currentFiles = filesStr.split(',').map(f => f.trim()).filter(Boolean);
    }
  });

  if (currentFolder) {
    modules.push({ folder: currentFolder, files: currentFiles });
  }

  return modules;
}

// ── Build modules HTML ──
function buildModulesHtml(modulesContent: string): string {
  const modules = parseModules(modulesContent);
  if (modules.length === 0) return `<div class="section-content">${modulesContent}</div>`;

  return modules.map(mod => `
    <div class="module-block">
      <div class="module-name">
        <span class="tag">@module</span> <span class="module-title">${mod.folder}</span>
      </div>
      ${mod.files.length > 0 ? `
        <div class="module-files">
          ${mod.files.map(f => `<span class="file-pill">${f}</span>`).join('')}
        </div>
      ` : ''}
    </div>
  `).join('');
}

function buildWebviewHtml(content: string, meta: Record<string, string>): string {
  const overview = extractSection(content, 'overview');
  const abstraction = extractSection(content, 'abstraction');
  const features = extractSection(content, 'features');
  const architecture = extractSection(content, 'architecture');
  const modules = extractSection(content, 'modules');
  const dataflow = extractSection(content, 'dataflow');
  const stats = extractSection(content, 'stats');
  const flowchart = extractFlowchart(content);
  const name = meta.project || meta.file || 'CodeAtlas';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>${name}</title>
<script src="https://cdnjs.cloudflare.com/ajax/libs/mermaid/10.6.1/mermaid.min.js"></script>
<style>
  @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=Inter:wght@300;400;500;600&display=swap');

  * { margin: 0; padding: 0; box-sizing: border-box; }

  body {
    background: #0d0d0d;
    color: #ccc;
    font-family: 'Inter', sans-serif;
    padding: 28px 28px;
    max-width: 100%;
    width: 100%;
    box-sizing: border-box;
  }

  .header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    margin-bottom: 36px;
    padding-bottom: 20px;
    border-bottom: 1px solid #1e1e1e;
    flex-wrap: wrap;
    gap: 16px;
  }

  .badge {
    display: inline-block;
    background: #1a1a1a;
    border: 1px solid #2d6a4f;
    color: #52b788;
    font-family: 'JetBrains Mono', monospace;
    font-size: 10px;
    padding: 3px 10px;
    border-radius: 20px;
    letter-spacing: 0.1em;
    margin-bottom: 10px;
  }

  .title {
    font-size: 28px;
    font-weight: 600;
    color: #fff;
    letter-spacing: -0.5px;
  }

  .pills {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: flex-start;
    padding-top: 4px;
  }

  .pill {
    background: #161616;
    border: 1px solid #222;
    color: #555;
    font-family: 'JetBrains Mono', monospace;
    font-size: 11px;
    padding: 4px 10px;
    border-radius: 4px;
  }

  .pill span { color: #52b788; }

  .section { margin-bottom: 28px; }

  .section-label {
    font-family: 'JetBrains Mono', monospace;
    font-size: 10px;
    color: #333;
    text-transform: uppercase;
    letter-spacing: 0.2em;
    margin-bottom: 10px;
    display: flex;
    align-items: center;
  }

  .section-label::after {
    content: '';
    flex: 1;
    height: 1px;
    background: #1a1a1a;
  }

  .section-content {
    font-size: 13.5px;
    line-height: 1.85;
    color: #aaa;
    white-space: normal;
    font-family: 'JetBrains Mono', monospace;
    text-align: justify;
    text-justify: inter-word;
    display: block;
    width: 100%;
  }

  .tag { color: #52b788; }
  .val { color: #74c0fc; }
  .feat-bullet { color: #52b788; margin-right: 6px; }

  /* Module blocks */
  .module-block {
    background: #111;
    border: 1px solid #1e1e1e;
    border-left: 2px solid #2d6a4f;
    border-radius: 6px;
    padding: 12px 16px;
    margin-bottom: 10px;
  }

  .module-name {
    font-family: 'JetBrains Mono', monospace;
    font-size: 13px;
    margin-bottom: 8px;
  }

  .module-title {
    color: #74c0fc;
    font-weight: 600;
  }

  .module-files {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
  }

  .file-pill {
    background: #0d1a12;
    border: 1px solid #1e3a2f;
    color: #52b788;
    font-family: 'JetBrains Mono', monospace;
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 4px;
  }

  .stats-bar {
    display: flex;
    gap: 24px;
    background: #111;
    border: 1px solid #1e1e1e;
    border-radius: 8px;
    padding: 16px 20px;
    flex-wrap: wrap;
  }

  .stat { display: flex; flex-direction: column; gap: 3px; }

  .stat-label {
    font-size: 10px;
    color: #333;
    font-family: 'JetBrains Mono', monospace;
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }

  .stat-value {
    font-size: 16px;
    font-weight: 600;
    color: #52b788;
    font-family: 'JetBrains Mono', monospace;
  }

  .flowchart-wrap {
    background: #0a1a12;
    border: 1px solid #1e3a2f;
    border-radius: 12px;
    padding: 36px 24px;
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 300px;
    overflow-x: auto;
  }

  .mermaid {
    display: flex;
    justify-content: center;
    width: 100%;
  }

  .error-box {
    background: #1a0a0a;
    border: 1px solid #6a2d2d;
    border-radius: 8px;
    padding: 14px 18px;
    color: #f87171;
    font-family: 'JetBrains Mono', monospace;
    font-size: 12px;
  }
</style>
</head>
<body>

<div class="header">
  <div>
    <div class="badge">@codeatlas v2.1</div>
    <div class="title">${name}</div>
  </div>
  <div class="pills">
    ${meta.type ? `<div class="pill">type <span>${meta.type}</span></div>` : ''}
    ${meta.files ? `<div class="pill">files <span>${meta.files}</span></div>` : ''}
    ${meta.lines ? `<div class="pill">lines <span>${meta.lines}</span></div>` : ''}
    ${meta.language ? `<div class="pill">lang <span>${meta.language}</span></div>` : ''}
    ${meta.generated ? `<div class="pill">generated <span>${meta.generated.split('T')[0]}</span></div>` : ''}
  </div>
</div>

${overview ? `<div class="section"><div class="section-label">Overview</div><div class="section-content">${overview}</div></div>` : ''}
${abstraction ? `<div class="section"><div class="section-label">Abstraction</div><div class="section-content">${abstraction}</div></div>` : ''}
${features ? `<div class="section"><div class="section-label">Features</div><div class="section-content">${formatSection(features)}</div></div>` : ''}
${architecture ? `<div class="section"><div class="section-label">Architecture</div><div class="section-content">${formatSection(architecture)}</div></div>` : ''}

${modules ? `
<div class="section">
  <div class="section-label">Modules</div>
  <div>${buildModulesHtml(modules)}</div>
</div>` : ''}

${dataflow ? `<div class="section"><div class="section-label">Dataflow</div><div class="section-content">${formatSection(dataflow)}</div></div>` : ''}

${stats ? `
<div class="section">
  <div class="section-label">Stats</div>
  <div class="stats-bar">
    ${stats.split('\n').filter(l => l.startsWith('@')).map(l => {
      const m = l.match(/^@(\w+)\s+(.+)$/);
      return m ? `<div class="stat"><div class="stat-label">${m[1]}</div><div class="stat-value">${m[2]}</div></div>` : '';
    }).join('')}
  </div>
</div>` : ''}

${flowchart ? `
<div class="section">
  <div class="section-label">Flowchart</div>
  <div class="flowchart-wrap">
    <div class="mermaid" id="fc">${flowchart}</div>
  </div>
</div>` : ''}

<script>
  mermaid.initialize({
    startOnLoad: false,
    theme: 'dark',
    themeVariables: {
      primaryColor: '#1e3a2f',
      primaryTextColor: '#d8f3dc',
      primaryBorderColor: '#2d6a4f',
      lineColor: '#52b788',
      secondaryColor: '#1a2a3a',
      tertiaryColor: '#111',
      background: '#0d0d0d',
      mainBkg: '#161616',
      nodeBorder: '#2d6a4f',
      fontFamily: 'JetBrains Mono',
      fontSize: '13px',
      nodeTextColor: '#d8f3dc'
    },
    flowchart: { curve: 'basis', padding: 24, nodeSpacing: 50, rankSpacing: 50, useMaxWidth: true }
  });

  async function render() {
    const el = document.getElementById('fc');
    if (!el) return;
    try {
      const { svg } = await mermaid.render('fc-svg', el.textContent.trim());
      el.innerHTML = svg;
    } catch(e) {
      el.innerHTML = '<div class="error-box">⚠ ' + e.message + '</div>';
    }
  }
  render();
</script>
</body>
</html>`;
}

export function registerCAPreview(context: vscode.ExtensionContext) {
  const provider = new CADocumentProvider();
  const openedPanels = new Map<string, vscode.WebviewPanel>();

  context.subscriptions.push(
    vscode.workspace.registerTextDocumentContentProvider(
      CADocumentProvider.scheme,
      provider
    )
  );

  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(async (editor) => {
      if (!editor) return;
      if (!editor.document.fileName.endsWith('.ca')) return;

      const filePath = editor.document.fileName;

      if (openedPanels.has(filePath)) {
        openedPanels.get(filePath)!.reveal(vscode.ViewColumn.One);
        const tabs = vscode.window.tabGroups.all.flatMap(g => g.tabs);
        const caTab = tabs.find(t =>
          t.input instanceof vscode.TabInputText &&
          t.input.uri.fsPath === filePath
        );
        if (caTab) {
          await vscode.window.tabGroups.close(caTab);
        }
        return;
      }

      const content = editor.document.getText();
      const meta = extractMeta(content);
      const name = meta.project || meta.file || 'CodeAtlas';

      const tabsBefore = vscode.window.tabGroups.all.flatMap(g => g.tabs);
      const caTab = tabsBefore.find(t =>
        t.input instanceof vscode.TabInputText &&
        t.input.uri.fsPath === filePath
      );

      const panel = vscode.window.createWebviewPanel(
        'codeatlasView',
        `⬡ ${name}`,
        vscode.ViewColumn.One,
        {
          enableScripts: true,
          retainContextWhenHidden: true,
          localResourceRoots: []
        }
      );

      panel.webview.html = buildWebviewHtml(content, meta);
      openedPanels.set(filePath, panel);

      panel.onDidDispose(() => {
        openedPanels.delete(filePath);
      });

      if (caTab) {
        await vscode.window.tabGroups.close(caTab);
      }
    })
  );
}