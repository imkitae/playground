# Playground — Three.js Shorts Studio Index

- Stack: Zero-build Vanilla ES Modules, Three.js (`0.186.1`), `@pixiv/three-vrm` (`3.6.1`), MediaPipe Tasks Vision, Web Audio API, GitHub Pages (`gh-pages`)
- Release: `index.html`, `styles.css`, `src/`, `assets/`
- Dev-only: `tests/`, `scripts/`, `doc/`, `.agents/`, `.github/`
- Scratch: `.tmp/` only (never `/tmp`)

## Key Commands
- `python3 -m http.server 8080` — local static preview (`http://localhost:8080`)
- `./scripts/dev check [--changed|--all|--only a,b|--dry-run]` — target-matched checks (`scripts/checks.js` SSOT) or full regression
- `./scripts/dev test <contracts|all>` — contract & regression test suites
- `git checkout gh-pages && git merge --ff-only main && git push origin main gh-pages` — publish to GitHub Pages

## References
- Docs index (read on demand): `doc/index.md`
- Architecture & contracts: `doc/architecture.md`
- Rules & skills (auto-discovered): `.agents/rules/`, `.agents/skills/`
