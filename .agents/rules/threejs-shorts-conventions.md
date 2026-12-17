---
trigger: glob
globs:
  - "index.html"
  - "styles.css"
  - "src/**/*.js"
---

# Three.js Shorts Studio Conventions

- **Zero-Build ES Modules**: Keep the app runnable via any static file server and GitHub Pages without a bundler. Load external libraries via the `importmap` in `index.html` or pinned jsDelivr CDN ES module URLs.
- **Lazy Portal Invariant**: Do not eagerly import `three`, `@pixiv/three-vrm`, or `@mediapipe/tasks-vision` at initial page load; load them only when a scene is opened.
- **Cache-Busting Lockstep**: Whenever modifying `styles.css`, `src/main.js`, or `src/scenes/catalog.js`, bump the `?v=...` query string consistently across `index.html`, `src/main.js`, and `src/scenes/catalog.js`.
- **Resource Disposal**: Every scene's `dispose()` must stop active `AudioContext`, microphone/webcam `MediaStream` tracks, `<video>`/`<audio>` playback, and revoke created `blob:` URLs.
- **Mobile Portrait Fit**: Keep layout heights anchored to `100dvh` with `env(safe-area-inset-*)` padding so the 9:16 `#phone-frame` never clips on mobile browsers.
