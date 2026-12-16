import * as THREE from 'three';
import { SCENES } from './scenes/registry.js';
import { ShortsRecorder } from './recorder.js';

const canvas = document.getElementById('stage-canvas');
const sceneListEl = document.getElementById('scene-list');
const sceneCountEl = document.getElementById('scene-count');
const activeTitleEl = document.getElementById('active-title');
const activeSubtitleEl = document.getElementById('active-subtitle');
const timelineEl = document.getElementById('timeline');
const timecodeEl = document.getElementById('timecode');
const fpsMeterEl = document.getElementById('fps-meter');
const btnPlay = document.getElementById('btn-play');
const btnRestart = document.getElementById('btn-restart');
const btnLoop = document.getElementById('btn-loop');
const btnSafezone = document.getElementById('btn-safezone');
const safezoneOverlay = document.getElementById('safezone-overlay');
const btnZen = document.getElementById('btn-zen');
const btnExitZen = document.getElementById('btn-exit-zen');
const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
const sidebarEl = document.getElementById('sidebar');
const appEl = document.getElementById('app');
const resSelect = document.getElementById('resolution-select');
const fpsSelect = document.getElementById('fps-select');
const btnRecordLoop = document.getElementById('btn-record-loop');
const recordLabel = document.getElementById('record-label');
const recordStatus = document.getElementById('record-status');
const recIndicator = document.getElementById('rec-indicator');
const recTimer = document.getElementById('rec-timer');
const vrmPanel = document.getElementById('vrm-panel');
const vrmFileInput = document.getElementById('vrm-file-input');
const vrmStatus = document.getElementById('vrm-status');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const recorder = new ShortsRecorder(canvas);

const state = {
  activeSpec: null,
  activeInstance: null,
  isPlaying: true,
  isLooping: true,
  isScrubbing: false,
  isRecordingLoop: false,
  elapsed: 0,
  width: 720,
  height: 1280,
};

function formatTime(sec) {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

function applyResolution(value) {
  const [w, h] = value.split('x').map(Number);
  state.width = w;
  state.height = h;
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  if (state.activeInstance?.resize) {
    state.activeInstance.resize(w, h);
  }
}

function buildSceneList() {
  sceneCountEl.textContent = String(SCENES.length);
  sceneListEl.innerHTML = '';

  for (const spec of SCENES) {
    const card = document.createElement('button');
    card.className = 'scene-card';
    card.dataset.id = spec.id;
    card.style.setProperty('--card-accent', spec.accent || '#6ee7ff');

    const tagsHtml = (spec.tags || [])
      .map((tag) => `<span class="scene-tag">#${tag}</span>`)
      .join('');

    card.innerHTML = `
      <div class="scene-card-top">
        <span class="scene-card-title">${spec.title}</span>
        <span class="scene-card-dur">${spec.duration}s</span>
      </div>
      <div class="scene-card-sub">${spec.subtitle}</div>
      <div class="scene-tags">${tagsHtml}</div>
    `;

    card.addEventListener('click', () => {
      loadScene(spec.id);
      sidebarEl.classList.remove('open');
    });

    sceneListEl.appendChild(card);
  }
}

function disposeActiveScene() {
  if (!state.activeInstance) return;
  try {
    state.activeInstance.dispose?.();
    state.activeInstance.scene?.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose?.());
      }
    });
  } catch (err) {
    console.warn('Dispose warning:', err);
  }
  state.activeInstance = null;
}

function loadScene(id) {
  if (state.isRecordingLoop) {
    stopRecording();
  }

  const spec = SCENES.find((s) => s.id === id) || SCENES[0];
  disposeActiveScene();

  state.activeSpec = spec;
  state.elapsed = 0;
  state.isPlaying = true;
  btnPlay.textContent = '⏸';

  state.activeInstance = spec.create({
    THREE,
    renderer,
    width: state.width,
    height: state.height,
    onStatus: (msg) => {
      if (vrmStatus && msg) vrmStatus.textContent = msg;
    },
  });

  if (vrmPanel) {
    vrmPanel.hidden = typeof state.activeInstance?.loadCustomVrm !== 'function';
  }

  activeTitleEl.textContent = spec.title;
  activeSubtitleEl.textContent = spec.subtitle;

  document.querySelectorAll('.scene-card').forEach((el) => {
    el.classList.toggle('active', el.dataset.id === spec.id);
  });

  if (window.location.hash !== `#${spec.id}`) {
    history.replaceState(null, '', `#${spec.id}`);
  }

  updateTransportUI();
}

if (vrmFileInput) {
  vrmFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file || !state.activeInstance?.loadCustomVrm) return;
    const blobUrl = URL.createObjectURL(file);
    vrmStatus.textContent = `로딩 중: ${file.name}...`;
    state.activeInstance.loadCustomVrm(blobUrl, file.name);
  });
}

function updateTransportUI() {
  if (!state.activeSpec) return;
  const dur = state.activeSpec.duration;
  const progress = Math.min(1, Math.max(0, state.elapsed / dur));
  if (!state.isScrubbing) {
    timelineEl.value = String(Math.round(progress * 1000));
  }
  timecodeEl.textContent = `${formatTime(state.elapsed)} / ${formatTime(dur)}`;
}

function startLoopRecording() {
  if (!state.activeSpec) return;
  const fps = Number(fpsSelect.value) || 60;
  const filename = `${state.activeSpec.id}-${state.width}x${state.height}.webm`;

  try {
    state.elapsed = 0;
    state.isPlaying = true;
    btnPlay.textContent = '⏸';

    recorder.start({
      fps,
      filename,
      onFinish: ({ size, filename: savedName }) => {
        const mb = (size / (1024 * 1024)).toFixed(2);
        recordStatus.textContent = `저장 완료: ${savedName} (${mb} MB)`;
        resetRecordUI();
      },
    });

    state.isRecordingLoop = true;
    btnRecordLoop.classList.add('recording');
    recordLabel.textContent = '녹화 중지';
    recordStatus.textContent = `0초부터 ${state.activeSpec.duration}초까지 자동 녹화 중...`;
    recIndicator.hidden = false;
  } catch (err) {
    recordStatus.textContent = err.message;
  }
}

function stopRecording() {
  state.isRecordingLoop = false;
  recorder.stop();
  resetRecordUI();
}

function resetRecordUI() {
  state.isRecordingLoop = false;
  btnRecordLoop.classList.remove('recording');
  recordLabel.textContent = '1루프 WebM 녹화';
  recIndicator.hidden = true;
}

// Controls wiring
btnPlay.addEventListener('click', () => {
  state.isPlaying = !state.isPlaying;
  btnPlay.textContent = state.isPlaying ? '⏸' : '▶';
});

btnRestart.addEventListener('click', () => {
  state.elapsed = 0;
  updateTransportUI();
});

btnLoop.addEventListener('click', () => {
  state.isLooping = !state.isLooping;
  btnLoop.classList.toggle('active', state.isLooping);
});

btnSafezone.addEventListener('click', () => {
  const active = btnSafezone.classList.toggle('active');
  safezoneOverlay.classList.toggle('visible', active);
});

function toggleZen(force) {
  const isZen = typeof force === 'boolean' ? force : !appEl.classList.contains('zen');
  appEl.classList.toggle('zen', isZen);
  btnExitZen.hidden = !isZen;
}

btnZen.addEventListener('click', () => toggleZen(true));
btnExitZen.addEventListener('click', () => toggleZen(false));
btnToggleSidebar.addEventListener('click', () => sidebarEl.classList.toggle('open'));

timelineEl.addEventListener('pointerdown', () => {
  state.isScrubbing = true;
});

timelineEl.addEventListener('input', () => {
  if (!state.activeSpec) return;
  state.elapsed = (Number(timelineEl.value) / 1000) * state.activeSpec.duration;
  updateTransportUI();
});

window.addEventListener('pointerup', () => {
  state.isScrubbing = false;
});

resSelect.addEventListener('change', (e) => applyResolution(e.target.value));

btnRecordLoop.addEventListener('click', () => {
  if (state.isRecordingLoop) {
    stopRecording();
  } else {
    startLoopRecording();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') {
    e.preventDefault();
    btnPlay.click();
  } else if (e.key === 'r' || e.key === 'R') {
    btnRestart.click();
  } else if (e.key === 'h' || e.key === 'H') {
    toggleZen();
  }
});

window.addEventListener('hashchange', () => {
  const targetId = window.location.hash.replace('#', '');
  if (targetId && state.activeSpec?.id !== targetId) {
    loadScene(targetId);
  }
});

// Animation Loop
let lastTime = performance.now();
let fpsFrames = 0;
let fpsAcc = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  fpsFrames += 1;
  fpsAcc += dt;
  if (fpsAcc >= 0.5) {
    fpsMeterEl.textContent = `${Math.round(fpsFrames / fpsAcc)} FPS`;
    fpsFrames = 0;
    fpsAcc = 0;
  }

  if (!state.activeInstance || !state.activeSpec) return;

  const duration = state.activeSpec.duration;
  if (state.isPlaying && !state.isScrubbing) {
    state.elapsed += dt;

    if (state.isRecordingLoop) {
      recTimer.textContent = `REC ${formatTime(state.elapsed)}`;
      if (state.elapsed >= duration) {
        state.elapsed = duration;
        stopRecording();
      }
    } else if (state.elapsed >= duration) {
      if (state.isLooping) {
        state.elapsed %= duration;
      } else {
        state.elapsed = duration;
        state.isPlaying = false;
        btnPlay.textContent = '▶';
      }
    }
  }

  const progress = Math.min(1, state.elapsed / duration);
  state.activeInstance.update(state.elapsed, dt, progress);

  if (state.activeInstance.render) {
    state.activeInstance.render(renderer);
  } else {
    renderer.render(state.activeInstance.scene, state.activeInstance.camera);
  }

  updateTransportUI();
}

// Init
buildSceneList();
applyResolution(resSelect.value);
const initialId = window.location.hash.replace('#', '') || SCENES[0].id;
loadScene(initialId);
requestAnimationFrame(animate);
