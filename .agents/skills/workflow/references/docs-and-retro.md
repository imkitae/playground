# Drift-Resistant Docs & Retrospective

Follow doc SSOT and anti-drift rules in `.agents/rules/agent-workflow.md` §2.

## 1. T3 / Contract Doc Checklist
- Record stable invariants/contracts in `doc/<topic>.md` or `doc/architecture.md`.
- Wire new docs into `doc/index.md`; update `doc/architecture.md` if layer boundaries changed.
- Defer `doc/status.md` updates until `main` integration.

## 2. Confirm-Gated Retrospective (End of T3)
- Propose concrete retrospective items **only** when real workflow/tooling friction occurred.
- Append items to `doc/todo.md` **only after** user confirmation.
