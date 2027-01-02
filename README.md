# Foreman

Foreman is a Claude Code plugin that takes one person from an idea to a working product. You are the client: you describe what you want and make the decisions that matter to you. Foreman plans the work, runs the agents that build and check it, and keeps organized docs so nothing is lost between sessions. You don't need a technical background.

**This is an early version, still being tested.** Start with something small.

## What you need

- Claude Code. The Code side of the Claude desktop app works.
- [Node.js](https://nodejs.org) 18 or newer
- [Git](https://git-scm.com)

## Install

Open a Claude Code session and paste this:

> Run `claude plugin marketplace add jjackness/Foreman` and then `claude plugin install foreman@foreman-suite`. Tell me if either one fails.

Then start a new session and run `/foreman:selftest` to confirm that it works.

## Use

Make an empty folder for your project, outside OneDrive or Dropbox. Run each step in its own new session in that folder:

1. `/foreman:setup-new` prepares the folder.
2. `/foreman:brainstorm` turns your idea into a description you approve.
3. `/foreman:workflow-creation` turns that into a plan you approve.
4. `/foreman:project-manager` builds it. Run it again whenever you want to continue, even if it was interrupted.

Already have a project with code? Run `/foreman:setup-existing` in place of step 1. It documents what you have and archives the old docs, without changing your code. For a large project this is a big job.

Once something is built, `/foreman:fix` repairs a problem or makes a small change.

Building runs several agents, so a large project uses a lot of your Claude usage.

## Update

> Run `claude plugin marketplace update foreman-suite` and then `claude plugin update foreman@foreman-suite`.

More detail is in [foreman/README.md](foreman/README.md).

## License

Free for anyone to use in any way. See [LICENSE](LICENSE).
