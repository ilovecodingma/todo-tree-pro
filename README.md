# Todo Tree Pro

Collect every TODO, FIXME, HACK, NOTE and BUG comment in your workspace into one tree. Local only: no network access, no telemetry.

## Features
- **Tree view** in the Explorer sidebar, grouped by file or tag; click an item to jump to the line.
- **Status bar count** with a click-to-refresh; the tree also refreshes when you save, create or delete files.
- **Priority markers** - `TODO(p1)`, `TODO(p2)`, `TODO(p3)`, `TODO!!` (high), `TODO!` (medium), `FIXME[high]`, `FIXME[low]`. Anything else in brackets, e.g. `TODO(alice)`, is read as an assignee and can be combined: `TODO(p1)(bob): ship`.
- **Group by priority** (Pro).
- **Export Markdown report** (Pro) - totals by priority plus one table per group.
- **Custom tag patterns** (Pro) - add your own tags such as `REVIEW` or a regular expression like `OPT(?:IMIZE)?`.

Tags are matched in upper case, and only after a comment marker (`//`, `/*`, `*`, `#`, `--`, `<!--`, `;`, `%`).

## Settings
- `todoTreePro.groupBy` - file, tag or priority (Pro).
- `todoTreePro.exclude` - glob of excluded paths (default skips node_modules, .git, out, dist, build, venvs).
- `todoTreePro.maxFiles`, `todoTreePro.maxFileSizeKb` - scan limits.
- `todoTreePro.customTags` - Pro.

## Free and Pro
Tree, jump, count and refresh are free. Run `Todo Tree Pro: Activate License` and enter your e-mail and key to unlock Pro features. Activation is offline.
