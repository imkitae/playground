---
trigger: model_decision
description: Task tier routing (T0/T1/T2/T3) before loading skills, doc anti-drift/token guards, and problem-solving change hygiene.
---

# Agent Workflow Routing & Doc Guards

## 1. Tier Routing (Classify First)
Tag every task in 1 line (`[T0] ...`) and pick the lightest matching tier. Explicit user overrides ("skip tests", "no PR", "T0") win.

| Tier | Criteria | Route |
| :--- | :--- | :--- |
| **T0 Trivial** | 1–5 line tweak, typo, comment, doc/prompt edit (no logic/contract change) | Direct on `main`; skip checks/docs/skills |
| **T1 Quick** | Single-module small fix or config tweak (≤3 code files, no boundary/contract change) | Direct on `main`; run lint + 1 matching unit test (add 1 test for bug fixes); skip skills |
| **T2 Standard** | Multi-file enhancement, refactor, or existing module extension | Load `workflow` (T2 references) |
| **T3 Feature** | New subsystem, architecture/contract change, or core public API change | Load `workflow` (T3 references) |

- **Auto-Escalate to ≥T2**: Core public API/contract change (value-only config stays T0/T1), architecture/layer boundary change, or ≥4 code files changed.
- **Token Guard (T0/T1)**: Skip `doc/{architecture,status}.md` unless needed.

## 2. Anti-Drift & Token Guards (SSOT)
- Keep `AGENTS.md <= 30` lines and `doc/status.md <= 20` lines (`scripts/checks.js`). Keep `doc/status.md` high-level (milestones + `Next`, no granular file/event lists); update only on `main` integration.
- Record current contracts in `doc/architecture.md` or `doc/<topic>.md` (brief parenthetical only for non-obvious tradeoffs); never duplicate rules across docs.
- Never hardcode volatile test/suite counts or tuning constants in docs.
- Never read `doc/planning/done/*` (completed plan backups) unless explicitly asked.
- Put all temporary dev/test files in `.tmp/` (never `/tmp`).

## 3. Problem-Solving & Change Hygiene
- **Widen the lens first**: Trace surrounding flow, callers, and root cause before patching local symptoms.
- **Reuse before reinventing**: Search existing modules, helpers, and conventions first; extend or compose what fits instead of duplicating logic.
- **Guard against side effects**: Audit callers, shared state, and contracts before editing so changes do not silently break existing behavior.
