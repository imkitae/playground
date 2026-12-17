## Summary
- **Tier**: `T1` / `T2` / `T3`
- **Plan**: `doc/planning/done/<slug>.md` *(N/A for T1)*
- **What changed**:

## Reuse & Regression Check
- Reused existing modules/helpers:
- Audited callers, shared state, and contracts for side effects:

## Verification
- [ ] `./scripts/dev check --changed` (or `--all`) passed after final edit
- [ ] New/updated unit or contract tests cover edge cases and error paths
- [ ] Docs updated only where contracts/behavior changed (`doc/status.md` deferred to `main` merge)
