# Skill Authoring & Maintenance

Use only when creating, splitting, or reorganizing `.agents/skills/`.

- **Max 2-Tier Lazy Load**: Keep top-level skills as loose, orthogonal domains (`workflow`, `impl`, etc.). No 3rd nesting level.
- **Router vs. Detail**: Top-level `SKILL.md` stays a thin index table (~20–40 lines) with clear `Load When` triggers; procedures live in single-purpose `references/*.md`.
- **Separation of Concerns**: Keep `workflow` app/framework-agnostic. Put runtime/stack specifics under `impl/references/` (or an orthogonal top-level skill).
- **Split Trigger**: Split a `references/*.md` when it mixes unrelated tasks or exceeds ~100–150 lines; never pre-split speculative topics.
