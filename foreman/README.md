# Foreman

Foreman is a Claude Code plugin that takes one person from an idea to a working product. Many separate agent sessions do the work, and organized project docs carry the knowledge between them. You are the client: you decide what gets built, and Foreman manages how.

**This is an early version.** It covers new projects from first idea to finished build. Skills for existing projects, upkeep and small fixes are added next.

## How to use it

Run each in its own new Claude Code session, in your project's folder:

1. `/foreman:setup-new` prepares an empty folder.
2. `/foreman:brainstorm` turns your idea into a description you approve.
3. `/foreman:workflow-creation` turns that into a plan you approve.
4. `/foreman:project-manager` builds it. Run it again whenever you want to continue.

## What it needs

- Claude Code, including the Code side of the Claude desktop app
- Node.js 18 or newer (nodejs.org)
- Git (git-scm.com)

## Check that it works

Start a new Claude Code session and run `/foreman:selftest`. It makes no changes to your files.

## What is inside

| Folder | Holds |
| --- | --- |
| `shared/rules.md` | How files, handoffs, branches and sessions work |
| `shared/templates/` | The format of every project file |
| `scripts/foreman.mjs` | The automatic checks |
| `hooks/` | When the checks run |
| `skills/`, `agents/` | The skills above, the ones agents use, and the building, review and audit agents |
| `practice/` | Makes a small project for trying the agents |
| `tests/` | Practice projects that test the checks: `node --test tests/foreman.test.mjs` |

The checks act only in projects set up with Foreman. They read project files and git history, and store their own notes inside the project's `.git` folder. They send nothing anywhere.
