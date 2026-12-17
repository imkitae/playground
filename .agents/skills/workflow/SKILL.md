---
name: workflow
description: Broad development management hub (planning, library evaluation, repo/worktree/PR flow, TDD delivery, and docs/retrospective). Inspect the index below and load only the references needed for the current step.
---

# Development Workflow Index

Load **only** the reference(s) needed for the current step:

| Reference | Load When |
| :--- | :--- |
| [references/planning.md](references/planning.md) | Drafting a deterministic plan (`doc/planning/<slug>.md`) via `grill-me` before coding |
| [references/build-vs-vendor.md](references/build-vs-vendor.md) | Deciding whether to build a non-trivial capability in-house or adopt/vendor a library |
| [references/worktree-and-pr.md](references/worktree-and-pr.md) | Plan Gate, `.worktrees/<slug>` isolation, PRs, or merging/branch cleanup |
| [references/tdd-delivery.md](references/tdd-delivery.md) | T2 fast-path or T3 TDD Red-Green-Harden delivery loops |
| [references/docs-and-retro.md](references/docs-and-retro.md) | Updating drift-resistant docs or running end-of-task retrospectives |
| [references/skill-authoring.md](references/skill-authoring.md) | Creating, splitting, or reorganizing `.agents/skills/` |

Project verification commands and runtime rules live in `AGENTS.md` and `.agents/rules/`.
