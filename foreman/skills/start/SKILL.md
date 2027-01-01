---
name: start
description: Opens a working session in a project set up with Foreman. Finds the current handoff note, recovers interrupted work, and records what was already changed or failing. Use before changing anything in a Foreman project, or when asked to continue, resume or pick up where things left off.
argument-hint: "[build | review]"
---

# Start a session

`foreman` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/foreman.mjs"`. The rules for files, states, branches and testing are in `${CLAUDE_PLUGIN_ROOT}/shared/rules.md`. Read it once per session.

1. Read `docs/status.md` and the handoff note it points to. For planned work, also read that section's `brief.md`, `checklist.md` and the docs under "Read first". Read nothing else until the work calls for it.
2. Match the state to your role:

| State | Do this |
| --- | --- |
| Ready to build, Changes needed, In progress | `foreman begin --role build` |
| Ready for review | `foreman begin --role review`, unless you built this work. Then it needs a fresh agent. |
| Blocked, Reviewed, Waiting on client | No session to start. Report the state and what it is waiting for. |
| No handoff note | See below. |

3. Follow what `begin` prints:
   - **RECOVERY:** the last session stopped without closing. Compare the commits and files it lists with the checklist. Untick anything that is not truly finished, tick anything that is, and correct the handoff note before doing new work. Uncommitted files it lists are probably that session's: keep what is sound and say what you discarded.
   - **Files that are not yours:** leave them exactly as they are.
   - **An error:** fix its cause. Do not work around it.
4. Run the tests for the area you will change with `foreman test -- <command>`. The command is in `docs/shared/testing.md` or `CLAUDE.md`. Write failures that already exist under "Already failing".
5. State in one or two sentences what this session will do, then begin.

## When there is no handoff note

If the client described a small, clear task, write a `## Handoff` part in `docs/status.md`, copying the fields from `${CLAUDE_PLUGIN_ROOT}/shared/templates/checklist.md` with `Branch: none` and `State: Ready to build`. Set `Handoff: below`, then continue from step 2.

If it needs decisions about what to build, say that it should be brainstormed first.
