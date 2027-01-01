---
name: workflow-creation
description: Turns an approved big picture into a complete build plan, with a roadmap and a brief and checklist for each section, for the project manager to carry out. Use after a Foreman brainstorm is approved.
disable-model-invocation: true
---

# Create the build plan

Turn the approved big picture into a plan that agents who were not here can carry out without guessing. You decide the technical approach. The client approves the result.

`foreman` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/foreman.mjs"`. Templates are in `${CLAUDE_PLUGIN_ROOT}/shared/templates/`. Read `${CLAUDE_PLUGIN_ROOT}/shared/rules.md` once now.

## 1. Read

Read `CLAUDE.md`, `docs/product.md` and `docs/plan/big-picture.md`. If the big picture is not approved, say to finish `/foreman:brainstorm` first, and stop. Work on the main line.

If something is already built, also read the overview, the invariants and the docs of every feature this touches. If a roadmap already exists, you are adding to it: keep finished sections as they are, and say which planned ones change.

## 2. Choose the approach

Decide the tools, the overall structure, how data is stored, where it will run, and how it will be tested. Prefer well-known tools that agents handle reliably and that cost little to run. Check current versions, prices and limits instead of relying on memory.

Weigh build effort, running costs, outside services, limits on growth, upkeep, and how hard it would be to switch later. Write each significant choice in `docs/decisions/`, with the reason.

Never ask the client to choose between technologies. Raise a choice only if it costs money, limits what the product can do, needs an account, or is hard to change later. Describe its effect and recommend an answer they can simply accept.

## 3. Try what is uncertain

If much depends on something unproven, build the smallest trial that settles it, in a temporary folder outside the project, and record what it showed in the decision. If part of the big picture turns out not to work, tell the client what is possible instead before planning further.

## 4. Divide into sections

- Each section ends with something the client can see or try, wherever possible.
- The riskiest part comes early, before much depends on it.
- Groundwork is only what the next sections need. The first section also sets up the project so that it runs and can be tested, and writes `docs/shared/testing.md`, `docs/overview.md` and the commands in `CLAUDE.md`.
- Include work that is easily forgotten: error messages, empty and first-time states, security, backups, phones and accessibility where they matter, and going live. Going live is its own section and always waits for the client.
- Divide each section into sessions, each small enough for one agent to build, test and document comfortably. When in doubt, make them smaller.

## 5. Write the files

From the templates:

- `docs/plan/roadmap.md`: sections in order as `01-name`, `02-name`, each with what it depends on, status `Planned`, and a finish check in the client's terms.
- `docs/plan/<section>/brief.md`: stands on its own. It names the invariants at risk and lists exactly which docs, and which parts of them, to read first. Settle the details a builder would otherwise guess, such as limits, rounding, order and what happens with wrong input.
- `docs/plan/<section>/checklist.md`: acceptance checks that cite requirement numbers and say how each is shown, then tasks grouped by session. Keep `State: Ready to build`. Later checklists are drafts that the project manager corrects when their turn comes.
- `docs/invariants.md`, if anything must always hold.
- `docs/status.md`: set `Build:` to the build's name. Leave `Section:` and `Handoff:` as `none`.

Every numbered requirement needs an acceptance check in some section, and no section builds what nobody asked for. Link new docs from `CLAUDE.md` as its template shows. Run `foreman plan` and `foreman docs`, fix what they list, and commit.

## 6. Get a second look

Launch the `foreman:auditor` agent with "Audit the plan." It patches clear mistakes and returns judgment calls to you. Settle those. If the plan changed substantially, have a new auditor look once more. After two rounds, take anything still open to the client.

## 7. Get approval

Show the client one page in plain language:

- The sections in order, and what they can try after each
- The main technical choices, each with its effect on them
- Any costs, accounts or keys needed, and when
- What the second look changed
- Questions, each with a recommendation

Change the plan until they approve, then commit. Say that the next step is to open a new session and run `/foreman:project-manager`, and that it can keep working while they are away. Do not build here.
