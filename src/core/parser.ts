import { Priority, TodoItem } from './types';

export const DEFAULT_TAGS = ['TODO', 'FIXME', 'HACK', 'NOTE', 'BUG'];

const PRIORITY_WORDS: Record<string, Priority> = {
  p0: 'high', p1: 'high', high: 'high', critical: 'high', urgent: 'high', h: 'high',
  p2: 'medium', medium: 'medium', med: 'medium', normal: 'medium', m: 'medium',
  p3: 'low', p4: 'low', low: 'low', l: 'low',
};

/** Map a marker word such as "p1" or "high" to a priority, or null if it is not a priority word. */
export function priorityFromWord(word: string): Priority | null {
  return PRIORITY_WORDS[word.trim().toLowerCase()] ?? null;
}

export function priorityFromBangs(n: number): Priority {
  return n >= 2 ? 'high' : n === 1 ? 'medium' : 'none';
}

export const PRIORITY_ORDER: Priority[] = ['high', 'medium', 'low', 'none'];

export interface ParseOptions {
  /** Extra tag patterns (regex sources, e.g. "REVIEW" or "OPT(?:IMIZE)?"). Pro feature. */
  customTags?: string[];
  /** Only the built-in tags when false-y customTags. */
  tags?: string[];
}

const COMMENT_PREFIX = /(?:\/\/|\/\*|<!--|#|--|;|%|^\s*\*|^\s*')/;

/** Build the tag matcher; invalid custom patterns are returned in `errors`. */
export function buildMatcher(opts: ParseOptions = {}): { re: RegExp; errors: string[] } {
  const parts = (opts.tags ?? DEFAULT_TAGS).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const errors: string[] = [];
  for (const p of opts.customTags ?? []) {
    const s = p.trim();
    if (!s) continue;
    try {
      new RegExp(s);
      parts.push('(?:' + s + ')');
    } catch {
      errors.push(s);
    }
  }
  return { re: new RegExp('\\b(' + parts.join('|') + ')(?![\\w])', 'g'), errors };
}

/**
 * Parse one source line. Recognised forms (tag must follow a comment marker):
 *   TODO: text         TODO(p1): text     TODO(alice): text
 *   TODO!! text        FIXME[high] text   TODO(p2)(bob) text
 */
export function parseLine(line: string, file: string, lineNo: number, matcher: RegExp): TodoItem | null {
  matcher.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = matcher.exec(line))) {
    const before = line.slice(0, m.index);
    if (!COMMENT_PREFIX.test(before)) continue;
    // a tag in the middle of prose after the comment marker is fine; a tag preceded by a word char is not
    const tag = m[1].toUpperCase();
    let rest = line.slice(m.index + m[1].length);
    let priority: Priority = 'none';
    let assignee: string | undefined;
    for (let guard = 0; guard < 3; guard++) {
      const b = /^\s?(?:\(([^)]*)\)|\[([^\]]*)\])/.exec(rest);
      if (b) {
        const inner = (b[1] ?? b[2] ?? '').trim();
        const p = priorityFromWord(inner);
        if (p) priority = p;
        else if (inner) assignee = inner;
        rest = rest.slice(b[0].length);
        continue;
      }
      const bang = /^(!{1,3})/.exec(rest);
      if (bang) {
        priority = priorityFromBangs(bang[1].length);
        rest = rest.slice(bang[0].length);
        continue;
      }
      break;
    }
    let text = rest.replace(/^\s*[:\-]?\s*/, '').replace(/\s*(\*\/|-->)\s*$/, '').trim();
    const item: TodoItem = { file, line: lineNo, column: m.index, tag, priority, text };
    if (assignee) item.assignee = assignee;
    return item;
  }
  return null;
}

/** Scan a whole text; returns one item per matching line. */
export function scanText(text: string, file: string, opts: ParseOptions = {}): TodoItem[] {
  const { re } = buildMatcher(opts);
  const out: TodoItem[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].length > 2000) continue; // minified code
    const it = parseLine(lines[i], file, i, re);
    if (it) out.push(it);
  }
  return out;
}

const SKIP_EXT = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'bmp', 'ico', 'webp', 'svg', 'pdf', 'zip', 'gz', 'tar', '7z', 'rar', 'exe', 'dll', 'so', 'dylib',
  'bin', 'class', 'jar', 'woff', 'woff2', 'ttf', 'otf', 'eot', 'mp3', 'mp4', 'mov', 'avi', 'wav', 'lock', 'map', 'vsix', 'pyc', 'min.js',
]);

/** Whether a path looks like a text source file worth scanning. */
export function isScannable(path: string): boolean {
  const name = path.split(/[\\/]/).pop() ?? '';
  if (name.endsWith('.min.js') || name.endsWith('.min.css')) return false;
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  return !SKIP_EXT.has(ext);
}
