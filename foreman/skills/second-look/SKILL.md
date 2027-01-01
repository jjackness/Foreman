---
name: second-look
description: Audits a Foreman big picture, build plan or set of migrated docs with fresh eyes, before anything is built from it. Use through the foreman:auditor agent, or when the client asks for a plan to be checked, such as after changing it or returning to an old one.
argument-hint: "[big picture | plan | accuracy | lost knowledge]"
---

# Second look

Find what the author could not see. Judge only what the files say. If something makes sense only to someone who was there, it is a gap.

If this conversation wrote the files being audited, do not audit them here. Launch a new `foreman:auditor` agent instead.

`foreman` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/foreman.mjs"`. It checks the form of the files. You check the meaning.

## Audit the big picture

Read only `docs/product.md` and `docs/plan/big-picture.md`. Report and change nothing, because both belong to the client. List:

- Everything you would have to guess to build it
- Everything `product.md` promises or implies that no requirement covers. Walk through its "What using it is like" step by step and ask what the person would see and touch at each one
- Requirements that conflict, say two things, or could not be checked
- Cases nobody mentioned: wrong input, nothing there yet, two people at once, someone stopping halfway, someone who should not have access
- Risks or running costs that are missing

## Audit the plan

Read `docs/product.md`, the big picture, the roadmap, the decisions, and every brief and checklist. Run `foreman plan`. Check that:

- Together, the sections deliver what `product.md` describes and not only the numbered requirements. Someone must be able to use the finished product
- Nothing was added that the client did not ask for
- Each section has what it needs from earlier ones, and the riskiest part is early
- Each session is small enough for one agent
- Each brief can be followed without guessing, and its reading list is right
- Each acceptance check could fail, and passing it would prove the requirement
- The technical choices fit together, and the tools named exist today and do what the plan relies on. Look them up
- Easily forgotten work is there: error messages, empty states, security, backups, testing, going live

| What you find | What you do |
| --- | --- |
| A clear mistake or omission with one sensible fix | Fix it in the plan files, and list the change |
| A judgment call, or a change to how sections are divided | Return it with a recommendation |
| Something that changes what the client gets | Flag it as a question for the client |

After patching, run `foreman plan` and `foreman docs`, then commit only the files you changed.

## Audit migrated docs

- **Accuracy:** compare each new doc with the code. Correct what is wrong, and report anything that looks like a bug.
- **Lost knowledge:** read the old docs and look for anything important that is missing from the new ones: workarounds and why they exist, rejected options, intentional oddities, what outside services require, past failures, and known bugs. Confirm that it is still relevant, then add it where it belongs.

## Report

Most serious first. For each: what is wrong, where, why it matters, and what you did or recommend. Separate real gaps from preferences, and leave preferences out. If it is sound, say so plainly, and name what you could not check.
