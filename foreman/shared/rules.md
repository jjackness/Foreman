# Foreman operating rules

The single definition of how files, states and sessions work. Skills and agents point here and do not repeat it. File formats are in `templates/`, next to this file.

`foreman` below means: `node "<plugin folder>/scripts/foreman.mjs"`. The skill or agent that sent you here gives the full path.

## Who owns each fact

Each kind of fact has one home. Everywhere else links to it.

| File | The only place for | Updated by |
| --- | --- | --- |
| `CLAUDE.md` | How to work in this project | Setup, upkeep |
| `docs/product.md` | Who it is for, what it should be like, its principles | Brainstorm, with client approval |
| `docs/overview.md` | What exists, how the parts connect, index of docs | Builder |
| `docs/invariants.md` | What must always stay true | Workflow creation, project manager |
| `docs/features/`, `docs/shared/` | How the product works now | Builder |
| `docs/plan/big-picture.md` | What the client approved for this build | Brainstorm; project manager after an approved change |
| `docs/plan/roadmap.md` | Sections, order, status, accepted commits | Project manager |
| `docs/plan/<section>/brief.md` | What one section must deliver | Project manager |
| `docs/plan/<section>/checklist.md` | Tasks, acceptance checks, handoff note | Project manager, builder, reviewer |
| `docs/status.md` | Where work is now | Project manager |
| `docs/decisions/` | Significant choices and why | Whoever decides |
| `docs/ideas.md` | Ideas and known problems not yet planned | Any agent |

While a brainstorm is under way, its working notes are in `docs/plan/brainstorm.md`. They are deleted once the big picture is approved.

## Writing docs

- Describe how things work now. Replace old text; git keeps the history.
- Explain what a feature does, why, and which files hold it. The code shows the rest.
- A doc exists only when it has something to say.
- Point to other docs with Markdown links, and say when to read them. Never use `@file` imports.
- Every doc can be reached from `CLAUDE.md` by following links.
- Every folder below `features/` and `shared/` has an `index.md` that points one level down.
- Split a doc when its topics change independently, when most tasks need only one part, or when a part stands on its own. Otherwise a long doc stays whole. Details are moved, never dropped, to save space.
- No passwords, keys or private data.

## Handoff note

One note carries work from agent to agent. For planned work it is the `## Handoff` part of the section's `checklist.md`. For a small fix it is a `## Handoff` part in `docs/status.md`, which `foreman fix start` adds and `foreman fix accept` removes. It is replaced each session, never added to.

| State | Set by | Who acts next |
| --- | --- | --- |
| Ready to build | Project manager | Builder |
| In progress | `foreman begin` | The same agent, or a new one recovering the work |
| Ready for review | Builder | Reviewer |
| Reviewed | Reviewer | Project manager |
| Changes needed | Project manager | Builder |
| Blocked | Builder or reviewer | Project manager |
| Waiting on client | Project manager | Client |

## Section status in the roadmap

`Planned`, `In progress`, `Waiting on client`, `Complete`. Only one section is In progress at a time. `foreman next` names the next section whose dependencies are complete.

## Branches

The roadmap names the main line, usually `main`.

- Each section is built on its own branch, `build/<section>`, created from the main line.
- `roadmap.md` and `status.md` are edited only on the main line, before a section branch is created or after work returns to the main line. This keeps them from conflicting.
- The project manager moves work with `foreman section start`, `set-aside`, `resume` and `accept`, and `foreman session next` and `fix`. These keep the roadmap, `status.md`, handoff note and branches in step. Do not do these moves by hand.
- **Set aside:** the section's plan folder is copied to the main line so its question stays visible. Its code stays on the branch.
- **Accepted:** the branch is merged into the main line and the merge commit is recorded in the roadmap.
- **Small fixes** are made on `fix/<name>` with `foreman fix start` and `accept`, when no section is in progress.
- Pushing to a remote may put changes live. Never push without the client's approval.
- The whole `plan/` folder moves to `docs/archive/` when the build is signed off, not section by section.

## Sessions

1. `foreman begin --role build` (or `review`) records the starting commit and any changes that were already there. Those belong to someone else: never edit, commit or discard them. If it reports RECOVERY, compare the work since the starting commit with the checklist and correct the handoff note before doing anything new.
2. Do the work for this session only. Update the handoff note at each milestone.
3. Run tests through `foreman test -- <command>`, so the result is tied to the exact code that was tested. The last run before closing must cover the affected areas.
4. Update the affected docs, tick finished tasks, fill in the handoff note, commit.
5. `foreman close --role build` (or `review`) lists anything unfinished. The same check runs automatically when a builder or reviewer stops. If something is missing, the agent receives a message that begins "Foreman's automatic check". It is genuine: fix what it lists, or close as Blocked.

A session that cannot finish closes as **Blocked**: say what stopped it, what was tried and what each attempt showed, and commit the work to the section's branch. This is always allowed and is better than an untrue "Ready for review".

## Testing

The rule is no new failures, and every acceptance check met. A failure that was there before is recorded, and does not stop the work.

| When | Run |
| --- | --- |
| Start | Tests for the area being changed, to learn what already fails |
| During work | Tests for what is being built |
| Close | Tests for the affected areas |
| Review | Acceptance checks, the reviewer's own tests, connected features |
| Section finished | Everything |
| Build finished | Everything, plus the product tried from start to finish |

Changes to stored data, sign-in or payments always run everything. Never weaken, skip or remove a test to make work pass. If one is truly out of date, name it under "Tests removed or skipped" with the reason.

## Talking to the client

The client may have no technical background. Use plain language, describe choices by their effect, and give a recommendation they can accept. Sub-agents never address the client: they report to the agent that launched them.

Always ask before: changing what the client gets, spending money, signing up for a service, deleting data, discarding finished work, going live, or trading away security or privacy. An approval covers that one action only.
