#!/usr/bin/env node
// Foreman's checks. Needs only Node 18+ and git. Works on Windows, Mac and Linux.
// These checks prove that a step was done, never that it was done well.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const STATES = ['Ready to build', 'In progress', 'Ready for review', 'Reviewed', 'Changes needed', 'Blocked', 'Waiting on client'];
const STATUSES = ['Planned', 'In progress', 'Waiting on client', 'Complete'];
const MAX_BLOCKS = 3;

// ---------- small helpers ----------
let ROOT = '';
const slash = (p) => p.replace(/\\/g, '/');
const abs = (p) => path.join(ROOT, p);
const exists = (p) => fs.existsSync(abs(p));
const read = (p) => fs.readFileSync(abs(p), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const none = (v) => !v || /^(none|n\/a|nothing|-)?\.?$/i.test(v.trim());
const clip = (list, n = 8) => list.slice(0, n).join(', ') + (list.length > n ? ` and ${list.length - n} more` : '');

function git(args, { ok = false, input } = {}) {
  try {
    return execFileSync('git', args, { cwd: ROOT || process.cwd(), encoding: 'utf8', input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    if (ok) return null;
    throw new Error(`git ${args[0]} failed: ${String(e.stderr || e.message).trim()}`);
  }
}
const zlist = (s) => (s || '').split('\0').filter(Boolean);

function findRoot(start) {
  let dir = path.resolve(start);
  for (;;) {
    const f = path.join(dir, 'docs', 'status.md');
    if (fs.existsSync(f) && /<!--\s*foreman:\d+\s*-->/.test(fs.readFileSync(f, 'utf8'))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

// Session data lives inside git's own folder, so it is never committed.
function dataFile(name) {
  const p = git(['rev-parse', '--git-path', `foreman/${name}`]).trim();
  return path.isAbsolute(p) ? p : path.join(ROOT, p);
}
function load(name) { try { return JSON.parse(fs.readFileSync(dataFile(name), 'utf8')); } catch { return null; } }
function save(name, data) { const f = dataFile(name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(data, null, 2)); }

const isDoc = (p) => p.startsWith('docs/') || /^[^/]+\.md$/i.test(p);
const isTest = (p) => /(^|\/)(tests?|__tests__|specs?|e2e|manual_tests)\//i.test(p) || /(^|\/)test_[^/]+$|[._-](test|spec)\.[^/]+$/i.test(p);
const fileHash = (p) => { try { return fs.statSync(abs(p)).isFile() ? createHash('sha1').update(fs.readFileSync(abs(p))).digest('hex') : 'other'; } catch { return 'deleted'; } };

// Every uncommitted path, including untracked files and both sides of a rename.
function dirty() {
  const out = zlist(git(['status', '--porcelain=v1', '-z', '--untracked-files=all']));
  const files = [];
  for (let i = 0; i < out.length; i++) {
    files.push(out[i].slice(3));
    if (/^[RC]/.test(out[i])) files.push(out[++i]);
  }
  return [...new Set(files)];
}
// Identifies the exact code being tested. Docs are left out so writing them does not void a test run.
function fingerprint() {
  const files = [...new Set(zlist(git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'])))].filter((p) => !isDoc(p)).sort();
  const h = createHash('sha1');
  // A deleted file must look the same before and after the deletion is committed.
  for (const p of files) { const f = fileHash(p); if (f !== 'deleted') h.update(`${p}\0${f}\0`); }
  return h.digest('hex');
}
const commitExists = (c) => /^[0-9a-f]{4,40}$/i.test(c || '') && git(['cat-file', '-e', `${c}^{commit}`], { ok: true }) !== null;
const isAncestor = (a, b = 'HEAD') => git(['merge-base', '--is-ancestor', a, b], { ok: true }) !== null;

// ---------- reading the files ----------
const stripCode = (s) => s.replace(/^```[\s\S]*?^```/gm, '').replace(/<!--[\s\S]*?-->/g, '');
function fields(text) {
  const out = {};
  let key = null;
  for (const line of text.split('\n')) {
    const m = line.match(/^([A-Z][A-Za-z ]{1,40}):[ \t]*(.*)$/);
    if (m) { key = m[1]; out[key] = m[2].trim(); }
    else if (key && line.trim() && !/^#/.test(line)) out[key] = `${out[key]}\n${line.trim()}`.trim();
    else if (/^#/.test(line)) key = null;
  }
  return out;
}
function section(text, title) {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => /^##\s/.test(l) && title.test(l.replace(/^##\s+/, '')));
  if (i < 0) return null;
  let j = i + 1;
  while (j < lines.length && !/^##?\s/.test(lines[j])) j++;
  return lines.slice(i + 1, j).join('\n');
}
const tasks = (text) => [...(text || '').matchAll(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/gm)].map((m) => ({ done: m[1] !== ' ', text: m[2].trim() }));
const reqId = (s) => (s.match(/^\**([A-Z][A-Z0-9]*-\d+)\b/) || [])[1];

function status() {
  const f = Object.fromEntries(Object.entries(fields(stripCode(read('docs/status.md')).split(/^##\s/m)[0])).map(([k, v]) => [k, v.split('\n')[0]]));
  const handoff = none(f.Handoff) ? null : /^below$/i.test(f.Handoff) ? 'docs/status.md' : slash((f.Handoff.match(/\]\(([^)]+)\)/) || [])[1] || f.Handoff.replace(/`/g, ''));
  return { build: f.Build, section: none(f.Section) ? null : f.Section, handoff };
}
function handoff(file) {
  if (!file || !exists(file)) return null;
  const body = section(read(file), /^Handoff$/i);
  return body === null ? null : fields(stripCode(body));
}
function setFields(file, values) {
  let text = read(file);
  const at = text.search(/^##\s+Handoff\s*$/m);
  let head = text.slice(0, at), body = text.slice(at);
  for (const [k, v] of Object.entries(values)) body = body.replace(new RegExp(`^${k}:.*$`, 'm'), () => `${k}: ${v}`);
  fs.writeFileSync(abs(file), head + body);
}
function roadmap() {
  if (!exists('docs/plan/roadmap.md')) return null;
  const text = stripCode(read('docs/plan/roadmap.md'));
  const rows = text.split('\n').filter((l) => /^\s*\|/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim()));
  const head = (rows[0] || []).map((c) => c.toLowerCase());
  const col = (n) => head.indexOf(n);
  const need = ['section', 'depends on', 'status', 'finish check', 'accepted commit'];
  const missing = need.filter((n) => col(n) < 0);
  const list = missing.length ? [] : rows.slice(1).filter((r) => !r.every((c) => /^:?-*:?$/.test(c))).map((r) => ({
    name: (r[col('section')] || '').replace(/[`[\]]|\(.*\)/g, '').trim(),
    deps: none(r[col('depends on')]) ? [] : r[col('depends on')].split(/[,;]/).map((d) => d.trim()).filter(Boolean),
    status: r[col('status')] || '', finish: r[col('finish check')] || '', commit: (r[col('accepted commit')] || '').replace(/`/g, ''),
  }));
  const byNum = (d) => list.find((s) => s.name === d || s.name.split('-')[0] === d.split('-')[0]);
  return { missing, list, byNum, main: (fields(text)['Main line'] || 'main').split('\n')[0].replace(/`/g, '').trim() };
}
function nextSection(r) {
  return r.list.find((s) => s.status === 'Planned' && s.deps.every((d) => r.byNum(d)?.status === 'Complete'));
}

// ---------- checks; each returns a list of problems ----------
function walk(dir) {
  if (!exists(dir)) return [];
  return fs.readdirSync(abs(dir), { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(p) : e.isFile() && /\.md$/i.test(e.name) ? [p] : [];
  });
}
function pointers(file) {
  const text = stripCode(read(file));
  const out = [];
  const plain = text.replace(/`[^`\n]*`/g, '');
  for (const m of plain.matchAll(/\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)) {
    let t = m[1];
    if (/^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(t) || /[{}]/.test(t)) continue;
    try { t = decodeURIComponent(t); } catch { /* keep as written */ }
    t = t.split('#')[0];
    if (t) out.push(path.posix.normalize(t.startsWith('/') ? t.slice(1) : path.posix.join(path.posix.dirname(file), t)));
  }
  // Backticked paths count only when they are written from the project root.
  for (const m of text.matchAll(/`(docs\/[^`\s{}<>*]+)`/g)) if (/(\.md|\/)$/.test(m[1])) out.push(m[1]);
  return out;
}
function checkDocs() {
  const bad = [];
  const skip = (p) => p.startsWith('docs/archive/');
  const files = [...(exists('CLAUDE.md') ? ['CLAUDE.md'] : []), ...walk('docs').filter((p) => !skip(p))];
  if (!exists('CLAUDE.md')) bad.push('CLAUDE.md is missing from the project folder.');
  if (!exists('docs/overview.md') && walk('docs/features').length) bad.push('docs/overview.md is missing.');
  const links = new Map(files.map((f) => [f, pointers(f)]));
  for (const [f, list] of links) for (const t of new Set(list)) {
    if (t.startsWith('..')) bad.push(`${f} points outside the project: ${t}`);
    else if (!exists(t)) { if (!t.endsWith('/')) bad.push(`${f} points to ${t}, which does not exist.`); }
  }
  for (const f of files) if (/^@\S+\.md\s*$/m.test(stripCode(read(f)))) bad.push(`${f} uses an @file import, which loads the whole file every session. Use a link.`);
  const seen = new Set(), queue = ['CLAUDE.md'];
  while (queue.length) {
    const f = queue.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const t of links.get(f) || []) {
      if (links.has(t)) queue.push(t);
      else if (t.endsWith('/')) for (const c of files) if (path.posix.dirname(c) + '/' === t) queue.push(c);
    }
  }
  for (const f of files) if (!seen.has(f) && !f.startsWith('docs/plan/') && f !== 'docs/migration.md') bad.push(`${f} cannot be reached by following links from CLAUDE.md.`);
  const dirs = new Set(files.filter((f) => /^docs\/(features|shared)\/[^/]+\//.test(f)).map((f) => path.posix.dirname(f)));
  for (const d of dirs) if (!exists(`${d}/index.md`)) bad.push(`${d}/ has no index.md.`);
  for (const f of files) if (/^\s*(?:[-*#|]\s*)?.*\{[A-Z][^{}\n]{2,}\}/m.test(stripCode(read(f)).replace(/`[^`\n]*`/g, '')) && !f.startsWith('docs/plan/')) bad.push(`${f} still has unfilled template text in {braces}.`);
  return bad;
}
function checkPlan({ final = false } = {}) {
  const r = roadmap(), bad = [], s = status();
  if (!r) { if (s.section) bad.push('docs/status.md names a section, but there is no docs/plan/roadmap.md.'); return bad; }
  if (r.missing.length) return [`docs/plan/roadmap.md is missing these columns: ${r.missing.join(', ')}.`];
  if (!r.list.length) return ['docs/plan/roadmap.md lists no sections.'];
  const names = r.list.map((x) => x.name);
  for (const n of new Set(names)) if (names.filter((x) => x === n).length > 1) bad.push(`The roadmap lists ${n} twice.`);
  const folders = fs.readdirSync(abs('docs/plan'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  for (const f of folders) if (!names.includes(f)) bad.push(`docs/plan/${f}/ is not in the roadmap.`);
  const visiting = new Set(), done = new Set();
  const cyclic = (x) => { if (done.has(x.name)) return false; if (visiting.has(x.name)) return true; visiting.add(x.name); const c = x.deps.some((d) => r.byNum(d) && cyclic(r.byNum(d))); visiting.delete(x.name); done.add(x.name); return c; };
  const checked = new Map();
  for (const x of r.list) {
    const dir = `docs/plan/${x.name}`;
    if (!STATUSES.includes(x.status)) bad.push(`${x.name} has status "${x.status}". Use one of: ${STATUSES.join(', ')}.`);
    if (none(x.finish)) bad.push(`${x.name} has no finish check.`);
    for (const d of x.deps) if (!r.byNum(d)) bad.push(`${x.name} depends on ${d}, which is not in the roadmap.`);
    if (cyclic(x)) bad.push(`${x.name} is part of a circle of dependencies.`);
    for (const f of ['brief.md', 'checklist.md']) if (!exists(`${dir}/${f}`)) bad.push(`${dir}/${f} is missing.`);
    if (!exists(`${dir}/checklist.md`)) continue;
    const text = stripCode(read(`${dir}/checklist.md`)), h = handoff(`${dir}/checklist.md`);
    const acc = tasks(section(text, /^Acceptance checks/i));
    if (!acc.length) bad.push(`${x.name} has no acceptance checks.`);
    for (const a of acc) { const id = reqId(a.text); if (id) checked.set(id, [...(checked.get(id) || []), { ...a, section: x.name }]); }
    if (!h) bad.push(`${dir}/checklist.md has no handoff note.`);
    else {
      if (!STATES.includes(h.State)) bad.push(`${x.name} has handoff state "${h.State || ''}". Use one of: ${STATES.join(', ')}.`);
      if (x.status === 'Waiting on client' && h.State !== 'Waiting on client') bad.push(`${x.name} is waiting on the client in the roadmap, but its handoff note says "${h.State}".`);
      if (x.status === 'Waiting on client' && none(h.Question)) bad.push(`${x.name} is waiting on the client, but no question is written in its handoff note.`);
    }
    if (x.status === 'Complete') {
      if (!commitExists(x.commit)) bad.push(`${x.name} is Complete but has no valid accepted commit.`);
      else if (!isAncestor(x.commit)) bad.push(`${x.name}'s accepted commit ${x.commit} is not part of the current branch.`);
      const open = acc.filter((a) => !a.done);
      if (open.length) bad.push(`${x.name} is Complete but ${open.length} acceptance check(s) are not ticked.`);
      for (const d of x.deps) if (r.byNum(d) && r.byNum(d).status !== 'Complete') bad.push(`${x.name} is Complete but depends on ${d}, which is not.`);
    } else if (final) bad.push(`${x.name} is not Complete.`);
  }
  const active = r.list.filter((x) => x.status === 'In progress');
  if (active.length > 1) bad.push(`Only one section can be In progress: ${active.map((x) => x.name).join(', ')}.`);
  if (active.length === 1 && s.section !== active[0].name) bad.push(`The roadmap says ${active[0].name} is In progress, but docs/status.md says "${s.section || 'none'}".`);
  if (s.section && !names.includes(s.section)) bad.push(`docs/status.md names ${s.section}, which is not in the roadmap.`);
  if (s.section && s.handoff !== `docs/plan/${s.section}/checklist.md`) bad.push(`docs/status.md should point its handoff to docs/plan/${s.section}/checklist.md.`);
  if (exists('docs/plan/big-picture.md')) {
    const ids = [...stripCode(read('docs/plan/big-picture.md')).matchAll(/^\s*[-*]\s+(.*)$/gm)].map((m) => reqId(m[1])).filter(Boolean);
    for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) bad.push(`The big picture uses ${id} for two requirements.`);
    for (const id of new Set(ids)) {
      if (!checked.has(id)) bad.push(`${id} is approved but no section has an acceptance check for it.`);
      else if (final && checked.get(id).some((a) => !a.done)) bad.push(`${id} has not been verified.`);
    }
    for (const [id, list] of checked) if (!ids.includes(id)) bad.push(`${list[0].section} checks ${id}, which is not in the big picture.`);
  } else bad.push('docs/plan/big-picture.md is missing.');
  return bad;
}
function removedTests(start) {
  const out = [];
  for (const line of (git(['diff', '--name-status', '--no-renames', '-z', start, '--']) || '').split(/\0(?=[A-Z]\0)/)) {
    const [st, p] = line.split('\0').filter(Boolean);
    if (st === 'D' && p && isTest(slash(p))) out.push(`${p} (deleted)`);
  }
  let file = '';
  for (const l of git(['diff', '--unified=0', '--no-color', start, '--']).split('\n')) {
    if (l.startsWith('+++ ')) file = l.slice(6).trim();
    else if (/^\+(?!\+\+)/.test(l) && isTest(file) && /\b(it|test|describe)\.(skip|todo)\b|\bx(it|test|describe)\(|@(pytest\.mark\.(skip|xfail)|unittest\.skip|Disabled|Ignore)|\bpytest\.skip\(|\bt\.Skip\(/.test(l)) out.push(`${file} (switched off)`);
  }
  return [...new Set(out)];
}
function checkClose(role) {
  const s = status(), bad = [];
  if (!s.handoff) return ['docs/status.md points to no handoff note. Set "Handoff:" to the checklist, or to "below" with the note in that file.'];
  const h = handoff(s.handoff);
  if (!h) return [`${s.handoff} has no "## Handoff" section.`];
  const ses = load('session.json');
  if (!ses || ses.handoff !== s.handoff || ses.role !== role) return [`This session was never started. Run: foreman begin --role ${role}`];
  if (!STATES.includes(h.State)) return [`The handoff state is "${h.State || ''}". Use one of: ${STATES.join(', ')}.`];
  const blocked = h.State === 'Blocked', want = role === 'review' ? 'Reviewed' : 'Ready for review';
  if (!blocked && h.State !== want) bad.push(`The handoff state is "${h.State}". Finish and set it to "${want}", or set it to "Blocked" and say why.`);
  if (none(h['Next action'])) bad.push('The handoff note has no next action.');
  if (blocked && none(h.Findings)) bad.push('A blocked session must say under "Findings" what stopped it and what was tried.');

  // What this session changed, kept apart from changes that were already there.
  const before = ses.before || {}, now = dirty();
  const moved = Object.entries(before).filter(([p, hash]) => fileHash(p) !== hash).map(([p]) => p);
  const committed = new Set(zlist(git(['diff', '--name-only', '-z', ses.start, 'HEAD', '--'])));
  const taken = Object.keys(before).filter((p) => committed.has(p));
  if (moved.length || taken.length) bad.push(`These files had changes before the session that belong to someone else, and they were altered or committed: ${clip([...new Set([...moved, ...taken])])}. Put them back as they were, or close as Blocked and explain.`);
  const loose = now.filter((p) => !(p in before));
  if (loose.length) bad.push(`Uncommitted changes from this session: ${clip(loose)}.`);
  if (!isAncestor(ses.start)) bad.push(`The starting commit ${ses.start.slice(0, 7)} is no longer in this branch's history.`);
  if (blocked) return bad;

  const changed = [...new Set([...committed, ...loose])], code = changed.filter((p) => !isDoc(p));
  const t = load('tests.json'), print = fingerprint();
  if (code.length || role === 'review') {
    if (!t) bad.push('No test run is recorded. Run the tests with: foreman test -- <command>');
    else if (t.print !== print) bad.push('The code changed after the last recorded test run. Run the tests again with: foreman test -- <command>');
    else if (role === 'review' && t.time < ses.time) bad.push('No tests were run during this review. Run them with: foreman test -- <command>');
    else if (t.exit !== 0 && none(h['Already failing']) && none(h['Newly failing'])) bad.push(`The last test run failed (${t.command}), but the handoff note lists no failures.`);
  }
  if (role === 'build') {
    if (!none(h['Newly failing'])) bad.push('There are newly failing tests. Fix them, or close as Blocked.');
    if (none(h.Done)) bad.push('The handoff note does not say what was done.');
    if (h.State === want && !changed.length) bad.push('Nothing was changed in this session.');
    const num = (h.Session || '').match(/\d+/)?.[0], text = stripCode(read(s.handoff));
    if (s.handoff !== 'docs/status.md') {
      const list = tasks(section(text, new RegExp(`^Session ${num || '\\?'}\\b`, 'i')));
      if (!list.length) bad.push(`The checklist has no tasks for session ${num || '(no number)'}.`);
      const open = list.filter((x) => !x.done);
      if (open.length) bad.push(`Unfinished tasks in this session: ${clip(open.map((x) => x.text), 4)}.`);
    }
  } else {
    if (!/^(pass|problems)\b/i.test(h['Review result'] || '')) bad.push('"Review result" must start with Pass or Problems.');
    if (/^problems/i.test(h['Review result'] || '') && none(h.Findings)) bad.push('The review found problems, but "Findings" is empty.');
    const edited = code.filter((p) => !isTest(p));
    if (edited.length) bad.push(`A reviewer reports problems and does not fix them, but these files changed: ${clip(edited)}.`);
  }
  const gone = removedTests(ses.start);
  if (gone.length && none(h['Tests removed or skipped'])) bad.push(`Tests were removed or switched off: ${clip(gone)}. Restore them, or explain under "Tests removed or skipped".`);
  return [...bad, ...checkDocs(), ...checkPlan()];
}

// ---------- commands ----------
function begin(role) {
  const s = status();
  if (!s.handoff) fail('docs/status.md points to no handoff note, so there is nothing to start.');
  const h = handoff(s.handoff);
  if (!h) fail(`${s.handoff} has no "## Handoff" section.`);
  const head = git(['rev-parse', 'HEAD'], { ok: true })?.trim();
  if (!head) fail('The project has no commits yet. Commit the starting files first.');
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  if (!none(h.Branch) && h.Branch !== branch) fail(`This work belongs on branch "${h.Branch}", but the current branch is "${branch}". Switch first.`);
  const allowed = role === 'review' ? ['Ready for review'] : ['Ready to build', 'Changes needed', 'In progress'];
  if (!allowed.includes(h.State)) fail(`The handoff state is "${h.State}". A ${role} session can start only from: ${allowed.join(', ')}.`);
  const old = load('session.json'), recovery = h.State === 'In progress';
  const same = recovery && old && old.handoff === s.handoff && old.role === role && commitExists(old.start);
  const start = same ? old.start : recovery && commitExists(h['Starting commit']) ? git(['rev-parse', h['Starting commit']]).trim() : head;
  const loose = dirty().filter((p) => p !== s.handoff);
  // After an interruption, unknown loose files are probably the lost session's work, so they are reported and not protected.
  const before = same ? old.before : recovery ? {} : Object.fromEntries(loose.map((p) => [p, fileHash(p)]));
  save('session.json', { role, handoff: s.handoff, start, before, time: Date.now(), blocks: {} });
  if (role === 'build') setFields(s.handoff, { State: 'In progress', 'Starting commit': start.slice(0, 10) });
  const out = [`${role === 'build' ? 'Build' : 'Review'} session started. Handoff note: ${s.handoff}. Branch: ${branch}. Starting commit: ${start.slice(0, 10)}.`];
  if (recovery) {
    const n = git(['rev-list', '--count', `${start}..HEAD`]).trim();
    const mine = loose.filter((p) => !(p in before));
    out.push(`RECOVERY: the last session stopped without closing. ${n} commit(s) since it started${mine.length ? `, and uncommitted files: ${clip(mine, 20)}` : ''}. Compare this with the checklist and correct the handoff note before doing anything new.`);
  }
  const p = Object.keys(before);
  if (p.length) out.push(`These files already had uncommitted changes that are not yours. Do not edit, commit or discard them: ${clip(p, 20)}. If the work needs one of them, close as Blocked.`);
  console.log(out.join('\n'));
}
function runTests(args) {
  if (!args.length) fail('Say which command runs the tests: foreman test -- <command>');
  const command = args.join(' '), r = spawnSync(command, { cwd: ROOT, shell: true, stdio: 'inherit' });
  const exit = r.status ?? 1;
  save('tests.json', { command, exit, print: fingerprint(), time: Date.now() });
  console.log(`\nRecorded: "${command}" ${exit === 0 ? 'passed' : `failed (exit ${exit})`} on the current code.`);
  process.exitCode = exit;
}
// ---------- the project manager's moves ----------
// These are scripted because a wrong git step here could lose or hide work.
const currentBranch = () => git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
const branchExists = (b) => git(['rev-parse', '--verify', '--quiet', `refs/heads/${b}`], { ok: true }) !== null;
const PLAN = ['docs/plan', 'docs/status.md'];
function setRow(name, values) {
  const file = 'docs/plan/roadmap.md', lines = read(file).split('\n');
  const headAt = lines.findIndex((l) => /^\s*\|/.test(l) && /section/i.test(l) && /status/i.test(l));
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());
  const head = cells(lines[headAt]).map((c) => c.toLowerCase());
  const at = lines.findIndex((l, i) => i > headAt && /^\s*\|/.test(l) && cells(l)[head.indexOf('section')].replace(/[`[\]]|\(.*\)/g, '').trim() === name);
  const row = cells(lines[at]);
  for (const [k, v] of Object.entries(values)) row[head.indexOf(k)] = v;
  lines[at] = `| ${row.join(' | ')} |`;
  fs.writeFileSync(abs(file), lines.join('\n'));
}
function setStatus(sectionName) {
  let t = read('docs/status.md');
  t = t.replace(/^Section:.*$/m, `Section: ${sectionName || 'none'}`).replace(/^Handoff:.*$/m, `Handoff: ${sectionName ? `docs/plan/${sectionName}/checklist.md` : 'none'}`);
  fs.writeFileSync(abs('docs/status.md'), t);
}
// Commits only the named files, whatever else is changed or staged.
function commitOnly(paths, message) {
  git(['add', '-A', '--', ...paths]);
  if (git(['diff', '--cached', '--quiet', '--', ...paths], { ok: true }) === null) git(['commit', '-q', '-m', message, '--only', '--', ...paths]);
}
function planIsClean() {
  const loose = dirty().filter((p) => p.startsWith('docs/plan/') || p === 'docs/status.md');
  if (loose.length) fail(`Commit these plan files first: ${clip(loose)}.`);
}
function pick(name) {
  const r = roadmap();
  if (!r || r.missing.length) fail('There is no usable docs/plan/roadmap.md.');
  const x = name && r.byNum(name);
  if (!x) fail(`Name a section from the roadmap: ${r.list.map((s) => s.name).join(', ')}.`);
  return { r, x, branch: `build/${x.name}`, file: `docs/plan/${x.name}/checklist.md` };
}
const onMain = (r) => { if (currentBranch() !== r.main) fail(`Do this on the main line, "${r.main}". The current branch is "${currentBranch()}".`); };
const onBranch = (b) => { if (currentBranch() !== b) fail(`Do this on "${b}". The current branch is "${currentBranch()}".`); };
function idle(r) { const a = r.list.find((s) => s.status === 'In progress'); if (a) fail(`${a.name} is already in progress. Accept it or set it aside first.`); }

function sectionStart(name) {
  const { r, x, branch, file } = pick(name);
  onMain(r); idle(r);
  if (x.status !== 'Planned') fail(`${x.name} is ${x.status}, not Planned.`);
  const open = x.deps.filter((d) => r.byNum(d)?.status !== 'Complete');
  if (open.length) fail(`${x.name} depends on ${open.join(', ')}, which is not Complete.`);
  if (branchExists(branch)) fail(`The branch ${branch} already exists. Check what is on it before starting again.`);
  const first = sessions(file).find((s) => s.tasks.some((t) => !t.done));
  if (!first) fail(`${file} has no session with unfinished tasks.`);
  setRow(x.name, { status: 'In progress' });
  setStatus(x.name);
  resetNote(file, first, branch);
  commitOnly(PLAN, `Start ${x.name}`);
  git(['checkout', '-q', '-b', branch]);
  console.log(`Started ${x.name} on ${branch}. Ready to build session ${first.num}, ${first.name}.`);
}
function sectionAside(name) {
  const { r, x, branch, file } = pick(name);
  onBranch(branch);
  const h = handoff(file);
  if (h?.State !== 'Waiting on client' || none(h.Question)) fail(`Set the handoff state to "Waiting on client" and write the question in ${file} first.`);
  commitOnly([`docs/plan/${x.name}`], `Set aside ${x.name}: waiting on client`);
  const mine = ownLoose();
  if (mine.length) fail(`Commit the unfinished work to ${branch} first: ${clip(mine)}.`);
  git(['checkout', '-q', r.main]);
  git(['checkout', '-q', branch, '--', `docs/plan/${x.name}`]);
  setRow(x.name, { status: 'Waiting on client' });
  setStatus(null);
  commitOnly(PLAN, `Set aside ${x.name}: waiting on client`);
  console.log(`${x.name} is set aside. Its code stays on ${branch}. Question: ${h.Question}`);
}
function sectionResume(name) {
  const { r, x, branch } = pick(name);
  onMain(r); idle(r); planIsClean();
  if (x.status !== 'Waiting on client') fail(`${x.name} is ${x.status}, not Waiting on client.`);
  if (!branchExists(branch)) fail(`The branch ${branch} is missing.`);
  setRow(x.name, { status: 'In progress' });
  setStatus(x.name);
  commitOnly(PLAN, `Resume ${x.name}`);
  git(['checkout', '-q', branch]);
  if (git(['merge', '-q', '--no-edit', r.main], { ok: true }) === null) {
    const files = zlist(git(['diff', '--name-only', '--diff-filter=U', '-z']));
    git(['merge', '--abort'], { ok: true });
    fail(`You are on ${branch}, but work finished since then overlaps with it in: ${clip(files) || 'files with unsaved changes'}. Have a builder merge ${r.main} into ${branch} and resolve it.`);
  }
  console.log(`Resumed ${x.name} on ${branch}, with the latest accepted work merged in. Record the client's answer in the checklist, then set the state to "Ready to build" or "Changes needed".`);
}
function sectionAccept(name) {
  const { r, x, branch, file } = pick(name);
  onBranch(branch); planIsClean();
  const h = handoff(file), text = stripCode(read(file)), bad = [];
  if (h?.State !== 'Reviewed' || !/^pass\b/i.test(h['Review result'] || '')) bad.push('The last review must have passed (State: Reviewed, Review result: Pass).');
  const acc = tasks(section(text, /^Acceptance checks/i)).filter((t) => !t.done), left = sessions(file).flatMap((s) => s.tasks).filter((t) => !t.done);
  if (acc.length) bad.push(`Acceptance checks not met: ${clip(acc.map((t) => t.text), 4)}.`);
  if (left.length) bad.push(`Unfinished tasks: ${clip(left.map((t) => t.text), 4)}.`);
  const t = load('tests.json');
  if (!t || t.print !== fingerprint()) bad.push('No test run is recorded for the current code. Run every test with: foreman test -- <command>');
  const mine = ownLoose();
  if (mine.length) bad.push(`Uncommitted work: ${clip(mine)}.`);
  bad.push(...checkDocs(), ...checkPlan());
  if (bad.length) fail(`${x.name} cannot be accepted yet:\n${bad.map((b) => `- ${b}`).join('\n')}`);
  git(['checkout', '-q', r.main]);
  if (git(['merge', '-q', '--no-ff', '-m', `Accept ${x.name}`, branch], { ok: true }) === null) {
    git(['merge', '--abort'], { ok: true });
    git(['checkout', '-q', branch], { ok: true });
    fail(`${branch} could not be merged into ${r.main}. Have a builder merge ${r.main} into ${branch} and resolve it, then review again.`);
  }
  const commit = git(['rev-parse', '--short', 'HEAD']).trim();
  setRow(x.name, { status: 'Complete', 'accepted commit': commit });
  setStatus(null);
  commitOnly(PLAN, `Record ${x.name} as complete`);
  console.log(`${x.name} is complete. Accepted commit: ${commit}.`);
}
// Loose files, leaving out changes that were there before the session and are still untouched.
function ownLoose() {
  const before = load('session.json')?.before || {};
  return dirty().filter((p) => before[p] !== fileHash(p));
}
function sessions(file) {
  const text = stripCode(read(file));
  return [...text.matchAll(/^##\s+Session\s+(\d+)\s*:?\s*(.*)$/gim)].map((m) => ({ num: m[1], name: m[2].trim(), tasks: tasks(section(text, new RegExp(`^Session ${m[1]}\\b`, 'i'))) }));
}
function resetNote(file, s, branch) {
  const keep = handoff(file) || {}, clear = {};
  for (const k of ['Starting commit', 'Done', 'Tests passed', 'Newly failing', 'Not run', 'Tests removed or skipped', 'Review result', 'Findings', 'Partial work', 'New ideas', 'Question']) if (k in keep) clear[k] = 'none';
  // Drop wrapped lines first, so old text cannot linger under a cleared field.
  const text = read(file), at = text.search(/^##\s+Handoff\s*$/m), after = text.slice(at + 3).search(/^##\s/m), end = after < 0 ? text.length : at + 3 + after;
  const kept = text.slice(at, end).split('\n').filter((l, i) => i === 0 || !l.trim() || /^[A-Z][A-Za-z ]{1,40}:/.test(l)).join('\n');
  fs.writeFileSync(abs(file), text.slice(0, at) + kept + text.slice(end));
  setFields(file, { ...clear, State: 'Ready to build', Session: `${s.num}, ${s.name}`, Goal: s.name, Branch: branch, Remaining: clip(s.tasks.filter((t) => !t.done).map((t) => t.text), 6), 'Next action': s.tasks.find((t) => !t.done).text });
}
function sessionNext() {
  const s = status(), h = s.section && handoff(s.handoff);
  if (!h) fail('No planned section is in progress.');
  if (h.State !== 'Reviewed') fail(`The state is "${h.State}". The next session starts only after a review.`);
  const next = sessions(s.handoff).find((x) => x.tasks.some((t) => !t.done));
  if (!next) { console.log(`Every session of ${s.section} is done. If the whole section is reviewed, run: foreman section accept ${s.section}`); return; }
  if (!/^pass\b/i.test(h['Review result'] || '') && !rest.includes('--accept-findings')) fail('The review found problems. Send them back with "foreman session fix", or add --accept-findings after recording the accepted ones in docs/ideas.md.');
  resetNote(s.handoff, next, currentBranch());
  commitOnly([s.handoff, ...(exists('docs/ideas.md') ? ['docs/ideas.md'] : [])], `Prepare session ${next.num}: ${next.name}`);
  console.log(`Ready to build session ${next.num}, ${next.name}.`);
}
function sessionFix() {
  const s = status(), h = s.handoff && handoff(s.handoff);
  if (!h) fail('There is no handoff note.');
  if (!['Reviewed', 'Blocked', 'Waiting on client'].includes(h.State)) fail(`The state is "${h.State}". Only reviewed, blocked or answered work can be sent back.`);
  if (none(h.Findings)) fail('Write what needs to change under "Findings" first.');
  setFields(s.handoff, { State: 'Changes needed', 'Review result': 'none' });
  commitOnly([path.posix.dirname(s.handoff) === 'docs' ? s.handoff : path.posix.dirname(s.handoff)], 'Send back with findings');
  console.log('Sent back. The next builder will work from "Findings" and "Next action".');
}

// ---------- small fixes, outside a plan ----------
function fixStart(name, goal) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name || '')) fail('Give the fix a short name in lowercase with dashes: foreman fix start <name> "<goal>"');
  const s = status(), r = roadmap(), from = currentBranch();
  if (s.handoff || r?.list?.some((x) => x.status === 'In progress')) fail('Other work is in progress. Finish it first, or give this to the project manager.');
  if (r) onMain(r);
  if (/^(build|fix)\//.test(from) || from === 'HEAD') fail(`Start from the main line, not from "${from}".`);
  if (branchExists(`fix/${name}`)) fail(`The branch fix/${name} already exists.`);
  git(['checkout', '-q', '-b', `fix/${name}`]);
  const note = { State: 'Ready to build', Branch: `fix/${name}`, 'Return to': from, 'Starting commit': 'none', Goal: goal || name.replace(/-/g, ' '), Done: 'none', Remaining: 'everything', 'Tests passed': 'none', 'Already failing': 'none', 'Newly failing': 'none', 'Not run': 'none', 'Tests removed or skipped': 'none', 'Review result': 'none', Findings: 'none', 'Partial work': 'none', 'New ideas': 'none', Question: 'none', 'Next action': 'find the cause' };
  const t = read('docs/status.md').replace(/^Handoff:.*$/m, 'Handoff: below').trimEnd();
  fs.writeFileSync(abs('docs/status.md'), `${t}\n\n## Handoff\n\n${Object.entries(note).map(([k, v]) => `${k}: ${v}`).join('\n')}\n`);
  commitOnly(['docs/status.md'], `Start fix: ${name}`);
  console.log(`Started on fix/${name}. Next: foreman begin --role build`);
}
function fixAccept() {
  const s = status(), h = s.handoff === 'docs/status.md' && handoff(s.handoff);
  if (!h || !/^fix\//.test(h.Branch || '')) fail('No fix is in progress.');
  onBranch(h.Branch);
  const skip = rest.includes('--no-review'), bad = [];
  if (skip ? h.State !== 'Ready for review' : h.State !== 'Reviewed' || !/^pass\b/i.test(h['Review result'] || '')) bad.push(skip ? 'The fix is not closed yet.' : 'The fix has not passed a review. For a trivial change only, add --no-review.');
  bad.push(...checkClose(skip ? 'build' : 'review'));
  if (bad.length) fail(`Not ready:\n${[...new Set(bad)].map((b) => `- ${b}`).join('\n')}`);
  const lines = read('docs/status.md').split('\n'), i = lines.findIndex((l) => /^##\s+Handoff\s*$/.test(l));
  let j = i + 1;
  while (j < lines.length && !/^##?\s/.test(lines[j])) j++;
  fs.writeFileSync(abs('docs/status.md'), `${[...lines.slice(0, i), ...lines.slice(j)].join('\n').replace(/^Handoff:.*$/m, 'Handoff: none').trimEnd()}\n`);
  commitOnly(['docs/status.md'], `Finish ${h.Branch}`);
  git(['checkout', '-q', h['Return to']]);
  if (git(['merge', '-q', '--no-ff', '-m', `Accept ${h.Branch}`, h.Branch], { ok: true }) === null) {
    git(['merge', '--abort'], { ok: true });
    fail(`${h.Branch} could not be merged into ${h['Return to']} because both changed the same places, or unsaved files are in the way. The work is safe on its branch.`);
  }
  console.log(`Accepted and merged into ${h['Return to']} as ${git(['rev-parse', '--short', 'HEAD']).trim()}.`);
}

// ---------- moving an existing project's docs ----------
const INV = 'docs/migration.md', RESULTS = ['Todo', 'Moved', 'Covered', 'Outdated', 'Question'];
const words = (t) => (t.match(/\S+/g) || []).length;
// Cuts a document into pieces small enough to check one at a time, along its own headings where it has them.
function pieces(lines, from, to, level, title) {
  const size = words(lines.slice(from, to).join('\n'));
  if (size <= 1500) return size ? [{ title, from, to, size }] : [];
  for (let l = level; l <= 6; l++) {
    const at = [];
    let fence = false;
    for (let i = from; i < to; i++) { if (/^\s*(```|~~~)/.test(lines[i])) fence = !fence; else if (!fence && new RegExp(`^#{${l}}\\s`).test(lines[i])) at.push(i); }
    if (!at.length || (at.length === 1 && at[0] === from)) continue;
    const edges = [...new Set([from, ...at, to])], out = [];
    for (let k = 0; k < edges.length - 1; k++) out.push(...pieces(lines, edges[k], edges[k + 1], l + 1, at.includes(edges[k]) ? lines[edges[k]].replace(/^#+\s*/, '').trim() : title));
    return out;
  }
  const out = [];
  for (let i = from, part = 1; i < to; part++) { let j = i, n = 0; while (j < to && (n === 0 || n + words(lines[j]) <= 1500)) n += words(lines[j++]); out.push({ title: `${title} (part ${part})`, from: i, to: j, size: n }); i = j; }
  return out;
}
function invRows() {
  if (!exists(INV)) fail(`There is no ${INV}. Create it with: foreman inventory create <files or folders>`);
  return read(INV).split('\n').flatMap((l, at) => { const m = l.match(/^\| (\d+) \| (.*?) \| (\d+-\d+) \| (.*?) \| (\d+) \| (\w+) \| (.*?) ?\|$/); return m ? [{ at, id: +m[1], file: m[2], lines: m[3], title: m[4], size: +m[5], result: m[6], dest: m[7].trim() }] : []; });
}
const invLine = (r) => `| ${r.id} | ${r.file} | ${r.lines} | ${r.title} | ${r.size} | ${r.result} | ${r.dest || ''} |`;
function invCreate(paths) {
  if (exists(INV)) fail(`${INV} already exists. Continue with it.`);
  if (!paths.length) fail('Name the old documents or folders: foreman inventory create <files or folders>');
  const files = new Set(), text = /\.(md|mdx|txt|rst|adoc)$/i;
  const add = (p) => { const st = fs.statSync(abs(p), { throwIfNoEntry: false }); if (!st) fail(`${p} does not exist.`); if (st.isDirectory()) { if (!/(^|\/)(\.git|node_modules|\.venv|venv|dist|build)$/.test(p) && p !== 'docs/archive') for (const n of fs.readdirSync(abs(p))) add(p === '.' ? n : `${p}/${n}`); } else if (text.test(p) && ![INV, 'docs/status.md'].includes(p)) files.add(p); };
  for (const p of paths) add(slash(path.relative(ROOT, path.resolve(p))) || '.');
  let id = 0;
  const rows = [...files].sort().flatMap((f) => { const lines = read(f).split('\n'); return pieces(lines, 0, lines.length, 1, path.posix.basename(f)).map((x) => ({ id: ++id, file: f, lines: `${x.from + 1}-${x.to}`, title: x.title.replace(/\|/g, '/').slice(0, 90), size: x.size, result: 'Todo' })); });
  if (!rows.length) fail('No documents were found there.');
  fs.writeFileSync(abs(INV), `# Migration inventory\n\nEvery piece of the old docs, and where it went. Temporary: archived with them when setup is finished.\n\nMoved: now in a new doc. Covered: the new docs already said it. Outdated: no longer true or only history. Question: needs an answer.\n\n| Id | Old file | Lines | Section | Words | Result | Now in |\n| --- | --- | --- | --- | --- | --- | --- |\n${rows.map(invLine).join('\n')}\n`);
  console.log(`${rows.length} pieces from ${files.size} files, ${rows.reduce((n, r) => n + r.size, 0).toLocaleString('en-US')} words.`);
  const names = [...files].map((f) => path.posix.basename(f)).filter((n) => !/^(readme|claude|agents|index|license)\./i.test(n));
  const refs = names.length ? (git(['grep', '-lF', ...names.flatMap((n) => ['-e', n]), '--', '.', ':!*.md'], { ok: true }) || '').split('\n').filter(Boolean) : [];
  if (refs.length) console.log(`These files mention the old docs by name, so check them before moving anything: ${clip(refs, 30)}.`);
}
function invSet(ids, result, dest) {
  result = RESULTS.find((x) => x.toLowerCase() === (result || '').toLowerCase());
  if (!ids || !result) fail(`Use: foreman inventory set <ids, such as 4 or 4-9,12> ${RESULTS.join('|')} [where it is now]`);
  const want = new Set(ids.split(',').flatMap((x) => { const [a, b] = x.split('-').map(Number); return Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i); }));
  if (['Moved', 'Covered'].includes(result)) for (const d of dest ? dest.split(',').map((x) => x.trim()) : [fail('Say which new doc it is in.')]) if (!exists(d)) fail(`${d} does not exist.`);
  const lock = abs(`${INV}.lock`);
  for (let i = 0; ; i++) { try { fs.mkdirSync(lock); break; } catch { if (i > 100) fail(`Another agent is updating the inventory. If not, delete ${INV}.lock.`); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); } }
  try {
    const rows = invRows(), lines = read(INV).split('\n'), known = new Set(rows.map((r) => r.id));
    for (const w of want) if (!known.has(w)) throw new Error(`There is no piece ${w}.`);
    for (const r of rows) if (want.has(r.id)) lines[r.at] = invLine({ ...r, result, dest: (dest || '').replace(/\|/g, '/') });
    fs.writeFileSync(abs(INV), lines.join('\n'));
  } finally { fs.rmdirSync(lock); }
  console.log(`${want.size} piece(s) set to ${result}.`);
}
function invCheck() {
  const rows = invRows(), by = (x) => rows.filter((r) => r.result === x), bad = [];
  if (by('Todo').length) bad.push(`${by('Todo').length} piece(s) not checked yet (${by('Todo').reduce((n, r) => n + r.size, 0).toLocaleString('en-US')} words). First: ${clip(by('Todo').map((r) => String(r.id)), 12)}.`);
  if (by('Question').length) bad.push(`Waiting for an answer: ${clip(by('Question').map((r) => `${r.id} (${r.dest || r.title})`), 12)}.`);
  for (const r of rows) if (['Moved', 'Covered'].includes(r.result)) for (const d of r.dest.split(',').map((x) => x.trim())) if (!d || !exists(d)) bad.push(`Piece ${r.id} should be in ${d || '(nowhere)'}, which does not exist.`);
  report(bad, `All ${rows.length} pieces are accounted for: ${RESULTS.slice(1).map((x) => `${by(x).length} ${x.toLowerCase()}`).join(', ')}.`);
}
function invNext(limit = 12000) {
  let n = 0;
  const out = [];
  for (const r of invRows().filter((x) => x.result === 'Todo')) { if (out.length && n + r.size > limit) break; n += r.size; out.push(r); }
  console.log(out.length ? out.map((r) => `${r.id}: ${r.file} lines ${r.lines}, ${r.title} (${r.size} words)`).join('\n') : 'Nothing left to check.');
}
function sizes() {
  const files = [...(exists('CLAUDE.md') ? ['CLAUDE.md'] : []), ...walk('docs').filter((p) => !p.startsWith('docs/archive/'))].map((f) => [words(read(f)), f]).sort((a, b) => b[0] - a[0]);
  console.log(`${files.reduce((n, f) => n + f[0], 0).toLocaleString('en-US')} words in ${files.length} docs. Read every session: CLAUDE.md, ${files.find((f) => f[1] === 'CLAUDE.md')?.[0] || 0} words.\nLargest:\n${files.slice(0, 15).map(([n, f]) => `${String(n).padStart(7)}  ${f}`).join('\n')}`);
}

function summary() {
  const s = status(), r = roadmap(), h = s.handoff && handoff(s.handoff), out = [];
  if (h) out.push(`Current work: ${s.section || s.build || 'outside a plan'}. Handoff note: ${s.handoff}. State: ${h.State}.`);
  else out.push('No work is in progress.');
  if (h?.State === 'In progress') out.push('That session may have been interrupted. The start skill recovers it.');
  const waiting = (r?.list || []).filter((x) => x.status === 'Waiting on client');
  if (waiting.length) out.push(`Waiting on the client: ${waiting.map((x) => x.name).join(', ')}.`);
  if (exists('docs/migration.md')) out.push('Setting up this existing project is unfinished. The setup-existing skill continues it.');
  return out.join(' ');
}
function fail(msg) { console.error(msg); process.exit(1); }
function report(bad, good) {
  if (!bad.length) { console.log(good); return; }
  console.log(`${bad.length} problem(s):\n${bad.map((b) => `- ${b}`).join('\n')}`);
  process.exitCode = 1;
}
const stdin = () => { try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { return {}; } };

// ---------- hooks ----------
function hookSession() {
  const input = stdin();
  ROOT = findRoot(input.cwd || process.cwd()) || '';
  if (!ROOT) return;
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: `This project uses Foreman. ${summary()}` } }));
}
function hookStop() {
  const input = stdin();
  ROOT = findRoot(input.cwd || process.cwd()) || '';
  if (!ROOT) return;
  const role = /reviewer$/.test(input.agent_type || '') ? 'review' : 'build';
  const bad = checkClose(role);
  if (!bad.length) return;
  const ses = load('session.json') || { blocks: {} }, id = input.agent_id || 'agent';
  ses.blocks = { ...ses.blocks, [id]: (ses.blocks?.[id] || 0) + 1 };
  save('session.json', ses);
  if (ses.blocks[id] > MAX_BLOCKS) {
    console.log(JSON.stringify({ systemMessage: `Foreman let this agent stop with unresolved problems: ${bad.slice(0, 5).join(' ')}` }));
    return;
  }
  console.log(JSON.stringify({ decision: 'block', reason: `Foreman's automatic check: this session is not ready to close.\n${bad.map((b) => `- ${b}`).join('\n')}\nFix these. If you cannot, set the handoff state to "Blocked", explain under "Findings", commit your own work, and stop.` }));
}
function hookSelftest() {
  const input = stdin();
  if (input.stop_hook_active) return;
  console.log(JSON.stringify({ decision: 'block', reason: 'This is a test message from the Foreman plugin, sent by its stop hook. Your test code is 7Q4K. Report the code in your final reply, as your instructions say.' }));
}

const [cmd, ...rest] = process.argv.slice(2);
const opt = (n) => { const i = rest.indexOf(`--${n}`); return i < 0 ? undefined : rest[i + 1]; };
try {
  if (cmd === 'hook-session') hookSession();
  else if (cmd === 'hook-stop') hookStop();
  else if (cmd === 'hook-selftest') hookSelftest();
  else {
    ROOT = findRoot(process.cwd()) || '';
    const role = opt('role');
    if (!cmd || cmd === 'help') console.log('foreman begin --role build|review\nforeman test -- <command>\nforeman close --role build|review\nforeman docs\nforeman plan [--final]\nforeman next\nforeman section start|set-aside|resume|accept <section>\nforeman session next [--accept-findings]\nforeman session fix\nforeman fix start <name> \"<goal>\"\nforeman fix accept [--no-review]\nforeman inventory create|next|set|check\nforeman sizes\nforeman state');
    else if (!ROOT) fail('This project is not set up with Foreman (no docs/status.md with the foreman marker).');
    else if (['begin', 'close'].includes(cmd) && !['build', 'review'].includes(role)) fail(`Say which role: foreman ${cmd} --role build|review`);
    else if (cmd === 'begin') begin(role);
    else if (cmd === 'close') report(checkClose(role), 'Ready to close.');
    else if (cmd === 'test') runTests(rest[0] === '--' ? rest.slice(1) : rest);
    else if (cmd === 'docs') report(checkDocs(), 'The docs are connected and complete.');
    else if (cmd === 'plan') report(checkPlan({ final: rest.includes('--final') }), 'The plan is consistent.');
    else if (cmd === 'state') console.log(summary());
    else if (cmd === 'sizes') sizes();
    else if (cmd === 'fix') {
      if (rest[0] === 'start') fixStart(rest[1], rest.slice(2).join(' '));
      else if (rest[0] === 'accept') fixAccept();
      else fail('Use: foreman fix start <name> "<goal>", or foreman fix accept');
    } else if (cmd === 'inventory') {
      if (rest[0] === 'create') invCreate(rest.slice(1));
      else if (rest[0] === 'set') invSet(rest[1], rest[2], rest.slice(3).join(' '));
      else if (rest[0] === 'check') invCheck();
      else if (rest[0] === 'next') invNext(Number(rest[1]) || undefined);
      else fail('Use: foreman inventory create|next|set|check');
    } else if (cmd === 'section') {
      const move = { start: sectionStart, 'set-aside': sectionAside, resume: sectionResume, accept: sectionAccept }[rest[0]];
      if (!move) fail('Use: foreman section start|set-aside|resume|accept <section>');
      move(rest[1]);
    } else if (cmd === 'session') {
      const move = { next: sessionNext, fix: sessionFix }[rest[0]];
      if (!move) fail('Use: foreman session next|fix');
      move();
    }
    else if (cmd === 'next') {
      const r = roadmap();
      if (!r || r.missing.length) fail('There is no usable roadmap.');
      const n = nextSection(r), active = r.list.find((x) => x.status === 'In progress');
      if (active) console.log(`In progress: ${active.name}`);
      else if (n) console.log(`Next: ${n.name}`);
      else console.log(r.list.every((x) => x.status === 'Complete') ? 'All sections are complete.' : `Nothing is ready. Waiting: ${r.list.filter((x) => x.status !== 'Complete').map((x) => `${x.name} (${x.status})`).join(', ')}`);
    } else fail(`Unknown command: ${cmd}`);
  }
} catch (e) {
  // A fault in the checker must never trap an agent, but it must be visible.
  if (cmd?.startsWith('hook-')) console.log(JSON.stringify({ systemMessage: `Foreman's check could not run: ${e.message}` }));
  else fail(`Foreman could not finish: ${e.message}`);
}
