// Generates HTML pages from the REAL core modules (used for store screenshots only).
const fs = require('fs'), path = require('path');
const out = process.argv[2];
const { scanText } = require('../out/src/core/parser');
const { groupItems, priorityLabel, countByPriority } = require('../out/src/core/group');
const { exportMarkdown } = require('../out/src/core/markdown');
const { escapeHtml } = { escapeHtml: (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') };
const files = {
  'src/api/client.ts': `export async function fetchUser(id: string) {
  // TODO(p1): add retry with backoff
  const r = await fetch('/u/' + id);
  // FIXME[high] crashes when the body is empty
  return r.json();
}
// NOTE: response shape is documented in docs/api.md
`,
  'src/ui/Table.tsx': `// TODO!! virtualize rows, 10k rows freeze the tab
export function Table() {
  /* HACK: force layout before measuring */
  return null; // TODO(alice): empty state
}
`,
  'src/db/migrate.py': `# BUG(p2): rollback leaves orphan rows
# TODO(p3): switch to batch inserts
def run():
    pass  # REVIEW(p2): check lock timeout
`,
  'scripts/build.sh': `# TODO: cache node_modules between runs
# NOTE(bob): keep in sync with CI
`,
};
let items = [];
for (const [f, t] of Object.entries(files)) items = items.concat(scanText(t, f, { customTags: ['REVIEW'] }));
fs.writeFileSync(path.join(out, 'items.json'), JSON.stringify(items, null, 1));
const colors = { high: '#f14c4c', medium: '#cca700', low: '#75beff', none: '#858585' };
const tree = (mode, title) => {
  let h = `<div class="pane"><div class="ph">${title}</div>`;
  for (const g of groupItems(items, mode, true)) {
    h += `<div class="g">&#9662; ${escapeHtml(g.label)} <span class="c">${g.items.length}</span></div>`;
    for (const it of g.items) {
      const pr = it.priority !== 'none' ? ` [${priorityLabel(it.priority)}]` : '';
      h += `<div class="i"><span class="d" style="background:${colors[it.priority]}"></span><b>${it.tag}</b>${pr}: ${escapeHtml(it.text || '(no text)')} <span class="s">${escapeHtml(it.file)}:${it.line + 1}</span></div>`;
    }
  }
  return h + '</div>';
};
const css = `<style>body{margin:0;background:#1e1e1e;color:#ccc;font:13px Segoe UI,sans-serif}.row{display:flex;height:100vh}.pane{width:50%;box-sizing:border-box;border-right:1px solid #333;overflow:hidden}
.ph{background:#252526;padding:7px 14px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#bbb}.g{padding:5px 14px;font-weight:600;color:#e0e0e0;background:#2a2d2e}.c{background:#4d4d4d;border-radius:8px;padding:0 7px;font-size:11px;margin-left:6px}
.i{padding:3px 14px 3px 30px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.i b{color:#9cdcfe}.s{color:#858585;margin-left:8px;font-size:12px}.d{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:8px}
pre{margin:0;padding:12px 16px;font:12.5px Consolas,monospace;line-height:1.5;white-space:pre-wrap;color:#d4d4d4}.pane2{width:50%;box-sizing:border-box}</style>`;
fs.writeFileSync(path.join(out, 'tree.html'), `<!DOCTYPE html><meta charset=utf-8>${css}<div class="row">${tree('priority', 'Todo Tree Pro - grouped by priority (Pro)')}${tree('file', 'Grouped by file (free)')}</div>`);
const md = exportMarkdown(items, { title: 'TODO report - sample-project', date: '2026-12-15', groupBy: 'priority' });
fs.writeFileSync(path.join(out, 'report.md'), md);
fs.writeFileSync(path.join(out, 'report.html'), `<!DOCTYPE html><meta charset=utf-8>${css}<div class="row"><div class="pane2"><div class="ph">todo-report.md  (exportMarkdown output, raw)</div><pre>${escapeHtml(md)}</pre></div><div class="pane2"><div class="ph">Items found in the sample files (parser output)</div><pre>${escapeHtml(items.map((i) => `${i.file}:${i.line + 1}  ${i.tag.padEnd(6)} ${i.priority.padEnd(6)} ${i.assignee ? '@' + i.assignee + ' ' : ''}${i.text}`).join('\n'))}</pre></div></div>`);
