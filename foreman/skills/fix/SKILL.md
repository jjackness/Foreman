---
name: fix
description: Repairs something broken or makes a small, clear change in a project set up with Foreman, outside a planned build. Finds the actual cause, makes the change, proves it worked and updates the docs. Use when the user reports a bug, slowness or a visual problem, or asks for a small tweak or a dependency update, in a Foreman project.
argument-hint: "[what is wrong, or what to change]"
---

# Fix

The request: $ARGUMENTS

`foreman` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/foreman.mjs"`.

1. **Is this a fix?** Run `foreman state`. If a section is being built, give the problem to the project manager instead: add it to `docs/ideas.md` as a known problem, or to that section's findings if it belongs there. If the request needs decisions about what the product should do, recommend `/foreman:brainstorm`.
2. **Start.** Read the overview and the docs for the area. Run `foreman fix start <short-name> "<goal>"`, then use the `foreman:start` skill.
3. **Find the cause before changing anything.** Reproduce the problem. Follow it to where it begins, not only where it shows. Say what you found and how you know. If you cannot reproduce it, gather evidence instead of guessing. Check whether the same mistake exists elsewhere.
4. **Decide how to prove the change worked:**

| Change | Proof |
| --- | --- |
| Something works incorrectly | A test that fails before the fix and passes after |
| Something is slow | Measured before and after |
| Something looks wrong | Checked in the browser, with a screenshot |
| An outside tool is updated | Tests for everything that uses it, and its release notes read |
| Wording | Read on the page |

5. **Make the smallest change that solves the cause.** Respect `docs/invariants.md`. Leave unrelated improvements for `docs/ideas.md`.
6. **Close** with the `foreman:close` skill.
7. **Review.** Launch a new `foreman:reviewer` agent with "Review the finished fix." If it finds problems, decide on them, run `foreman session fix` and continue from step 3. Skip the review only for a change with no effect on behavior, such as wording.
8. **Accept** with `foreman fix accept` (add `--no-review` if it was skipped).
9. **Tell the client** in plain language what was wrong, what changed, how it was proved, and anything else you noticed. If the product is live, say that the fix is not, and ask before publishing it.

Stop and go back to the client if the fix turns out to be large, would change what the product does, or needs stored data to be changed. After two different approaches have failed, close as Blocked and explain what each one showed.
