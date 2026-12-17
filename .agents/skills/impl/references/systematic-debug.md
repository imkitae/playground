# Systematic Debugging Protocol

1. **Reproduce deterministically**: Prefer the fastest deterministic test or CLI reproduction before touching GUI/external environments. Capture concrete evidence (logs, state dumps, error traces in `.tmp/`) before guessing.
2. **Hypothesize & isolate**: Form one falsifiable hypothesis at the exact module or layer boundary. Verify or reject it with a targeted probe before editing production code.
3. **Fix & lock**: Apply the minimal fix without weakening invariants or swallowing errors. Add a reproducing negative contract test, then run `./scripts/dev check --changed`.
