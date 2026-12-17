# Build vs. Vendor Gate

Use during planning (`doc/planning/<slug>.md`) for non-trivial capabilities where proven libraries exist.

1. **Inspect Primary Sources**: Read the candidate library's official docs/API and core code directly — never decide on reputation or summaries alone.
2. **Add `## Build vs. Vendor` to the Plan** across 5 axes:
   - **Interface & Internals**: Core mechanism, state ownership, clean adapter wrapping without violating boundaries.
   - **Performance & Resources**: CPU complexity, memory footprint, hot-path alloc/GC impact.
   - **Extensibility & Lock-in**: Future headroom and ease of patching/swapping behind the adapter.
   - **Maintenance & Compatibility**: Readability/size, permissive license, runtime/platform support, maintenance risk.
   - **Verdict**: Explicit `Build` vs `Vendor` decision weighing in-house + edge-case cost vs adoption + wrapping + long-term risk.
