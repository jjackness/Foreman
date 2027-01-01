---
name: selftest
description: Confirms that Foreman's automatic checks work on this computer. Use after installing or updating Foreman, or when the user asks to test Foreman.
disable-model-invocation: true
---

# Foreman self-test

Run these three checks, then report. Do not change any files.

1. Run `node --version` and `git --version`. Node must be 18 or newer.
2. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/foreman.mjs" help`. It should list the commands.
3. Launch the `foreman:selftest` sub-agent in the foreground with the prompt "Run the self-test." Read its final reply. Do not mention a code to it.

Report in plain language:

- **Passed:** the sub-agent's final reply contains `7Q4K`. Only Foreman's stop hook sends that code, so the hook ran and its message arrived.
- **Failed:** the reply is only `DONE`, so the hook did not run. Say so, with the Node and git results. If either is missing, explain that it must be installed (nodejs.org, git-scm.com).
