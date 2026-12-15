import { PRIORITY_ORDER } from './parser';
import { GroupBy, Priority, TodoGroup, TodoItem } from './types';

const PRIORITY_LABEL: Record<Priority, string> = { high: 'High', medium: 'Medium', low: 'Low', none: 'No priority' };

export function priorityLabel(p: Priority): string {
  return PRIORITY_LABEL[p];
}

function cmpItems(a: TodoItem, b: TodoItem): number {
  const pa = PRIORITY_ORDER.indexOf(a.priority);
  const pb = PRIORITY_ORDER.indexOf(b.priority);
  if (pa !== pb) return pa - pb;
  if (a.file !== b.file) return a.file < b.file ? -1 : 1;
  return a.line - b.line;
}

/** Group items. `priority` (Pro) falls back to `file` if allowPriority is false. */
export function groupItems(items: TodoItem[], mode: GroupBy, allowPriority = true): TodoGroup[] {
  const m: GroupBy = mode === 'priority' && !allowPriority ? 'file' : mode;
  const map = new Map<string, TodoItem[]>();
  for (const it of items) {
    const key = m === 'priority' ? priorityLabel(it.priority) : m === 'file' ? it.file : it.tag;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(it);
  }
  let groups: TodoGroup[] = [...map.entries()].map(([label, its]) => ({ label, items: its }));
  if (m === 'priority') {
    const order = PRIORITY_ORDER.map(priorityLabel);
    groups.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
    groups.forEach((g) => g.items.sort(cmpItems));
  } else if (m === 'file') {
    groups.sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
    groups.forEach((g) => g.items.sort((a, b) => a.line - b.line));
  } else {
    groups.sort((a, b) => b.items.length - a.items.length || (a.label < b.label ? -1 : 1));
    groups.forEach((g) => g.items.sort(cmpItems));
  }
  return groups;
}

export function countByPriority(items: TodoItem[]): Record<Priority, number> {
  const c: Record<Priority, number> = { high: 0, medium: 0, low: 0, none: 0 };
  for (const it of items) c[it.priority]++;
  return c;
}
