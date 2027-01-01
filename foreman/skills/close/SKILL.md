---
name: close
description: Closes a working session in a project set up with Foreman. Checks the work, updates docs and the checklist, writes the handoff note and commits. Use at the end of every session started with Foreman, when work is finished, and when it cannot continue.
---

# Close a session

`foreman` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/foreman.mjs"`.

1. **Test.** Run the tests for every affected area with `foreman test -- <command>`. Do this after the last code change.
2. **Update the docs** that describe what changed: the feature or shared doc, and the overview or index if something was added, moved or removed. Describe how it works now. Copy formats from `${CLAUDE_PLUGIN_ROOT}/shared/templates/`.
3. **Tick the checklist.** Tick this session's tasks only if they are finished. Leave acceptance checks to the reviewer.
4. **Write the handoff note,** replacing the old values. Keep each field short.
   - State: `Ready for review` after building, `Reviewed` after reviewing, or `Blocked`.
   - Done and Remaining: results, not a story of the session.
   - Findings: for a problem, each approach tried, its result and what it showed.
   - Not run: any check that was skipped, and why. Saying so is always better than silence.
   - New ideas: anything worthwhile for the client, also added to `docs/ideas.md`.
   - Next action: specific enough for someone who knows nothing about this session.
5. **Commit** the code and docs together. Add your own files by name, never with `git add -A` or `git add .`, so changes that belong to someone else stay out.
6. **Check** with `foreman close --role build` (or `review`). Fix everything it lists and run it again.

## If you cannot finish

Close as `Blocked`. Under "Findings", say what stopped you and what was tried. Commit your work to the section's branch, even if it is incomplete. An honest blocked close is a good outcome. A false "Ready for review" is not.

## Afterwards

- **A sub-agent** replies to the agent that launched it with the state, the result in two or three sentences, and any question or new idea.
- **Working directly with the client:** say in plain language what now works and how to try it, what is not done, and any new ideas with a recommendation. If the work changed how the product behaves, offer an independent review by a fresh `foreman:reviewer` agent.
