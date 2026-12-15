import { countByPriority, groupItems, priorityLabel } from './group';
import { GroupBy, TodoItem } from './types';

export interface ExportOptions {
  title?: string;
  /** ISO date string shown in the report header. */
  date?: string;
  groupBy?: GroupBy;
}

function esc(s: string): string {
  return s.replace(/\|/g, '\\|');
}

/** Render a Markdown report. File paths in items should already be workspace-relative. */
export function exportMarkdown(items: TodoItem[], opts: ExportOptions = {}): string {
  const mode = opts.groupBy ?? 'priority';
  const c = countByPriority(items);
  const lines: string[] = [];
  lines.push(`# ${opts.title ?? 'TODO report'}`, '');
  if (opts.date) lines.push(`Generated: ${opts.date}`, '');
  lines.push(
    `Total: **${items.length}** (High ${c.high}, Medium ${c.medium}, Low ${c.low}, No priority ${c.none})`,
    ''
  );
  if (items.length === 0) {
    lines.push('No items found.', '');
    return lines.join('\n');
  }
  for (const g of groupItems(items, mode, true)) {
    lines.push(`## ${g.label} (${g.items.length})`, '');
    lines.push('| Tag | Priority | Location | Text |', '|---|---|---|---|');
    for (const it of g.items) {
      const who = it.assignee ? ` (@${it.assignee})` : '';
      lines.push(`| ${it.tag} | ${priorityLabel(it.priority)} | ${esc(it.file)}:${it.line + 1} | ${esc(it.text || '-')}${esc(who)} |`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
