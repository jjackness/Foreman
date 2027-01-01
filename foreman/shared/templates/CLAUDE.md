# {Project name}

{One or two sentences: what this is and who it is for.}

## The client

{How technical they are, and how to explain things to them. Example: "No technical background. Use plain language, explain choices by their effect, and never ask them to choose between technologies."}

## Finding your way

- Start with [docs/status.md](docs/status.md). It points to any work in progress.
- [docs/overview.md](docs/overview.md) shows what exists and which doc to open. Open only what the task needs.
- Before proposing or designing anything a user will see, read [docs/product.md](docs/product.md).
- Before changing how anything behaves, read [docs/invariants.md](docs/invariants.md).
- Building a planned section: read its brief and checklist in `docs/plan/`.
- Do not read `docs/archive/` unless asked. It is out of date.

## Maintaining the docs

Docs are part of the task. A task is not complete until they match the code.

- Behavior changed: update that feature or shared doc.
- Something added, moved or removed: update the overview and any index that points to it.
- A significant choice made: add a file to `docs/decisions/`.
- Work left unfinished: keep the handoff note current.
- Describe how things work now. Replace old text instead of adding to it, and keep each fact in one place.

## Rules

- Stay within the task. Add worthwhile ideas to `docs/ideas.md` instead of building them, and tell the user about them.
- Mark a task done only after running its checks. Report any that fail.
- Ask before anything hard to undo: deleting data, restructuring stored data, or departing from the agreed plan. A sub-agent reports back to the agent that launched it instead.
- If the docs and the code disagree, work out which is right, fix the other, and say so.
- Keep passwords and keys out of code and docs.

## Commands

{How to run, test and build. Leave this section out until they exist.}
