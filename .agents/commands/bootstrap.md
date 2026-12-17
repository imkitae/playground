---
description: Bootstrap a new project from this template by configuring stack docs, agent rules, checks, and CI.
---

Bootstrap this repository for the project described below. Follow `.agents/rules/agent-workflow.md` and keep `AGENTS.md <= 30` lines and `doc/status.md <= 20` lines.

1. Update `AGENTS.md` (Stack, Release paths, Key Commands) and `doc/architecture.md` (layer boundaries, core contracts, verification gates).
2. Update `doc/status.md` and `doc/todo.md` with the initial project phase and concrete next milestones (removing template bootstrap items).
3. Add stack-specific rules under `.agents/rules/<stack>-conventions.md` and implementation references under `.agents/skills/impl/references/` (wired into `.agents/skills/impl/SKILL.md`).
4. Wire stack-specific verification checks (`lint`, `unit`, `build`, etc.) into `scripts/checks.js` and `scripts/dev`, and add matching runtime/tool setup to `.github/workflows/ci.yml`.
5. Run `./scripts/dev check --all` to confirm all invariants and contracts pass.

Project specification:
$ARGUMENTS
