import { SCENE_CATALOG } from './scenes/catalog.js?v=20261217-19';
import { ShortsRecorder } from './recorder.js?v=20261217-19';

// Views
const portalView = document.getElementById('portal-view');
const portalGrid = document.getElementById('portal-grid');
const playerView = document.getElementById('player-view');

// Player DOM
const canvas = document.getElementById('stage-canvas');
const stageWrap = document.getElementById('stage-wrap');
const phoneFrame = document.getElementById('phone-frame');
const stageLoader = document.getElementById('stage-loader');
const stageLoaderText = document.getElementById('stage-loader-text');
const sceneListEl = document.getElementById('scene-list');
const sceneCountEl = document.getElementById('scene-count');
const activeTitleEl = document.getElementById('active-title');
const activeSubtitleEl = document.getElementById('active-subtitle');
const timelineEl = document.getElementById('timeline');
const timecodeEl = document.getElementById('timecode');
const fpsMeterEl = document.getElementById('fps-meter');
const btnHome = document.getElementById('btn-home');
const btnPlay = document.getElementById('btn-play');
const btnRestart = document.getElementById('btn-restart');
const btnLoop = document.getElementById('btn-loop');
const btnSafezone = document.getElementById('btn-safezone');
const safezoneOverlay = document.getElementById('safezone-overlay');
const btnZen = document.getElementById('btn-zen');
const btnExitZen = document.getElementById('btn-exit-zen');
const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
const btnCloseSidebar = document.getElementById('btn-close-sidebar');
const sidebarEl = document.getElementById('sidebar');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const resSelect = document.getElementById('resolution-select');
const fpsSelect = document.getElementById('fps-select');
const btnRecordLoop = document.getElementById('btn-record-loop');
const recordLabel = document.getElementById('record-label');
const recordStatus = document.getElementById('record-status');
const recIndicator = document.getElementById('rec-indicator');
const recTimer = document.getElementById('rec-timer');

// VRM, MoCap & Audio Lip-Sync controls
const vrmPanel = document.getElementById('vrm-panel');
const vrmFileInput = document.getElementById('vrm-file-input');
const vrmStatus = document.getElementById('vrm-status');
const mocapPanel = document.getElementById('mocap-panel');
const mocapVideoInput = document.getElementById('mocap-video-input');
const btnMocapSample = document.getElementById('btn-mocap-sample');
const btnMocapWebcam = document.getElementById('btn-mocap-webcam');
const btnTogglePip = document.getElementById('btn-toggle-pip');
const mocapStatus = document.getElementById('mocap-status');
const pipBox = document.getElementById('pip-box');
const pipVideoEl = document.getElementById('pip-video');
const pipCanvasEl = document.getElementById('pip-canvas');
const audioPanel = document.getElementById('audio-panel');
const audioFileInput = document.getElementById('audio-file-input');
const btnAudioSample = document.getElementById('btn-audio-sample');
const btnAudioMic = document.getElementById('btn-audio-mic');
const audioStatus = document.getElementById('audio-status');
const btnAudioCta = document.getElementById('btn-audio-cta');

// Lazy-initialized Three.js runtime (NOT loaded while on Portal home!)
let THREE = null;
let renderer = null;
let recorder = null;
let rafId = null;

const state = {
  mode: 'portal', // 'portal' | 'player'
  activeSpec: null,
  activeInstance: null,
  loadToken: 0,
  isPlaying: true,
  isLooping: true,
  isScrubbing: false,
  isRecordingLoop: false,
  recFrames: 0,
  recStartMs: 0,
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

// ------------------------------------------------------------------
// Exact 9:16 Stage Sizing (Zero Clipping on Mobile Portrait & Desktop)
// ------------------------------------------------------------------
function fitPhoneFrame() {
  if (!stageWrap || !phoneFrame || playerView.hidden) return;
  const style = getComputedStyle(stageWrap);
  const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  const availW = Math.max(100, stageWrap.clientWidth - padX);
  const availH = Math.max(100, stageWrap.clientHeight - padY);

  const aspect = 9 / 16;
  let targetW = availW;
  let targetH = targetW / aspect;
  if (targetH > availH) {
    targetH = availH;
    targetW = targetH * aspect;
  }

  phoneFrame.style.width = `${Math.floor(targetW)}px`;
  phoneFrame.style.height = `${Math.floor(targetH)}px`;
}

const stageResizeObserver = new ResizeObserver(() => fitPhoneFrame());
stageResizeObserver.observe(stageWrap);
window.addEventListener('resize', fitPhoneFrame);
window.addEventListener('orientationchange', () => setTimeout(fitPhoneFrame, 120));

// ------------------------------------------------------------------
// Portal Home Rendering (Zero WebGL, Ultra-Fast First Paint)
// ------------------------------------------------------------------
function buildPortal() {
  portalGrid.innerHTML = '';
  for (const spec of SCENE_CATALOG) {
    const card = document.createElement('button');
    card.className = 'portal-card';
    card.style.setProperty('--card-accent', spec.accent || '#6ee7ff');

    const tagsHtml = (spec.tags || [])
      .map((t) => `<span class="scene-tag">#${t}</span>`)
      .join('');

    card.innerHTML = `
      <div class="portal-card-head">
        <span class="portal-card-title">${spec.title}</span>
        <div class="portal-badges">
          ${spec.badge ? `<span class="new-pill">${spec.badge}</span>` : ''}
          <span class="weight-pill">${spec.weight || '경량'}</span>
        </div>
      </div>
      <p class="portal-card-desc">${spec.subtitle}</p>
      <div class="scene-tags">${tagsHtml}</div>
      <div class="portal-card-foot">
        <span>${spec.duration}초 루프</span>
        <span>실행하기 →</span>
      </div>
    `;

    card.addEventListener('click', () => openScene(spec.id));
    portalGrid.appendChild(card);
  }
}

function buildSidebarList() {
  sceneCountEl.textContent = String(SCENE_CATALOG.length);
  sceneListEl.innerHTML = '';

  for (const spec of SCENE_CATALOG) {
    const card = document.createElement('button');
    card.className = 'scene-card';
    card.dataset.id = spec.id;
    card.style.setProperty('--card-accent', spec.accent || '#6ee7ff');

    card.innerHTML = `
      <div class="scene-card-top">
        <span class="scene-card-title">${spec.title}</span>
        <span class="scene-card-dur">${spec.duration}s</span>
      </div>
      <div class="scene-card-sub">${spec.subtitle}</div>
    `;

    card.addEventListener('click', () => {
      openScene(spec.id);
      setSidebarOpen(false);
    });
    sceneListEl.appendChild(card);
  }
}

// ------------------------------------------------------------------
// Lazy Three.js Bootstrap & Scene Lifecycle
// ------------------------------------------------------------------
async function ensureThreeRuntime() {
  if (THREE && renderer) return;
  THREE = await import('three');
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  recorder = new ShortsRecorder(canvas);
  applyResolution(resSelect.value);
}

function applyResolution(value) {
  const [w, h] = value.split('x').map(Number);
  state.width = w;
  state.height = h;
  if (renderer) {
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
  }
  if (state.activeInstance?.resize) {
    state.activeInstance.resize(w, h);
  }
}

function disposeActiveScene() {
  if (state.isRecordingLoop) stopRecording();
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

function showPortal(updateHash = true) {
  state.loadToken += 1;
  state.mode = 'portal';
  disposeActiveScene();
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  pipBox.hidden = true;
  if (audioPanel) audioPanel.hidden = true;
  if (btnAudioCta) btnAudioCta.hidden = true;
  playerView.hidden = true;
  portalView.hidden = false;
  setSidebarOpen(false);
  if (updateHash && window.location.hash) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

async function openScene(id, updateHash = true) {
  const spec = SCENE_CATALOG.find((s) => s.id === id);
  if (!spec) {
    showPortal(true);
    return;
  }

  const myToken = ++state.loadToken;
  state.mode = 'player';
  portalView.hidden = true;
  playerView.hidden = false;
  requestAnimationFrame(fitPhoneFrame);

  disposeActiveScene();
  state.activeSpec = spec;
  state.elapsed = 0;
  state.isPlaying = true;
  btnPlay.textContent = '⏸';

  activeTitleEl.textContent = spec.title;
  activeSubtitleEl.textContent = spec.subtitle;
  document.querySelectorAll('.scene-card').forEach((el) => {
    el.classList.toggle('active', el.dataset.id === spec.id);
  });

  if (updateHash && window.location.hash !== `#${spec.id}`) {
    history.replaceState(null, '', `#${spec.id}`);
  }

  stageLoader.hidden = false;
  stageLoaderText.textContent = `${spec.title} 불러오는 중...`;

  try {
    await ensureThreeRuntime();
    const mod = await spec.loader();
    if (myToken !== state.loadToken) return;

    const sceneModule = mod.default;
    const instance = sceneModule.create({
      THREE,
      renderer,
      width: state.width,
      height: state.height,
      pipVideoEl,
      pipCanvasEl,
      onStatus: (msg) => {
        if (vrmStatus && msg) vrmStatus.textContent = msg;
      },
      onMocapStatus: (msg) => {
        if (mocapStatus && msg) mocapStatus.textContent = msg;
      },
      onAudioStatus: (msg) => {
        if (audioStatus && msg) audioStatus.textContent = msg;
      },
      onAudioPlayState: (playing) => {
        if (!btnAudioCta) return;
        btnAudioCta.textContent = playing ? '⏸ 음성 일시정지' : '🔊 소리 켜고 립싱크 시작';
        btnAudioCta.classList.toggle('playing', Boolean(playing));
      },
    });

    state.activeInstance = instance;

    // Toggle contextual panels
    vrmPanel.hidden = typeof instance?.loadCustomVrm !== 'function';
    const isMocap = Boolean(instance?.supportsMocap);
    mocapPanel.hidden = !isMocap;
    pipBox.hidden = !isMocap;
    if (btnTogglePip) btnTogglePip.textContent = '참고 영상(PiP) 숨기기';
    if (btnMocapWebcam) btnMocapWebcam.classList.remove('active');

    const isAudio = Boolean(instance?.supportsAudioLipsync);
    if (audioPanel) audioPanel.hidden = !isAudio;
    if (btnAudioCta) {
      btnAudioCta.hidden = !isAudio;
      btnAudioCta.textContent = '🔊 소리 켜고 립싱크 시작';
      btnAudioCta.classList.remove('playing');
    }
    if (btnAudioMic) btnAudioMic.classList.remove('active');

    stageLoader.hidden = true;
    fitPhoneFrame();
    updateTransportUI();

    if (!rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(animate);
    }
  } catch (err) {
    console.error('Scene load error:', err);
    stageLoaderText.textContent = `로드 오류: ${err.message}`;
  }
}

// ------------------------------------------------------------------
// Controls & Event Wiring
// ------------------------------------------------------------------
function setSidebarOpen(open) {
  sidebarEl.classList.toggle('open', open);
  sidebarBackdrop.classList.toggle('open', open);
}

btnHome.addEventListener('click', () => showPortal(true));
btnToggleSidebar.addEventListener('click', () => setSidebarOpen(!sidebarEl.classList.contains('open')));
btnCloseSidebar.addEventListener('click', () => setSidebarOpen(false));
sidebarBackdrop.addEventListener('click', () => setSidebarOpen(false));

vrmFileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file || !state.activeInstance?.loadCustomVrm) return;
  const blobUrl = URL.createObjectURL(file);
  vrmStatus.textContent = `로딩 중: ${file.name}...`;
  state.activeInstance.loadCustomVrm(blobUrl, file.name);
});

mocapVideoInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file || !state.activeInstance?.loadCustomVideo) return;
  const blobUrl = URL.createObjectURL(file);
  state.activeInstance.loadCustomVideo(blobUrl, file.name);
  btnMocapWebcam.classList.remove('active');
  setSidebarOpen(false);
});

btnMocapSample.addEventListener('click', () => {
  state.activeInstance?.resetSampleVideo?.();
  btnMocapWebcam.classList.remove('active');
});

btnMocapWebcam.addEventListener('click', () => {
  const enabled = state.activeInstance?.toggleWebcam?.();
  btnMocapWebcam.classList.toggle('active', Boolean(enabled));
});

btnTogglePip.addEventListener('click', () => {
  pipBox.hidden = !pipBox.hidden;
  btnTogglePip.textContent = pipBox.hidden ? '참고 영상(PiP) 보이기' : '참고 영상(PiP) 숨기기';
});

if (btnAudioCta) {
  btnAudioCta.addEventListener('click', () => {
    state.activeInstance?.toggleAudioPlay?.();
  });
}

if (audioFileInput) {
  audioFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file || !state.activeInstance?.loadCustomAudio) return;
    const blobUrl = URL.createObjectURL(file);
    state.activeInstance.loadCustomAudio(blobUrl, file.name);
    if (btnAudioMic) btnAudioMic.classList.remove('active');
    setSidebarOpen(false);
  });
}

if (btnAudioSample) {
  btnAudioSample.addEventListener('click', () => {
    state.activeInstance?.resetSampleAudio?.();
    if (btnAudioMic) btnAudioMic.classList.remove('active');
  });
}

if (btnAudioMic) {
  btnAudioMic.addEventListener('click', async () => {
    const enabled = await state.activeInstance?.toggleMic?.();
    btnAudioMic.classList.toggle('active', Boolean(enabled));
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

async function startLoopRecording() {
  if (!state.activeSpec || !recorder) return;
  const fps = Number(fpsSelect.value) || 60;
  const filename = `${state.activeSpec.id}-${state.width}x${state.height}.webm`;

  try {
    // Prepare audio-muxed scenes so voice + SFX + timeline start in lockstep at 0.00s
    if (typeof state.activeInstance?.prepareForRecording === 'function') {
      await state.activeInstance.prepareForRecording();
    }
    const audioStream = state.activeInstance?.getAudioStream?.() || null;

    state.elapsed = 0;
    state.isPlaying = true;
    state.recFrames = 0;
    state.recStartMs = performance.now();
    btnPlay.textContent = '⏸';
    setSidebarOpen(false);

    recorder.start({
      fps,
      filename,
      audioStream,
      videoBitsPerSecond: 16_000_000,
      onFinish: ({ size, filename: savedName, mimeType, hasAudio }) => {
        const mb = (size / (1024 * 1024)).toFixed(2);
        const wallSec = Math.max(0.1, (performance.now() - state.recStartMs) / 1000);
        const avgFps = (state.recFrames / wallSec).toFixed(1);
        const codecTag = mimeType.includes('vp9') ? 'VP9' : mimeType.includes('vp8') ? 'VP8' : mimeType.includes('mp4') ? 'MP4' : 'WebM';
        const audioTag = hasAudio ? '오디오+SFX 포함' : '무음';
        recordStatus.textContent = `저장 완료: ${savedName} (${mb} MB · ${codecTag} · ${audioTag} · 실측 ${avgFps} FPS / ${wallSec.toFixed(1)}s)`;
        state.activeInstance?.onRecordingStop?.();
        resetRecordUI();
      },
    });

    state.isRecordingLoop = true;
    btnRecordLoop.classList.add('recording');
    recordLabel.textContent = '녹화 중지';
    recordStatus.textContent = `0초부터 ${state.activeSpec.duration}초까지 ${audioStream ? '오디오+SFX 포함 ' : ''}자동 녹화 중...`;
    recIndicator.hidden = false;
  } catch (err) {
    recordStatus.textContent = err.message;
  }
}

function stopRecording() {
  state.isRecordingLoop = false;
  recorder?.stop();
  state.activeInstance?.onRecordingStop?.();
  resetRecordUI();
}

function resetRecordUI() {
  state.isRecordingLoop = false;
  btnRecordLoop.classList.remove('recording');
  recordLabel.textContent = '1루프 WebM 녹화';
  recIndicator.hidden = true;
}

btnPlay.addEventListener('click', () => {
  state.isPlaying = !state.isPlaying;
  btnPlay.textContent = state.isPlaying ? '⏸' : '▶';
  state.activeInstance?.syncPlayback?.(state.isPlaying);
});

btnRestart.addEventListener('click', () => {
  state.elapsed = 0;
  state.activeInstance?.syncPlayback?.(state.isPlaying, 0);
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
  const isZen = typeof force === 'boolean' ? force : !playerView.classList.contains('zen');
  playerView.classList.toggle('zen', isZen);
  btnExitZen.hidden = !isZen;
  requestAnimationFrame(fitPhoneFrame);
}

btnZen.addEventListener('click', () => toggleZen(true));
btnExitZen.addEventListener('click', () => toggleZen(false));

timelineEl.addEventListener('pointerdown', () => {
  state.isScrubbing = true;
});

timelineEl.addEventListener('input', () => {
  if (!state.activeSpec) return;
  state.elapsed = (Number(timelineEl.value) / 1000) * state.activeSpec.duration;
  state.activeInstance?.syncPlayback?.(state.isPlaying, state.elapsed);
  updateTransportUI();
});

window.addEventListener('pointerup', () => {
  state.isScrubbing = false;
});

resSelect.addEventListener('change', (e) => applyResolution(e.target.value));

btnRecordLoop.addEventListener('click', () => {
  if (state.isRecordingLoop) stopRecording();
  else startLoopRecording();
});

window.addEventListener('keydown', (e) => {
  if (state.mode !== 'player') return;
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
  if (!targetId) {
    showPortal(false);
  } else if (state.activeSpec?.id !== targetId || state.mode !== 'player') {
    openScene(targetId, false);
  }
});

// ------------------------------------------------------------------
// Animation Loop (Runs ONLY in player mode)
// ------------------------------------------------------------------
let lastTime = performance.now();
let fpsFrames = 0;
let fpsAcc = 0;

function animate(now) {
  if (state.mode !== 'player') {
    rafId = null;
    return;
  }
  rafId = requestAnimationFrame(animate);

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
      state.recFrames += 1;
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
  } else if (renderer) {
    renderer.render(state.activeInstance.scene, state.activeInstance.camera);
  }

  updateTransportUI();
}

// ------------------------------------------------------------------
// Init: Portal by default unless a direct #scene-id hash is opened
// ------------------------------------------------------------------
buildPortal();
buildSidebarList();

const initialHash = window.location.hash.replace('#', '');
if (initialHash && SCENE_CATALOG.some((s) => s.id === initialHash)) {
  openScene(initialHash, false);
} else {
  showPortal(false);
}
