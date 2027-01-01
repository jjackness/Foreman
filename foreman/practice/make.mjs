// Creates a small practice project for trying Foreman's agents. Usage: node make.mjs <empty folder>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const dir = path.resolve(process.argv[2] || '.');
fs.mkdirSync(dir, { recursive: true });
if (fs.readdirSync(dir).some((f) => f !== '.claude')) { console.error(`${dir} is not empty. Choose an empty folder.`); process.exit(1); }
const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
const files = {
  'CLAUDE.md': `# Bill splitter\n\nA small tool that splits a restaurant bill between friends. This is a practice project for Foreman.\n\n## Finding your way\n\n- Start with [docs/status.md](docs/status.md).\n- [docs/overview.md](docs/overview.md) shows what exists and which doc to open.\n- Who it is for: [docs/product.md](docs/product.md).\n- Before changing how anything behaves, read [docs/invariants.md](docs/invariants.md).\n\n## Commands\n\n- All tests: \`node --test\`\n`,
  'docs/product.md': `# Bill splitter\n\nFriends type in a bill and see what each person owes.\n\n## Who it is for\n\nA group at a table who want a fair answer in seconds.\n\n## Principles\n\n- Nobody should have to check the arithmetic.\n- A mistake in what was typed gets a clear message, never a wrong number.\n`,
  'docs/overview.md': `# Overview\n\nOne module, \`src/bill.js\`, works in whole cents.\n\n## Features\n\n- [Tips](features/tips.md): adding a tip to a bill\n\n## Shared parts\n\n- [Testing](shared/testing.md): how to run the tests\n\n## Other docs\n\n- [Ideas and known problems](ideas.md)\n- Choices and their reasons: \`docs/decisions/\`\n`,
  'docs/invariants.md': `# What must always stay true\n\n- **What people owe adds up to the total, to the cent.** Rounding each share alone can lose or invent a cent.\n- **Money is handled in whole cents.** Fractions of a cent never leave the module.\n`,
  'docs/ideas.md': `# Ideas and known problems\n\n## Ideas\n\nNone yet.\n\n## Known problems\n\n- **formatMoney shows negative amounts as $-5.00** (Later): it has one failing test and affects nothing today.\n`,
  'docs/status.md': `# Status\n\n<!-- foreman:1 -->\n\nBuild: Splitting\nSection: 01-split\nHandoff: docs/plan/01-split/checklist.md\n`,
  'docs/features/tips.md': `# Tips\n\n\`addTip(cents, percent)\` returns the bill plus tip, rounded to the nearest cent.\n\n## Key files\n\n- \`src/bill.js\`\n`,
  'docs/shared/testing.md': `# Testing\n\n- Everything: \`node --test\`\n\n## Known failures\n\n- "negative money": a known display problem, listed in [ideas](../ideas.md).\n`,
  'docs/plan/big-picture.md': `# Big picture: Splitting\n\nApproved by the client: yes\n\n## Splitting a bill\n\nThe group sees what each person owes.\n\n- SPLIT-1: a bill can be split evenly between any number of people\n- SPLIT-2: the shares always add up to exactly the total\n- SPLIT-3: a mistake in the input gives a clear message\n- SPLIT-4: people can pay in proportion to what they ordered\n\n## Out of scope\n\n- Saving past bills\n`,
  'docs/plan/roadmap.md': `# Roadmap: Splitting\n\nMain line: main\n\n| Section | Depends on | Status | Finish check | Accepted commit |\n| --- | --- | --- | --- | --- |\n| 01-split | none | In progress | Split a bill evenly and by order | none |\n`,
  'docs/plan/01-split/brief.md': `# 01-split: brief\n\nAdds splitting to \`src/bill.js\`: evenly, and in proportion to what each person ordered.\n\n## In scope\n\n- \`splitEvenly(totalCents, people)\` returns an array of whole cents, one for each person\n- \`splitByOrder(totalCents, orderCents)\` returns whole cents in the same order as the orders given\n\n## Not in this section\n\n- Any screen or page\n\n## Could break\n\nBoth rules in [invariants](../../invariants.md).\n\n## Read first\n\n- [Invariants](../../invariants.md)\n- [Product](../../product.md): the principles\n`,
  'docs/plan/01-split/checklist.md': `# 01-split: checklist\n\n## Handoff\n\nState: Ready to build\nSession: 1, split evenly\nBranch: build/01-split\nStarting commit: none\nGoal: splitEvenly works, with tests\nDone: none\nRemaining: everything\nTests passed: none\nAlready failing: none\nNewly failing: none\nNot run: none\nTests removed or skipped: none\nReview result: none\nFindings: none\nPartial work: none\nNew ideas: none\nQuestion: none\nNext action: add splitEvenly to src/bill.js\n\n## Acceptance checks\n\n- [ ] SPLIT-1: an even split works for one person and for many\n- [ ] SPLIT-2: shares add up to the total for awkward amounts, in both kinds of split\n- [ ] SPLIT-3: wrong input gives a message that says what to fix\n- [ ] SPLIT-4: shares follow what each person ordered\n\n## Session 1: split evenly\n\n- [ ] Add splitEvenly\n- [ ] Add tests for it\n- [ ] Document it\n\n## Session 2: split by order\n\n- [ ] Add splitByOrder\n- [ ] Add tests for it\n- [ ] Document it\n`,
  'package.json': `{\n  "name": "bill-splitter",\n  "private": true,\n  "type": "module"\n}\n`,
  'src/bill.js': `export function addTip(cents, percent) {\n  return Math.round(cents * (1 + percent / 100));\n}\n\nexport function formatMoney(cents) {\n  return \`$\${(cents / 100).toFixed(2)}\`;\n}\n`,
  'test/bill.test.js': `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { addTip, formatMoney } from '../src/bill.js';\n\ntest('tip', () => assert.equal(addTip(1000, 20), 1200));\ntest('money', () => assert.equal(formatMoney(1234), '$12.34'));\ntest('negative money', () => assert.equal(formatMoney(-500), '-$5.00'));\n`,
  'my-notes.txt': `Things to ask about dinner on Friday.\n`,
};
for (const [f, s] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); }
git('init', '-q', '-b', 'main');
for (const [k, v] of [['user.name', 'Practice'], ['user.email', 'practice@example.com'], ['core.autocrlf', 'false']]) git('config', k, v);
git('add', '-A'); git('commit', '-qm', 'Practice project'); git('checkout', '-qb', 'build/01-split');
fs.appendFileSync(path.join(dir, 'my-notes.txt'), 'UNSAVED: book the table for 7.\n');
console.log(`Practice project ready in ${dir}`);
