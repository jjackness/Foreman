---
name: setup-existing
description: Brings a project that already has code into Foreman. Examines the code, builds organized docs from what is true now, carries over what still matters from old docs, and archives the rest. Use for a project that was not started with Foreman.
disable-model-invocation: true
---

# Set up an existing project

The code shows what the project does. Old docs are claims to check, and are most useful for why things are the way they are. Nothing in the code changes, nothing is deleted, and nothing old is moved until the client approves.

`foreman` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/foreman.mjs"`. Rules are in `${CLAUDE_PLUGIN_ROOT}/shared/rules.md`, and formats in `${CLAUDE_PLUGIN_ROOT}/shared/templates/`. Read the rules once now. The client may have no technical background.

If `docs/migration.md` exists, setup was interrupted. Switch to the `foreman-setup` branch, run `foreman inventory check`, and continue from the first step that is not finished.

## 1. Protect

- Node 18 or newer and git must be installed. If there is no repository, create one and commit, leaving out secrets, dependencies and generated files.
- If there are uncommitted changes, show them to the client and ask whether to commit them first or leave them alone. Never commit passwords or keys.
- Create the branch `foreman-setup`. Never push during setup, because in some projects that publishes the changes. Do not start services or run anything that could touch live data.
- Ask how comfortable the client is with technical detail (none, some, a lot), and whether the product is live.

## 2. Take stock

- List the features as a user would name them, the shared parts, the tests, and how the project is run. Use the folder layout, entry points and existing index docs. Do not read everything.
- Find all existing docs and instructions: documentation folders, READMEs, `CLAUDE.md` at any level, `.claude/rules/`, `AGENTS.md`, and other tools' rule files.
- If `docs/` is already used for something the project publishes or reads, tell the client and agree how to proceed before adding to it.
- Create `docs/status.md` from the template, then run `foreman inventory create <every old doc and folder>`. Note which scripts it says mention the old docs. Some projects read or write them.
- Tell the client what you found, how large the job is, and roughly how many agents it will take. Large projects take several sessions. Commit.

## 3. Document the code

Draft `docs/overview.md` with the list of areas first, so each has a place. Then launch a `foreman:surveyor` for each area, naming the exact docs it is to write. Up to four may run at once if their areas do not overlap. Small areas can share one agent.

Afterwards, finish the overview yourself, including events that cross several areas. Write `docs/invariants.md` and `docs/shared/testing.md` from the reports. Run the tests only if that is safe, and record which already fail. Commit after each round.

## 4. Check the old docs

Use `foreman inventory next` to see what is left. Group pieces by the area they describe and give each group to a `foreman:surveyor`, with the piece numbers and at most about 12,000 words. Newest docs first: when two disagree, the newer one is usually right, and the code settles it. Groups that run at once must not feed the same new doc.

Old logs can be long and mostly history. Reasons and past failures hide in them, so they are normally read in full. If whole folders are already labelled outdated or were replaced by newer docs, offer the client a choice: have one agent skim them for reasons, workarounds and past failures and mark the rest Outdated, or read everything. Recommend skimming for anything two versions old. Say roughly how many agents each choice takes, at about one for every 12,000 words.

Repeat until `foreman inventory check` shows nothing left but questions. Commit after each round.

## 5. Write the rest

- `docs/product.md` from what the code and docs show about who it is for and what it should be like. Mark it as a draft for the client.
- The new `CLAUDE.md` as `docs/CLAUDE.new.md` for now. Keep rules that still apply, and move project detail into `docs/`. Keep `CLAUDE.md` files in subfolders if they hold rules for that folder only.
- `docs/ideas.md`: unfinished work, ideas and known problems that are still relevant.

## 6. Ask the client

Ask only what the code and docs cannot answer, a few at a time, with a recommendation for each: questions in the inventory, possible bugs, and unfinished features that may no longer be wanted. Record the answers and clear the questions.

## 7. Two audits

Launch a new `foreman:auditor` for each, in batches by area if the project is large:

1. "Audit migrated docs for accuracy: <docs>."
2. "Audit migrated docs for lost knowledge: <old files>."

Fix what they return. Repeat an audit if it found a lot.

## 8. Switch over

Show the client a summary: the areas documented, old against new size, what was archived, possible bugs, and five to ten plain statements about how the product works for them to confirm. Ask them to read `docs/product.md`. Say that nothing old has been moved yet, and ask for approval.

Once they approve:

1. Move the old docs to `docs/archive/before-foreman/`, keeping their layout. Include the old `CLAUDE.md` and `docs/migration.md`. Leave files the project itself reads or writes where they are, unless you also update what uses them, and ask before changing code.
2. Put the new `CLAUDE.md` in place. Write `docs/archive/README.md` from its template.
3. Update anything that pointed to the old docs, such as the README.
4. Run `foreman docs`, `foreman sizes` and the tests that are safe to run. Fix what they show.
5. Commit, and ask before merging into the main line. Say whether a push would publish anything. Do not push.

Finish by saying what to do next: `/foreman:brainstorm` for a new feature, `/foreman:fix` for a repair.
