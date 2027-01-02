import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'foreman.mjs');
const LIST = 'docs/plan/01-trades/checklist.md';

function project({ crlf = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman test '));   // the space is deliberate
  const p = {
    dir,
    git: (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(),
    write: (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), crlf ? s.replace(/\n/g, '\r\n') : s); },
    read: (f) => fs.readFileSync(path.join(dir, f), 'utf8'),
    edit: (f, a, b) => { const t = p.read(f); assert.ok(typeof a === 'string' ? t.includes(a) : a.test(t), `no match in ${f}: ${a}`); fs.writeFileSync(path.join(dir, f), t.replace(a, b)); },
    set: (o) => { for (const [k, v] of Object.entries(o)) p.edit(LIST, new RegExp(`^${k}:.*$`, 'm'), `${k}: ${v}`); },
    run: (...a) => { const r = spawnSync(process.execPath, [SCRIPT, ...a], { cwd: dir, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; },
    hook: (name, input) => { const r = spawnSync(process.execPath, [SCRIPT, name], { cwd: os.tmpdir(), encoding: 'utf8', input: JSON.stringify({ cwd: dir, ...input }) }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim() ? JSON.parse(r.stdout) : null; },
    commit: (m = 'work') => { p.git('add', '-A'); p.git('commit', '-qm', m); return p.git('rev-parse', '--short', 'HEAD'); },
  };
  p.git('init', '-q', '-b', 'main'); p.git('config', 'user.email', 't@example.com'); p.git('config', 'user.name', 'T'); p.git('config', 'core.autocrlf', 'false');
  p.write('CLAUDE.md', '# Game\n\n- [status](docs/status.md)\n- [overview](docs/overview.md)\n- Choices: `docs/decisions/`\n');
  p.write('docs/status.md', `# Status\n\n<!-- foreman:1 -->\n\nBuild: Leagues\nSection: 01-trades\nHandoff: ${LIST}\n`);
  p.write('docs/overview.md', '# Overview\n\n- [Rosters](features/rosters.md): who is on a team\n');
  p.write('docs/features/rosters.md', '# Rosters\n\nKeeps players on teams.\n');
  p.write('docs/plan/big-picture.md', '# Big picture\n\n## Trading\n\n- TRADE-1: both owners must approve\n- TRADE-2: a trade moves everything or nothing\n');
  p.write('docs/plan/roadmap.md', '# Roadmap\n\nMain line: main\n\n| Section | Depends on | Status | Finish check | Accepted commit |\n| --- | --- | --- | --- | --- |\n| 01-trades | none | In progress | Two owners trade | none |\n| 02-history | 01 | Planned | See old trades | none |\n| 03-boards | none | Planned | See standings | none |\n');
  const list = (id, text) => `# ${id}\n\n## Handoff\n\nState: Ready to build\nSession: 1, approvals\nBranch: build/01-trades\nStarting commit: none\nGoal: approvals work\nDone: none\nRemaining: everything\nTests passed: none\nAlready failing: none\nNewly failing: none\nNot run: none\nTests removed or skipped: none\nReview result: none\nFindings: none\nPartial work: none\nNew ideas: none\nQuestion: none\nNext action: write the approval step\n\n## Acceptance checks\n\n${text}\n\n## Session 1: approvals\n\n- [ ] Build approval\n\n## Session 2: transfer\n\n- [ ] Build transfer\n`;
  p.write(LIST, list('01', '- [ ] TRADE-1: both approve\n- [ ] TRADE-2: all or nothing'));
  p.write('docs/plan/02-history/checklist.md', list('02', '- [ ] The list shows old trades'));
  p.write('docs/plan/03-boards/checklist.md', list('03', '- [ ] Standings show'));
  for (const s of ['01-trades', '02-history', '03-boards']) p.write(`docs/plan/${s}/brief.md`, `# ${s}\n\nWhat it delivers.\n`);
  p.write('src/trade.js', 'export const approve = () => false;\n');
  p.write('tests/trade.test.js', "it('works', () => {});\n");
  p.write('notes.txt', 'mine\n');
  p.commit('start');
  p.git('checkout', '-qb', 'build/01-trades');
  return p;
}
const passing = ['test', '--', `"${process.execPath}"`, '-e', '0'];
const failing = ['test', '--', `"${process.execPath}"`, '-e', 'process.exit(1)'];
// Does one honest build session, up to the commit.
function build(p) {
  assert.equal(p.run('begin', '--role', 'build').code, 0);
  p.write('src/trade.js', 'export const approve = () => true;\n');
  assert.equal(p.run(...passing).code, 0);
  p.edit(LIST, '- [ ] Build approval', '- [x] Build approval');
  p.set({ State: 'Ready for review', Done: 'approvals', 'Next action': 'review approvals' });
  p.commit();
}
const has = (r, re) => assert.match(r.out, re);

test('an honest build session closes', () => { const p = project(); build(p); const r = p.run('close', '--role', 'build'); assert.equal(r.code, 0, r.out); });
test('it also works with Windows line endings', () => { const p = project({ crlf: true }); build(p); const r = p.run('close', '--role', 'build'); assert.equal(r.code, 0, r.out); });
test('closing without starting is refused', () => { const p = project(); has(p.run('close', '--role', 'build'), /never started/); });
test('the wrong branch is refused', () => { const p = project(); p.git('checkout', '-q', 'main'); has(p.run('begin', '--role', 'build'), /belongs on branch/); });
test('a false claim of being done is caught', () => {
  const p = project(); p.run('begin', '--role', 'build'); p.set({ State: 'Ready for review', Done: 'all of it' }); p.write('src/trade.js', 'half\n'); p.commit();
  const r = p.run('close', '--role', 'build'); assert.equal(r.code, 1); has(r, /No test run is recorded/); has(r, /Unfinished tasks/);
});
test('changing code after testing is caught', () => { const p = project(); build(p); p.write('src/trade.js', 'later\n'); p.commit(); has(p.run('close', '--role', 'build'), /changed after the last recorded test run/); });
test('changing only docs after testing is fine', () => { const p = project(); build(p); p.write('docs/features/rosters.md', '# Rosters\n\nBetter words.\n'); p.commit(); assert.equal(p.run('close', '--role', 'build').code, 0); });
test('uncommitted work is caught', () => { const p = project(); build(p); p.write('src/extra.js', 'x\n'); has(p.run('close', '--role', 'build'), /Uncommitted changes from this session: src\/extra\.js/); });
test('unmentioned test failures are caught, and old ones are allowed', () => {
  const p = project(); build(p); p.run(...failing); has(p.run('close', '--role', 'build'), /lists no failures/);
  p.set({ 'Already failing': 'login test, needs the mail service' }); p.commit(); assert.equal(p.run('close', '--role', 'build').code, 0);
  p.set({ 'Newly failing': 'trade test' }); p.commit(); has(p.run('close', '--role', 'build'), /newly failing/);
});
test("someone else's changes are protected", () => {
  const p = project(); p.write('notes.txt', 'unsaved idea\n'); p.write('new idea.txt', 'x\n');
  has(p.run('begin', '--role', 'build'), /not yours.*notes\.txt/s);
  p.write('src/trade.js', 'ok\n'); p.run(...passing); p.edit(LIST, '- [ ] Build approval', '- [x] Build approval'); p.set({ State: 'Ready for review', Done: 'x' });
  p.git('add', 'src', 'docs'); p.git('commit', '-qm', 'mine');
  const r = p.run('close', '--role', 'build'); assert.equal(r.code, 0, r.out); assert.equal(p.read('notes.txt'), 'unsaved idea\n');
  p.git('add', 'notes.txt'); p.git('commit', '-qm', 'oops'); has(p.run('close', '--role', 'build'), /belong to someone else.*notes\.txt/);
});
test('discarding someone else\'s changes is caught', () => { const p = project(); p.write('notes.txt', 'unsaved idea\n'); p.run('begin', '--role', 'build'); p.git('checkout', '--', 'notes.txt'); has(p.run('close', '--role', 'build'), /belong to someone else/); });
test('removed and skipped tests are caught unless explained', () => {
  for (const change of [(p) => fs.rmSync(path.join(p.dir, 'tests/trade.test.js')), (p) => p.write('tests/trade.test.js', "it.skip('works', () => {});\n")]) {
    const p = project(); build(p); change(p); p.run(...passing); p.commit(); has(p.run('close', '--role', 'build'), /removed or switched off: tests\/trade\.test\.js/);
    p.set({ 'Tests removed or skipped': 'trade test, replaced by approval test' }); p.commit(); assert.equal(p.run('close', '--role', 'build').code, 0);
  }
});
test('a blocked session can always close, if it explains itself', () => {
  const p = project(); p.run('begin', '--role', 'build'); p.write('src/trade.js', 'broken\n'); p.run(...failing);
  p.set({ State: 'Blocked', 'Newly failing': 'trade test' }); p.commit(); has(p.run('close', '--role', 'build'), /must say under "Findings"/);
  p.set({ Findings: 'Tried locking rows; deadlocks. Shows the order matters.' }); p.commit(); assert.equal(p.run('close', '--role', 'build').code, 0);
});
test('an interrupted session is recognized and keeps its starting commit', () => {
  const p = project(); const start = p.git('rev-parse', 'HEAD'); p.write('notes.txt', 'mine, unsaved\n'); p.run('begin', '--role', 'build');
  p.write('src/trade.js', 'half\n'); p.git('add', 'src'); p.git('commit', '-qm', 'half'); p.write('src/more.js', 'loose\n');
  has(p.run('state'), /may have been interrupted/);
  const r = p.run('begin', '--role', 'build'); has(r, /RECOVERY.*1 commit.*src\/more\.js/s); has(r, /not yours.*notes\.txt/s); has(r, new RegExp(start.slice(0, 10)));
});
test('recovery works from the files alone, on a fresh copy', () => {
  const p = project(); const start = p.git('rev-parse', 'HEAD'); p.run('begin', '--role', 'build'); p.write('src/trade.js', 'half\n'); p.commit();
  fs.rmSync(path.join(p.dir, '.git/foreman'), { recursive: true }); const r = p.run('begin', '--role', 'build'); has(r, /RECOVERY.*1 commit/s); has(r, new RegExp(start.slice(0, 10)));
});
test('a reviewer must run tests, give a result and leave the code alone', () => {
  const p = project(); build(p); assert.equal(p.run('begin', '--role', 'review').code, 0); p.set({ State: 'Reviewed' }); p.commit();
  let r = p.run('close', '--role', 'review'); has(r, /No tests were run during this review/); has(r, /must start with Pass/);
  p.write('tests/more.test.js', "it('breaks', () => {});\n"); p.run(...passing); p.set({ 'Review result': 'Pass', 'Next action': 'accept' }); p.commit();
  r = p.run('close', '--role', 'review'); assert.equal(r.code, 0, r.out);
  p.write('src/trade.js', 'fixed it myself\n'); p.run(...passing); p.commit(); has(p.run('close', '--role', 'review'), /does not fix them/);
});
test('docs: broken links, unreachable docs, missing indexes, imports and leftovers are caught', () => {
  const p = project(); assert.equal(p.run('docs').code, 0, p.run('docs').out);
  p.write('docs/features/lost.md', '# Lost\n\n[gone](nowhere.md)\n\n@docs/overview.md\n\n{What it does}\n'); p.write('docs/features/billing/invoices.md', '# Invoices\n');
  const r = p.run('docs'); for (const re of [/nowhere\.md, which does not exist/, /lost\.md cannot be reached/, /billing\/ has no index/, /@file import/, /unfilled template text/]) has(r, re);
});
test('docs: links in code, outside links, decisions and the archive are left alone', () => {
  const p = project(); p.write('docs/features/rosters.md', '# Rosters\n\n`[x](no.md)` and [site](https://example.com) and [here](#top)\n\n```\n[y](no.md)\n```\n');
  p.write('docs/decisions/one.md', '# One\n'); p.write('docs/archive/old.md', '[dead](dead.md)\n'); const r = p.run('docs'); assert.equal(r.code, 0, r.out);
});
test('plan: a forgotten or invented requirement is caught', () => {
  const p = project(); assert.equal(p.run('plan').code, 0, p.run('plan').out);
  p.edit(LIST, '- [ ] TRADE-2: all or nothing\n', '- [ ] TRADE-9: made up\n'); const r = p.run('plan'); has(r, /TRADE-2 is approved but no section/); has(r, /TRADE-9, which is not in the big picture/);
});
test('plan: disagreements between files are caught', () => {
  const p = project(); p.edit('docs/plan/roadmap.md', '| 03-boards | none | Planned', '| 03-boards | none | In progress'); has(p.run('plan'), /Only one section/);
  p.edit('docs/plan/roadmap.md', '| 03-boards | none | In progress', '| 03-boards | none | Complete'); const r = p.run('plan'); has(r, /no valid accepted commit/); has(r, /not ticked/);
  p.edit('docs/plan/roadmap.md', '| 01-trades | none |', '| 01-trades | 02 |'); has(p.run('plan'), /circle of dependencies/);
});
test('two sections can wait on the client while another goes on', () => {
  const p = project(); p.edit('docs/plan/roadmap.md', '| 01-trades | none | In progress', '| 01-trades | none | Waiting on client'); p.edit('docs/status.md', 'Section: 01-trades', 'Section: none'); p.edit('docs/status.md', `Handoff: ${LIST}`, 'Handoff: none');
  has(p.run('plan'), /says "Ready to build"/); p.set({ State: 'Waiting on client' }); has(p.run('plan'), /no question is written/); p.set({ Question: 'Can injured players be traded?' }); assert.equal(p.run('plan').code, 0, p.run('plan').out);
  has(p.run('next'), /Next: 03-boards/); has(p.run('state'), /Waiting on the client: 01-trades/);
  p.edit('docs/plan/roadmap.md', '| 03-boards | none | Planned', '| 03-boards | none | Waiting on client'); has(p.run('next'), /Nothing is ready.*01-trades.*03-boards/s);
});
test('the final check refuses an unfinished build', () => { const p = project(); const r = p.run('plan', '--final'); has(r, /01-trades is not Complete/); has(r, /TRADE-1 has not been verified/); });
test('hook: blocks an unfinished agent, explains, and never traps it', () => {
  const p = project(); p.run('begin', '--role', 'build'); const go = () => p.hook('hook-stop', { agent_type: 'foreman:builder', agent_id: 'a1' });
  for (let i = 0; i < 3; i++) { const o = go(); assert.equal(o.decision, 'block'); assert.match(o.reason, /not ready to close/); assert.match(o.reason, /Blocked/); }
  const o = go(); assert.equal(o.decision, undefined); assert.match(o.systemMessage, /unresolved problems/);
});
test('hook: lets finished work through, and stays out of other projects', () => {
  const p = project(); build(p); assert.equal(p.hook('hook-stop', { agent_type: 'foreman:builder', agent_id: 'a' }), null);
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'other ')); assert.equal(p.hook('hook-stop', { cwd: other, agent_type: 'foreman:builder' }), null); assert.equal(p.hook('hook-session', { cwd: other }), null);
});
test('hook: a new session is told where things stand, even from a subfolder', () => { const p = project(); const o = p.hook('hook-session', { cwd: path.join(p.dir, 'src') }); assert.match(o.hookSpecificOutput.additionalContext, /01-trades.*Ready to build/s); });
test('hook: the self-test blocks once', () => { const p = project(); assert.match(p.hook('hook-selftest', { stop_hook_active: false }).reason, /7Q4K/); assert.equal(p.hook('hook-selftest', { stop_hook_active: true }), null); });
test('work outside a plan uses the note in status.md', () => {
  const p = project(); p.git('checkout', '-q', 'main'); fs.rmSync(path.join(p.dir, 'docs/plan'), { recursive: true });
  const note = p.read === undefined ? '' : 'State: Ready to build\nBranch: none\nStarting commit: none\nDone: none\nAlready failing: none\nNewly failing: none\nTests removed or skipped: none\nReview result: none\nFindings: none\nNext action: fix it\n';
  p.write('docs/status.md', `# Status\n\n<!-- foreman:1 -->\n\nBuild: none\nSection: none\nHandoff: below\n\n## Handoff\n\n${note}`); p.commit();
  assert.equal(p.run('begin', '--role', 'build').code, 0); p.write('src/trade.js', 'fixed\n'); p.run(...passing); p.edit('docs/status.md', 'State: In progress', 'State: Ready for review'); p.edit('docs/status.md', 'Done: none', 'Done: fixed it'); p.commit();
  const r = p.run('close', '--role', 'build'); assert.equal(r.code, 0, r.out);
});
test('the templates fit the checks', () => {
  const T = path.join(path.dirname(SCRIPT), '..', 'shared', 'templates'), t = (f) => fs.readFileSync(path.join(T, f), 'utf8');
  const fill = (s) => s.replace(/\{FEATURE\}/g, 'TRADE').replace(/\{01-name\}/g, '01-trades').replace(/01-\{name\}/g, '01-trades').replace(/02-\{name\}/g, '02-history').replace(/\{Doc\}\]\(\{path\}\)/, 'Rosters](../../features/rosters.md)').replace(/\{([^{}]*)\}/g, 'text');
  const p = project(); p.git('checkout', '-q', 'main');
  for (const f of ['CLAUDE.md', 'docs/product.md', 'docs/invariants.md', 'docs/ideas.md', 'docs/status.md', 'docs/shared/testing.md', 'docs/plan/big-picture.md', 'docs/plan/roadmap.md']) p.write(f, fill(t(path.basename(f))));
  p.write('docs/overview.md', '# Overview\n\n- [Rosters](features/rosters.md)\n- [Testing](shared/testing.md)\n- [Ideas](ideas.md)\n- `docs/decisions/`\n');
  p.write(LIST, fill(t('checklist.md')).replace('## Session 1', '- [ ] TRADE-2: also\n\n## Session 1')); p.write('docs/plan/02-history/checklist.md', fill(t('checklist.md')).replace(/TRADE-1/, 'It works'));
  for (const s of ['01-trades', '02-history']) p.write(`docs/plan/${s}/brief.md`, fill(t('brief.md'))); fs.rmSync(path.join(p.dir, 'docs/plan/03-boards'), { recursive: true }); p.commit();
  assert.equal(p.run('docs').code, 0, p.run('docs').out); assert.equal(p.run('plan').code, 0, p.run('plan').out); has(p.run('next'), /Next: 01-trades/);
  p.edit('docs/plan/roadmap.md', '| none | Planned', '| none | In progress'); p.edit('docs/status.md', 'Section: none', 'Section: 01-trades'); p.edit('docs/status.md', 'Handoff: none', `Handoff: ${LIST}`); p.commit(); p.git('checkout', '-qb', 'build/01-trades2'); p.git('branch', '-qD', 'build/01-trades'); p.git('branch', '-qm', 'build/01-trades');
  assert.equal(p.run('begin', '--role', 'build').code, 0, p.run('begin', '--role', 'build').out);
});
test('the practice project starts clean and protects the unsaved note', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'practice ')), 'p'), run = (...a) => { const r = spawnSync(process.execPath, a, { cwd: a[0] === SCRIPT ? dir : os.tmpdir(), encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
  const make = path.join(path.dirname(SCRIPT), '..', 'practice', 'make.mjs'); assert.equal(run(make, dir).code, 0); assert.equal(run(make, dir).code, 1);
  for (const c of ['docs', 'plan']) { const r = run(SCRIPT, c); assert.equal(r.code, 0, r.out); }
  has(run(SCRIPT, 'begin', '--role', 'build'), /not yours.*my-notes\.txt/s);
});

// ---- the project manager's moves ----
function review(p, result = 'Pass') { assert.equal(p.run('begin', '--role', 'review').code, 0); p.run(...passing); p.set({ State: 'Reviewed', 'Review result': result, Findings: result === 'Pass' ? 'none' : 'Breaks on zero', 'Next action': 'decide' }); p.commit('review'); const r = p.run('close', '--role', 'review'); assert.equal(r.code, 0, r.out); }
const ok = (r) => { assert.equal(r.code, 0, r.out); return r; };
test('a section goes from session to session, then is accepted and merged', () => {
  const p = project(); build(p); has(p.run('session', 'next'), /only after a review/); review(p);
  has(p.run('section', 'accept', '01'), /Acceptance checks not met.*Unfinished tasks/s);
  has(ok(p.run('session', 'next')), /Ready to build session 2, transfer/); const c = p.read(LIST); assert.match(c, /State: Ready to build\nSession: 2, transfer/); assert.match(c, /Review result: none/); assert.equal(p.git('status', '--porcelain'), '');
  ok(p.run('begin', '--role', 'build')); p.write('src/transfer.js', 'x\n'); p.run(...passing); p.edit(LIST, '- [ ] Build transfer', '- [x] Build transfer'); p.set({ State: 'Ready for review', Done: 'transfer', 'Next action': 'review' }); p.commit(); ok(p.run('close', '--role', 'build'));
  p.edit(LIST, '- [ ] TRADE-1', '- [x] TRADE-1'); p.edit(LIST, '- [ ] TRADE-2', '- [x] TRADE-2'); review(p); has(p.run('session', 'next'), /Every session.*is done/);
  ok(p.run('section', 'accept', '01-trades')); assert.equal(p.git('branch', '--show-current'), 'main'); assert.equal(p.read('src/transfer.js'), 'x\n'); assert.match(p.read('docs/plan/roadmap.md'), /01-trades \| none \| Complete \| Two owners trade \| [0-9a-f]{7}/); assert.match(p.read('docs/status.md'), /Section: none\nHandoff: none/); ok(p.run('plan')); assert.equal(p.git('status', '--porcelain'), '');
  has(p.run('next'), /Next: 02-history/); ok(p.run('section', 'start', '02')); assert.equal(p.git('branch', '--show-current'), 'build/02-history'); ok(p.run('plan')); ok(p.run('begin', '--role', 'build'));
});
test('problems are sent back, and cannot be skipped by accident', () => {
  const p = project(); build(p); review(p, 'Problems'); has(p.run('session', 'next'), /found problems/); has(p.run('section', 'accept', '01'), /must have passed/);
  ok(p.run('session', 'fix')); assert.match(p.read(LIST), /State: Changes needed/); assert.match(p.read(LIST), /Findings: Breaks on zero/); ok(p.run('begin', '--role', 'build'));
});
test('a waiting section is set aside, another is finished, and the first resumes', () => {
  const p = project(); p.write('notes.txt', 'unsaved\n'); ok(p.run('begin', '--role', 'build')); p.write('src/trade.js', 'half\n'); p.git('add', 'src'); p.git('commit', '-qm', 'half');
  has(p.run('section', 'set-aside', '01'), /write the question/); p.set({ State: 'Waiting on client', Question: 'Trade injured players?' }); ok(p.run('section', 'set-aside', '01'));
  assert.equal(p.git('branch', '--show-current'), 'main'); assert.match(p.read(LIST), /Trade injured players/); assert.match(p.read('src/trade.js'), /approve/); assert.equal(p.git('status', '--porcelain'), 'M notes.txt'); ok(p.run('plan'));
  has(p.run('section', 'start', '02'), /depends on 01/); ok(p.run('section', 'start', '03')); assert.equal(p.read('notes.txt'), 'unsaved\n'); has(p.run('section', 'resume', '01'), /main line/);
  const B = 'docs/plan/03-boards/checklist.md', set = (o) => { for (const [k, v] of Object.entries(o)) p.edit(B, new RegExp(`^${k}:.*$`, 'm'), `${k}: ${v}`); }, save = () => { p.git('add', 'src', 'docs'); p.git('commit', '-qm', 'w'); };
  ok(p.run('begin', '--role', 'build')); p.write('src/board.js', 'b\n'); p.run(...passing); for (const t of ['Build approval', 'Build transfer']) p.edit(B, `- [ ] ${t}`, `- [x] ${t}`); set({ State: 'Ready for review', Done: 'board' }); save(); ok(p.run('close', '--role', 'build'));
  ok(p.run('begin', '--role', 'review')); p.run(...passing); p.edit(B, '- [ ] Standings show', '- [x] Standings show'); set({ State: 'Reviewed', 'Review result': 'Pass' }); save(); ok(p.run('section', 'accept', '03'));
  ok(p.run('section', 'resume', '01')); assert.equal(p.git('branch', '--show-current'), 'build/01-trades'); assert.equal(p.read('src/trade.js'), 'half\n'); assert.equal(p.read('src/board.js'), 'b\n'); assert.equal(p.read('notes.txt'), 'unsaved\n'); ok(p.run('plan'));
  p.set({ Findings: 'Client: yes, allow it' }); ok(p.run('session', 'fix')); ok(p.run('begin', '--role', 'build'));
});
test('moves refuse to run in the wrong place', () => {
  const p = project(); has(p.run('section', 'start', '03'), /main line/); p.git('checkout', '-q', 'main'); has(p.run('section', 'start', '03'), /already in progress/); has(p.run('section', 'start', '99'), /Name a section/); has(p.run('section', 'accept', '01'), /Do this on "build/);
});
test('old wrapped text does not survive into the next session', () => {
  const p = project(); build(p); ok(p.run('begin', '--role', 'review')); p.run(...passing); p.edit(LIST, /^Findings:.*$/m, 'Findings: one\n- a wrapped line\n  and more'); p.set({ State: 'Reviewed', 'Review result': 'Pass' }); p.commit(); ok(p.run('session', 'next')); assert.doesNotMatch(p.read(LIST), /wrapped line|and more/); assert.match(p.read(LIST), /## Acceptance checks/);
});
test('a project fresh from setup, then brainstormed, then planned, passes at each step', () => {
  const p = project(); p.git('checkout', '-q', 'main'); fs.rmSync(path.join(p.dir, 'docs'), { recursive: true });
  p.write('CLAUDE.md', '# Game\n\n- Start with [docs/status.md](docs/status.md).\n'); p.write('docs/status.md', fs.readFileSync(path.join(path.dirname(SCRIPT), '../shared/templates/status.md'), 'utf8')); p.commit('setup');
  ok(p.run('docs')); ok(p.run('plan')); has(p.run('state'), /No work is in progress/); has(p.run('next'), /no usable roadmap/);
  p.write('docs/product.md', '# Game\n'); p.write('docs/plan/brainstorm.md', '# Notes\n'); p.write('docs/plan/big-picture.md', '# Big\n\n- TRADE-1: one\n'); p.write('CLAUDE.md', '# Game\n\n- [s](docs/status.md)\n- [p](docs/product.md)\n'); ok(p.run('docs')); ok(p.run('plan'));
});
test('every skill and agent points to files that exist', () => {
  const root = path.join(path.dirname(SCRIPT), '..'), all = (d) => fs.readdirSync(path.join(root, d), { recursive: true }).map(String).filter((f) => f.endsWith('.md')).map((f) => path.join(d, f));
  const skills = fs.readdirSync(path.join(root, 'skills')), agents = fs.readdirSync(path.join(root, 'agents')).map((f) => f.replace('.md', ''));
  for (const f of [...all('skills'), ...all('agents')]) {
    const t = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of t.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]+)/g)) assert.ok(fs.existsSync(path.join(root, m[1])), `${f}: ${m[1]}`);
    for (const m of t.matchAll(/foreman:([a-z-]+)/g)) assert.ok([...skills, ...agents].includes(m[1]), `${f}: foreman:${m[1]}`);
  }
});

// ---- fixes ----
const SF = 'docs/status.md', setS = (p, o) => { for (const [k, v] of Object.entries(o)) p.edit(SF, new RegExp(`^${k}:.*$`, 'm'), `${k}: ${v}`); };
function calm(p) { p.git('checkout', '-q', 'main'); p.edit('docs/plan/roadmap.md', '| In progress', '| Planned'); p.edit(SF, 'Section: 01-trades', 'Section: none'); p.edit(SF, `Handoff: ${LIST}`, 'Handoff: none'); p.commit(); return p; }
test('a fix is started, reviewed, merged, and leaves no trace in the status file', () => {
  const p = project(); has(p.run('fix', 'start', 'bad-total'), /Other work is in progress/); calm(p); const before = p.read(SF); p.write('notes.txt', 'unsaved\n');
  has(p.run('fix', 'start', 'Bad Total'), /short name/); ok(p.run('fix', 'start', 'bad-total', 'Totals', 'add up')); assert.match(p.read(SF), /Goal: Totals add up/); assert.equal(p.git('branch', '--show-current'), 'fix/bad-total');
  ok(p.run('begin', '--role', 'build')); p.write('src/trade.js', 'fixed\n'); ok(p.run(...passing)); setS(p, { State: 'Ready for review', Done: 'fixed', 'Next action': 'review' }); p.git('add', 'src', 'docs'); p.git('commit', '-qm', 'fix'); ok(p.run('close', '--role', 'build'));
  has(p.run('fix', 'accept'), /has not passed a review/); ok(p.run('begin', '--role', 'review')); ok(p.run(...passing)); setS(p, { State: 'Reviewed', 'Review result': 'Problems: one', Findings: 'breaks on zero' }); p.git('commit', '-qm', 'r', '--', 'docs'); has(p.run('fix', 'accept'), /has not passed/);
  ok(p.run('session', 'fix')); ok(p.run('begin', '--role', 'build')); p.write('src/trade.js', 'better\n'); ok(p.run(...passing)); setS(p, { State: 'Ready for review', Findings: 'none' }); p.git('add', 'src', 'docs'); p.git('commit', '-qm', 'fix2'); ok(p.run('begin', '--role', 'review')); ok(p.run(...passing)); setS(p, { State: 'Reviewed', 'Review result': 'Pass' }); p.git('add', 'docs'); p.git('commit', '-qm', 'r2');
  ok(p.run('fix', 'accept')); assert.equal(p.git('branch', '--show-current'), 'main'); assert.equal(p.read('src/trade.js'), 'better\n'); assert.equal(p.read(SF), before); assert.equal(p.read('notes.txt'), 'unsaved\n');
});
test('a wording fix can skip the review, but not the checks', () => {
  const p = calm(project()); ok(p.run('fix', 'start', 'typo')); ok(p.run('begin', '--role', 'build')); p.write('docs/features/rosters.md', '# Rosters\n\nKeeps players on their teams.\n'); setS(p, { State: 'Ready for review', Done: 'wording' }); has(p.run('fix', 'accept', '--no-review'), /Uncommitted/); p.commit(); ok(p.run('fix', 'accept', '--no-review')); ok(p.run('docs'));
});
// ---- existing projects ----
test('the inventory covers every line of the old docs once, in small pieces', () => {
  const p = calm(project()), para = `${'word '.repeat(40)}\n`;
  const big = `intro\n\n# As built\n\n${Array.from({ length: 12 }, (_, i) => `## Step ${i + 1} | a\n\n${para.repeat(i === 3 ? 100 : 20)}\n${i === 5 ? '```\n## not a heading\n```\n' : ''}${i === 7 ? `### Sub one\n\n${para.repeat(30)}\n### Sub two\n\n${para.repeat(30)}\n` : ''}`).join('\n')}`;
  p.write('Documentation/V2 AS BUILT.md', big); p.write('Documentation/deep/log.txt', para.repeat(90)); p.write('tools/print.js', "write('V2 AS BUILT.md');\n"); p.write('node_modules/x/readme.md', 'no\n'); p.commit();
  const r = ok(p.run('inventory', 'create', 'Documentation')); has(r, /mention the old docs.*tools\/print\.js/); has(p.run('inventory', 'create', 'Documentation'), /already exists/);
  const rows = p.read('docs/migration.md').split('\n').filter((l) => /^\| \d/.test(l)).map((l) => l.split(' | ')); assert.ok(rows.every((c) => +c[4] <= 1540), 'pieces are small'); assert.ok(!rows.some((c) => /not a heading/.test(c[3]))); assert.ok(rows.some((c) => c[3] === 'Sub two')); assert.ok(!rows.some((c) => /node_modules/.test(c[1])));
  for (const f of ['Documentation/V2 AS BUILT.md', 'Documentation/deep/log.txt']) { const seen = new Set(); for (const c of rows.filter((x) => x[1] === f)) { const [a, b] = c[2].split('-').map(Number); for (let i = a; i <= b; i++) { assert.ok(!seen.has(i), `line ${i} twice`); seen.add(i); } } p.read(f).split('\n').forEach((l, i) => l.trim() && assert.ok(seen.has(i + 1), `${f} line ${i + 1} missed`)); }
  has(p.run('inventory', 'check'), /not checked yet/); has(p.run('inventory', 'set', '1', 'Moved', 'docs/nope.md'), /does not exist/); has(p.run('inventory', 'set', '9999', 'Outdated'), /no piece 9999/); ok(p.run('inventory', 'set', '1-2,4', 'Moved', 'docs/overview.md, docs/features/rosters.md')); has(p.run('inventory', 'next'), /^3: /); ok(p.run('inventory', 'set', `1-${rows.length}`, 'outdated')); ok(p.run('inventory', 'set', '5', 'Question', 'Is this a bug?')); has(p.run('inventory', 'check'), /Waiting for an answer: 5 \(Is this a bug/); ok(p.run('inventory', 'set', '5', 'Covered', 'docs/overview.md')); has(ok(p.run('inventory', 'check')), /All \d+ pieces are accounted for/);
  ok(p.run('docs')); has(p.run('state'), /setup-existing/); has(ok(p.run('sizes')), /words in \d+ docs/);
});
test('several agents can update the inventory at the same moment', async () => {
  const p = calm(project()); p.write('old/a.md', Array.from({ length: 24 }, (_, i) => `# S${i}\n\n${'w '.repeat(900)}\n`).join('\n')); p.commit(); ok(p.run('inventory', 'create', 'old'));
  const { spawn } = await import('node:child_process'); const codes = await Promise.all(Array.from({ length: 24 }, (_, i) => new Promise((done) => spawn(process.execPath, [SCRIPT, 'inventory', 'set', String(i + 1), 'Outdated'], { cwd: p.dir }).on('close', done)))); assert.ok(codes.every((c) => c === 0), codes.join()); ok(p.run('inventory', 'check'));
});
