---
name: setup-new
description: Prepares an empty folder for a new Foreman project and points the client to the brainstorm. Use when someone wants to start a new project or product with Foreman.
disable-model-invocation: true
---

# Set up a new project

Templates are in `${CLAUDE_PLUGIN_ROOT}/shared/templates/`. `foreman` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/foreman.mjs"`. The client may have no technical background, so keep everything you say plain and short.

1. **Check the folder.** If `docs/status.md` already has a `foreman` marker, the project is set up: say so, report `foreman state`, and stop. If the folder holds code or documents, stop, and say to run `/foreman:setup-existing` instead. Do not move or change what is there.
2. **Check the tools.** Node 18 or newer and git must be installed. If one is missing, explain what it is for and where to get it (nodejs.org, git-scm.com), and stop.
3. **Check the location.** If the folder is inside OneDrive, Dropbox, iCloud or similar, say that syncing can occasionally interfere with the project's history, and recommend a normal folder such as one directly under their user folder. Continue if they prefer to stay.
4. **Ask two things,** in one message:
   - What is the idea, in a sentence or two?
   - How comfortable are they with technical detail? Offer: none, some, or a lot.
5. **Create the files:**
   - `CLAUDE.md` from the template. Fill in the name, the idea and "The client". Keep only links to docs that exist, which for now is `docs/status.md`. Leave out "Commands".
   - `docs/status.md` from the template, unchanged.
   - `.gitignore` covering secrets (`.env`, `.env.*`, `*.pem`, `*.key`), dependency and build folders, logs, and system files.
6. **Start the history.** Run `git init -b main` if there is no repository. If git has no name or email configured, set them for this project only, using what the client gives you or a neutral placeholder. Commit.
7. **Check** with `foreman docs` and fix anything it lists.
8. **Finish.** In two or three sentences, say that the project is ready and that the next step is to open a new session in this folder and run `/foreman:brainstorm`. Do not start brainstorming here.
