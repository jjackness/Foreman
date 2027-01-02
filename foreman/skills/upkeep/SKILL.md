---
name: upkeep
description: Checks a Foreman project's docs against the code and keeps them accurate, connected and free of clutter. Runs after each finished section through the foreman:keeper agent, or when the user asks to check, clean up or refresh the docs.
argument-hint: "[section just finished, or 'everything']"
---

# Upkeep

Scope: $ARGUMENTS

After a section, cover what it changed: `git diff --stat <accepted commit>^1 <accepted commit>` shows the files, and `docs/overview.md` shows which docs describe them. When asked without a scope, cover everything.

`foreman` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/foreman.mjs"`. The rules for docs are in `${CLAUDE_PLUGIN_ROOT}/shared/rules.md`. Work on the main line, and only when no session is in progress.

Run `foreman docs`, `foreman plan` and `foreman sizes` first. They find broken links, unreachable docs, disagreements in the plan and the largest files. Then judge what they cannot:

1. **Accuracy.** Does each doc match the code? Open the files it names and check its claims.
2. **Gaps.** Did something change that no doc mentions? Does the overview describe how the parts affect each other now?
3. **Duplication.** Is each fact in one place? Keep it where `rules.md` says it belongs, and link from elsewhere.
4. **History.** Remove logs, old values, "previously" and "now also". Say how it is, as if it had always been so. Move the reason for a choice to `docs/decisions/` if it still matters.
5. **Status.** Are finished items gone, and is every line in `docs/status.md` true?
6. **Shape.** Should a doc be split, or small ones combined? Size is a reason to look, not a reason to cut. Move details, never drop them.
7. **`CLAUDE.md`.** It is read every session. Is it still short, and is every rule still needed? Did the same mistake happen twice, so that a new rule is called for?
8. **Ideas.** Are any marked New still waiting for the client? Are any already built?

Limits:

- Fix docs, never code. Report a suspected bug with where and why.
- Ask before removing a rule from `CLAUDE.md`. Never edit `docs/product.md` or `docs/plan/big-picture.md`. Report if they no longer match.
- If a doc and the code disagree and you cannot tell which is right, report it instead of rewriting the doc.

Run `foreman docs` and `foreman plan` again, then commit only your doc changes, separately from anything else. Report in a few lines: what was wrong and is fixed, suspected bugs, and questions or ideas for the client. If everything was fine, say so.
