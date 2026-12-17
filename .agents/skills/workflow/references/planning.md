# Deterministic Planning (`doc/planning/<slug>.md`)

Use before coding non-trivial changes (standalone or via `references/worktree-and-pr.md` Plan Gate).

1. **Maximal Detail Before Coding**:
   - Read only relevant live docs/code (`doc/architecture.md`, affected modules/tests; never `doc/planning/done/*`).
   - Specify exact file paths, signatures, data structures, invariants, state transitions, edge cases, error contracts, and unit/integration tests.
   - Apply `references/build-vs-vendor.md` when introducing non-trivial capabilities with existing libraries.
2. **Self-Interview (`grill-me`) Until Deterministic**:
   - Challenge the draft repeatedly to eliminate ambiguities, hidden assumptions, boundary conditions, naming, and integration seams — two independent implementers must produce the same result.
3. **Autonomous Rational Decisions**:
   - Resolve open forks aligned with `.agents/rules/` and `doc/architecture.md`; record concise rationale.
4. **Save**: Copy `doc/planning/_template.md` to `doc/planning/<slug>.md` (kebab-case `<slug>`, no `-plan` suffix). Save in the active worktree during delivery, or repo root when standalone (report path and stop).
