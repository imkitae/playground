# Architecture & Contracts

> Record stable invariants, module boundaries, and verification gates here. Do not duplicate rules from `.agents/rules/` or hardcode volatile counts.

## 1. Directory & Layer Boundaries
- **Release (`index.html`, `styles.css`, `src/`, `assets/`)**: Static zero-build ES Module web app served directly by GitHub Pages (`gh-pages`). Must never import dev-only tooling (`tests/`, `scripts/`, `.tmp/`).
- **Scene Modules (`src/scenes/*.js`)**: Self-contained lazy-loaded 9:16 scene modules registered in `src/scenes/catalog.js`.
- **Bundled Media (`assets/`)**: Lightweight static assets (`models/`, `videos/`, `audio/`) referenced by relative paths so GitHub Pages serves them without CORS issues.
- **Dev-only (`tests/`, `scripts/`, `doc/`, `.agents/`, `.github/`)**: Verification CLI, contract tests, documentation, and AI workflow configuration.
- **Scratch (`.tmp/`)**: Ephemeral local logs, traces, and temporary artifacts (gitignored).

## 2. Core Contracts
- **Lightweight Lazy Portal Home**: `index.html` + `src/main.js` render the portal catalog immediately with zero WebGL, Three.js, VRM, or MediaPipe loads until a scene card or `#<scene-id>` hash is opened.
- **Mobile-First 9:16 Stage (`100dvh` + `ResizeObserver`)**: `#phone-frame` fits strictly within `#stage-wrap` with zero clipping on mobile portrait and desktop viewports.
- **Scene Module Contract**: Every scene default-exports `{ create({ THREE, renderer, width, height, ... }) }` returning `{ scene, camera, update(t, dt, progress), resize(w, h), dispose() }` plus optional hooks (`loadCustomVrm`, `supportsMocap`, `supportsAudioLipsync`, `syncPlayback`).
- **GitHub Pages Cache-Busting Sync**: When updating `styles.css`, `src/main.js`, or `src/scenes/catalog.js`, bump the shared `?v=...` query string in lockstep across `index.html`, `src/main.js`, and `src/scenes/catalog.js` so CDN caches refresh immediately.
- **Release Branch Sync**: `gh-pages` stays fast-forward synced with `main` on deploy.

## 3. Verification Gates (`scripts/checks.js` SSOT)
- **Pre-merge (local)**: `./scripts/dev check --changed` runs only checks matching modified files (`docs`, `hygiene`, `contracts`).
- **Post-merge / PR (CI)**: `.github/workflows/ci.yml` runs `light` (`docs,hygiene`) or `full` (`--all`) on `push` and `pull_request` to `main`.
- **Document & Hygiene Invariants**: `AGENTS.md <= 30` lines, `doc/status.md <= 20` lines, no `src/` -> `.tmp/` refs, no secret leaks, valid local Markdown links.
