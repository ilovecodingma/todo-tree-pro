import * as assert from 'assert';
import { countByPriority, groupItems } from '../src/core/group';
import { computeKey, isValidKey } from '../src/core/license';
import { exportMarkdown } from '../src/core/markdown';
import { buildMatcher, isScannable, parseLine, priorityFromBangs, priorityFromWord, scanText } from '../src/core/parser';

const { re } = buildMatcher();
const p = (l: string) => parseLine(l, 'f.ts', 0, re);

describe('parseLine', () => {
  it('finds a plain TODO in a // comment', () => {
    const it = p('  // TODO: fix this');
    assert.ok(it);
    assert.strictEqual(it!.tag, 'TODO');
    assert.strictEqual(it!.text, 'fix this');
    assert.strictEqual(it!.priority, 'none');
  });
  it('supports # and -- and <!-- comments', () => {
    assert.ok(p('x = 1  # FIXME later'));
    assert.ok(p('select 1 -- HACK temp'));
    assert.ok(p('<!-- NOTE: markup -->'));
    assert.strictEqual(p('<!-- NOTE: markup -->')!.text, 'markup');
  });
  it('supports block comment star lines', () => {
    assert.strictEqual(p(' * BUG: leaks')!.tag, 'BUG');
  });
  it('ignores tags outside comments', () => {
    assert.strictEqual(p('const TODO = 5;'), null);
    assert.strictEqual(p('print(TODO_LIST)'), null);
  });
  it('requires word boundary', () => {
    assert.strictEqual(p('// TODOS are tracked elsewhere'), null);
    assert.strictEqual(p('// MYTODO nothing'), null);
  });
  it('parses (p1) priority', () => {
    assert.strictEqual(p('// TODO(p1): urgent')!.priority, 'high');
    assert.strictEqual(p('// TODO(P2): later')!.priority, 'medium');
    assert.strictEqual(p('// TODO(p3) much later')!.priority, 'low');
  });
  it('parses bang priority', () => {
    assert.strictEqual(p('// TODO!! now')!.priority, 'high');
    assert.strictEqual(p('// TODO! soon')!.priority, 'medium');
    assert.strictEqual(p('// TODO!! now')!.text, 'now');
  });
  it('parses [high] style', () => {
    assert.strictEqual(p('// FIXME[high] crash')!.priority, 'high');
    assert.strictEqual(p('// FIXME[low] cosmetic')!.priority, 'low');
    assert.strictEqual(p('// FIXME[high] crash')!.text, 'crash');
  });
  it('treats non-priority brackets as assignee', () => {
    const it = p('// TODO(alice): write docs')!;
    assert.strictEqual(it.assignee, 'alice');
    assert.strictEqual(it.priority, 'none');
    assert.strictEqual(it.text, 'write docs');
  });
  it('combines priority and assignee', () => {
    const it = p('// TODO(p1)(bob): ship')!;
    assert.strictEqual(it.priority, 'high');
    assert.strictEqual(it.assignee, 'bob');
  });
  it('strips closing comment markers', () => {
    assert.strictEqual(p('/* HACK: workaround */')!.text, 'workaround');
  });
  it('reports tag column', () => {
    assert.strictEqual(p('    // TODO x')!.column, 7);
  });
  it('maps words and bangs', () => {
    assert.strictEqual(priorityFromWord('Critical'), 'high');
    assert.strictEqual(priorityFromWord('banana'), null);
    assert.strictEqual(priorityFromBangs(3), 'high');
    assert.strictEqual(priorityFromBangs(0), 'none');
  });
});

describe('scanText / custom tags', () => {
  const text = ['line', '// TODO(p1): a', 'code', '# note lowercase is ignored', '// REVIEW(p2): check', '// FIXME b'].join('\n');
  it('scans default tags with line numbers', () => {
    const r = scanText(text, 'a.ts');
    assert.deepStrictEqual(r.map((x) => [x.tag, x.line]), [['TODO', 1], ['FIXME', 5]]);
  });
  it('custom tag patterns add tags', () => {
    const r = scanText(text, 'a.ts', { customTags: ['REVIEW'] });
    assert.deepStrictEqual(r.map((x) => x.tag), ['TODO', 'REVIEW', 'FIXME']);
    assert.strictEqual(r[1].priority, 'medium');
  });
  it('custom regex patterns work and invalid ones are reported', () => {
    const r = scanText('// OPTIMIZE it\n// OPT too', 'a', { customTags: ['OPT(?:IMIZE)?', '(unclosed'] });
    assert.strictEqual(r.length, 2);
    assert.deepStrictEqual(buildMatcher({ customTags: ['(unclosed'] }).errors, ['(unclosed']);
  });
  it('handles CRLF and skips very long lines', () => {
    assert.strictEqual(scanText('// TODO a\r\n// TODO b\r\n', 'a').length, 2);
    assert.strictEqual(scanText('// TODO ' + 'x'.repeat(3000), 'a').length, 0);
  });
  it('filters unscannable files', () => {
    assert.ok(isScannable('src/a.ts'));
    assert.ok(isScannable('Makefile'));
    assert.ok(!isScannable('img/a.PNG'));
    assert.ok(!isScannable('dist/app.min.js'));
  });
});

describe('groupItems', () => {
  const items = scanText(['// TODO a', '// TODO(p1) b', '// FIXME[low] c', '// TODO!! d'].join('\n'), 'x.ts').concat(
    scanText('// BUG(p2) e', 'a.ts')
  );
  it('groups by priority in order', () => {
    const g = groupItems(items, 'priority');
    assert.deepStrictEqual(g.map((x) => x.label), ['High', 'Medium', 'Low', 'No priority']);
    assert.deepStrictEqual(g[0].items.map((i) => i.text), ['b', 'd']);
  });
  it('falls back to file grouping for free users', () => {
    const g = groupItems(items, 'priority', false);
    assert.deepStrictEqual(g.map((x) => x.label), ['a.ts', 'x.ts']);
  });
  it('groups by tag, biggest first', () => {
    const g = groupItems(items, 'tag');
    assert.strictEqual(g[0].label, 'TODO');
    assert.strictEqual(g[0].items.length, 3);
  });
  it('counts by priority', () => {
    assert.deepStrictEqual(countByPriority(items), { high: 2, medium: 1, low: 1, none: 1 });
  });
});

describe('exportMarkdown', () => {
  const items = scanText('// TODO(p1)(ann): a | b\n// NOTE c', 'src/x.ts');
  it('renders header, totals and tables', () => {
    const md = exportMarkdown(items, { title: 'Report', date: '2026-12-15' });
    assert.ok(md.startsWith('# Report'));
    assert.ok(md.includes('Generated: 2026-12-15'));
    assert.ok(md.includes('Total: **2** (High 1, Medium 0, Low 0, No priority 1)'));
    assert.ok(md.includes('## High (1)'));
    assert.ok(md.includes('| TODO | High | src/x.ts:1 | a \\| b (@ann) |'));
  });
  it('supports grouping by file', () => {
    assert.ok(exportMarkdown(items, { groupBy: 'file' }).includes('## src/x.ts (2)'));
  });
  it('handles no items', () => {
    assert.ok(exportMarkdown([]).includes('No items found.'));
  });
});

describe('license', () => {
  it('matches the seller keygen output', () => {
    assert.strictEqual(computeKey('test@example.com'), 'D4490-5EF02-17067-44FAB');
  });
  it('validates, tolerant of case and whitespace', () => {
    assert.ok(isValidKey(' TEST@example.com', ' d4490-5ef02-17067-44fab '));
  });
  it('rejects invalid input', () => {
    assert.ok(!isValidKey('test@example.com', 'D4490-5EF02-17067-44FAC'));
    assert.ok(!isValidKey('a@b.c', 'D4490-5EF02-17067-44FAB'));
    assert.ok(!isValidKey('', ''));
  });
});
