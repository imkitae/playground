# Three.js Shorts Studio Idioms

## Adding a New Scene
1. Create `src/scenes/<NN>-<slug>.js` exporting a default object with `create({ THREE, renderer, width, height, ... })` returning `{ scene, camera, update(t, dt, progress), resize(w, h), dispose() }`.
2. Register metadata and a dynamic `loader: () => import('./<NN>-<slug>.js?v=...')` entry in `src/scenes/catalog.js`.
3. Bump the shared `?v=...` query string in `index.html`, `src/main.js`, and `src/scenes/catalog.js`.

## Optional Scene Capabilities
- **Custom VRM Swap**: Expose `loadCustomVrm(url, filename)` on the scene instance so `src/main.js` automatically shows `#vrm-panel`.
- **Video/Webcam MoCap**: Set `supportsMocap: true` and expose `loadCustomVideo`, `resetSampleVideo`, `toggleWebcam` so `#mocap-panel` and `#pip-box` activate.
- **Audio Lip-Sync**: Set `supportsAudioLipsync: true` and expose `toggleAudioPlay`, `loadCustomAudio`, `resetSampleAudio`, `toggleMic`, `syncPlayback` so `#audio-panel` and `#btn-audio-cta` activate.

## Publishing to GitHub Pages
- Commit on `main`, fast-forward merge into `gh-pages`, and push both `main` and `gh-pages` to `origin`.
