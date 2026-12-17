# TDD Delivery (T2 Fast Path / T3 Red-Green-Harden)

> Skip for T0/T1 (`.agents/rules/agent-workflow.md`). Run verification commands from `AGENTS.md`.

## T2 Standard (Fast Path)
Multi-file enhancement, refactor, or module extension without new subsystems/contracts:
1. Complete Plan Gate + worktree (`references/worktree-and-pr.md`).
2. Implement per `doc/planning/<slug>.md`, update/add unit tests, run target-matched checks after final edit.
3. Update affected docs only if contracts/behavior changed, archive plan, integrate.

## T3 Feature (Red-Green-Harden)
New subsystem, architecture/boundary change, or core public API change:
1. **Red**: Write unit/contract tests first (behavior, extremes, negative error contracts, perf/purity); confirm failure.
2. **Green**: Implement minimally with clean boundaries until targeted tests pass.
3. **Harden**: Run one adversarial edge-case pass, add reproducing tests, fix, re-run target-matched checks.
4. Proceed to `references/docs-and-retro.md` and `references/worktree-and-pr.md`.
