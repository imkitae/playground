# Plan Gate, Worktree Isolation & PR/Merge Flow

Use for T2/T3 tasks before coding and when integrating into `main`.

## 1. Plan Gate
1. Check conversation and top-level `doc/planning/` (ignore `_template.md` and never read `doc/planning/done/*`).
2. **Active plan exists**: reuse `<slug>` for `git worktree add .worktrees/<slug> -b <feat|fix>/<slug>`. Move untracked/modified `doc/planning/<slug>.md` from `main` into the worktree.
3. **No active plan**: create worktree first, then run `references/planning.md` to write `.worktrees/<slug>/doc/planning/<slug>.md`.
4. Isolate local ports/temp directories when running concurrent worktrees.

## 2. Archive, Push & Merge Gate
1. Self-review `git diff` against `.agents/rules/`; confirm target-matched checks pass after final edit.
2. Archive plan: `git mv doc/planning/<slug>.md doc/planning/done/<slug>.md`.
3. Sync with `origin/main` (`git fetch origin main && git rebase origin/main`, or merge if already pushed) to resolve shared doc conflicts inside the worktree. Scope doc edits to affected sections; defer `doc/status.md` to `main` integration.
4. Commit cleanly. For T3 (or when PR requested): `git push -u origin <branch>`, open PR (`gh pr create` or report push URL), and **wait for user merge approval** (unless pre-approved).
5. On approval: merge to `main` (keep union of test files on conflict), update `doc/status.md`, push `main`, remove `.worktrees/<slug>`, delete branch.

## 3. Trunk-Based Branching & Releases
- **Single Trunk**: `main` is always releasable (no long-lived `dev`/`prod` branches). Delete short-lived `feat/*`/`fix/*` worktrees/branches immediately after merge.
- **Release Cuts (`vX.Y.Z`)**: Bump project version on `main`, create immutable annotated tag (`git tag -a vX.Y.Z`), and run the release build/package command. Never re-tag published releases.
- **Hotfixes**: Only when `main` has unreleased changes, branch `hotfix/vX.Y.Z` from the release tag, cut patch release, and merge/cherry-pick to `main`.
