/**
 * 10. StoryPlayer — Modular StoryManifest v1 Player (`three@0.186.1`).
 *
 * Clean orchestrator built from scratch following CloudAI-X threejs-skills:
 * - `story-schema.js`    : StoryManifest v1 validator
 * - `shot-compiler.js`   : Deterministic STAGE_SLOTS + SHOT_GRAMMAR camera compiler
 * - `mood-lighting.js`   : 5-mood zero-recompile rooftop lighting stage
 * - `postfx.js`          : MSAA HalfFloatType EffectComposer (Bloom + Vignette + OutputPass)
 * - `actor-director.js`  : Mixamo->VRM retargeted AnimationMixer crossfades + post-mixer overlays
 * - `caption-overlay.js` : Shorts safe-zone 2D caption renderer
 */

import { validateStoryManifest, VALID_MOODS } from '../pipeline/story-schema.js?v=20261218-02';
import { compileStoryTimeline, evaluateCameraAt, STAGE_SLOTS } from '../pipeline/shot-compiler.js?v=20261218-02';
import { createMoodStage, MOOD_PRESETS } from '../pipeline/mood-lighting.js?v=20261218-02';
import { createPostFX } from '../pipeline/postfx.js?v=20261218-02';
import { createActorDirector } from '../pipeline/actor-director.js?v=20261218-02';
import { createCaptionOverlay } from '../pipeline/caption-overlay.js?v=20261218-02';

const EPISODES = [
  { id: 'demo-03', label: 'EP.3 Spine 2.5D (과장 표정·액션)', url: './assets/stories/demo-03/story.json' },
  { id: 'demo-02', label: 'EP.2 3D VRM (Night Neon)', url: './assets/stories/demo-02/story.json' },
  { id: 'demo-01', label: 'EP.1 3D VRM (Golden Hour)', url: './assets/stories/demo-01/story.json' },
];

export const meta = {
  id: 'story-player',
  title: '10. StoryPlayer (story.json 구동 공용 플레이어)',
  subtitle: '모듈형 파이프라인: Mixamo→VRM 리타게팅 크로스페이드 · 무드 조명 5종 · MSAA EffectComposer 블룸/비네트 · 5모음 립싱크',
  duration: 19.63,
};

function createAudioEngine() {
  let ctx = null;
  let masterBus = null;
  let analyser = null;
  let recordDest = null;
  let freqBins = null;

  let voiceEl = null;
  let voiceSource = null;
  let isAudioActive = false;
  let currentVoiceSrc = '';

  function ensureContext() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();
    masterBus = ctx.createGain();
    masterBus.gain.value = 1.0;

    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.55;
    freqBins = new Uint8Array(analyser.frequencyBinCount);

    recordDest = ctx.createMediaStreamDestination();
    masterBus.connect(analyser);
    masterBus.connect(ctx.destination);
    masterBus.connect(recordDest);
  }

  function loadVoice(src) {
    if (currentVoiceSrc === src && voiceEl) return;
    currentVoiceSrc = src;

    if (voiceEl) {
      try {
        voiceEl.pause();
        voiceEl.src = '';
      } catch {}
    }
    if (voiceSource) {
      try { voiceSource.disconnect(); } catch {}
      voiceSource = null;
    }

    voiceEl = new Audio();
    voiceEl.crossOrigin = 'anonymous';
    voiceEl.preload = 'auto';
    voiceEl.src = src;

    if (ctx && masterBus) {
      voiceSource = ctx.createMediaElementSource(voiceEl);
      voiceSource.connect(masterBus);
    }
  }

  async function enableAndPlay(atTime = 0) {
    ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (voiceEl && !voiceSource) {
      voiceSource = ctx.createMediaElementSource(voiceEl);
      voiceSource.connect(masterBus);
    }
    isAudioActive = true;
    if (voiceEl) {
      try {
        voiceEl.currentTime = Math.max(0, atTime);
        await voiceEl.play();
      } catch {}
    }
    return isAudioActive;
  }

  function pause() {
    isAudioActive = false;
    if (voiceEl) {
      try { voiceEl.pause(); } catch {}
    }
  }

  function syncTime(isPlaying, elapsed) {
    if (!voiceEl || !isAudioActive) return;
    if (!isPlaying) {
      if (!voiceEl.paused) voiceEl.pause();
      return;
    }
    if (voiceEl.paused && elapsed < (voiceEl.duration || 999) - 0.05) {
      voiceEl.play().catch(() => {});
    }
    if (Math.abs((voiceEl.currentTime || 0) - elapsed) > 0.25) {
      try {
        voiceEl.currentTime = Math.max(0, Math.min(elapsed, (voiceEl.duration || elapsed) - 0.02));
      } catch {}
    }
  }

  function playProceduralSfx(kind, volume = 0.8) {
    if (!isAudioActive || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const g = ctx.createGain();
    g.connect(masterBus);

    const osc = ctx.createOscillator();
    osc.connect(g);

    if (kind === 'pop') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);
      g.gain.setValueAtTime(0.28 * volume, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (kind === 'shock') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.32);
      g.gain.setValueAtTime(0.22 * volume, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (kind === 'bloop') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.16);
      g.gain.setValueAtTime(0.24 * volume, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      // chime
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(1174.66, now + 0.09);
      g.gain.setValueAtTime(0.22 * volume, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.start(now);
      osc.stop(now + 0.44);
    }
  }

  function sampleVowels(elapsed, isPlaying) {
    if (isAudioActive && analyser && freqBins && voiceEl && !voiceEl.paused) {
      analyser.getByteFrequencyData(freqBins);
      const bandAvg = (lo, hi) => {
        let sum = 0;
        const a = Math.max(0, lo);
        const b = Math.min(freqBins.length - 1, hi);
        for (let i = a; i <= b; i++) sum += freqBins[i];
        return sum / Math.max(1, b - a + 1) / 255;
      };
      const low = bandAvg(2, 8);
      const midLow = bandAvg(9, 18);
      const mid = bandAvg(19, 36);
      const high = bandAvg(37, 68);
      const energy = low * 0.35 + midLow * 0.35 + mid * 0.2 + high * 0.1;
      if (energy < 0.055) {
        return { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
      }
      return {
        aa: Math.min(0.68, midLow * 1.15),
        ih: Math.min(0.55, high * 1.05),
        ou: Math.min(0.55, low * 0.95),
        ee: Math.min(0.50, mid * 0.92),
        oh: Math.min(0.55, (low + midLow) * 0.55),
      };
    }

    // Gentle muted preview mouth rhythm when audio is muted so user still sees lip movement
    if (!isPlaying) return { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
    const syll = Math.max(0, Math.sin(elapsed * 11.5) * Math.sin(elapsed * 3.7));
    if (syll < 0.15) return { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
    return {
      aa: syll * 0.45,
      ih: Math.max(0, Math.sin(elapsed * 7.3)) * syll * 0.22,
      ou: Math.max(0, Math.cos(elapsed * 5.1)) * syll * 0.2,
      ee: 0.08 * syll,
      oh: 0.14 * syll,
    };
  }

  function getAudioStream() {
    ensureContext();
    return recordDest?.stream || null;
  }

  function dispose() {
    pause();
    if (voiceSource) {
      try { voiceSource.disconnect(); } catch {}
    }
    if (ctx) {
      try { ctx.close(); } catch {}
    }
    voiceEl = null;
    ctx = null;
  }

  return {
    loadVoice,
    enableAndPlay,
    pause,
    syncTime,
    playProceduralSfx,
    sampleVowels,
    getAudioStream,
    isActive: () => isAudioActive,
    dispose,
  };
}

export function create({ THREE, renderer, width, height, onStatus, onAudioStatus, onAudioPlayState }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
  camera.position.set(0, 1.24, 4.35);

  const stage = createMoodStage({ THREE, scene, renderer });
  const postfx = createPostFX({ THREE, renderer, scene, camera, width, height });
  const director = createActorDirector({ THREE, scene });
  const audio = createAudioEngine();

  const texLoader = new THREE.TextureLoader();
  const propGroup = new THREE.Group();
  propGroup.name = 'ManifestProps';
  scene.add(propGroup);
  const propMeshes = new Map();
  const loadedTextures = [];

  // Attach caption canvas & HUD inside phone-frame
  const phoneFrame = document.getElementById('phone-frame') || renderer.domElement.parentElement;
  const captions = createCaptionOverlay(phoneFrame);
  captions.resize(width, height);

  // Ghost Overlay image element (hidden by default; opacity controlled by slider)
  const ghostImg = document.createElement('img');
  ghostImg.alt = 'Storyboard Ghost Overlay';
  ghostImg.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;z-index:6;opacity:0;transition:opacity 0.15s ease;';
  phoneFrame.appendChild(ghostImg);

  // State
  let activeEpisodeIdx = 0;
  let activeManifest = null;
  let timeline = null;
  let activeShotIndex = -1;
  let firedSfxKeys = new Set();
  let lastTime = 0;
  let isHostPlaying = true;
  let ghostOpacity = 0;
  let storyboardUrls = new Map();
  let audioAssets = new Map();
  let isDisposed = false;

  // Compact top-right collapsible control pill (clean 9:16 screen by default)
  const hudWrap = document.createElement('div');
  hudWrap.style.cssText =
    'position:absolute;top:12px;right:12px;z-index:20;display:flex;flex-direction:column;align-items:flex-end;gap:8px;font-family:system-ui,-apple-system,sans-serif;';

  const pillBtn = document.createElement('button');
  pillBtn.textContent = '🎛 조작';
  pillBtn.style.cssText =
    'background:rgba(15,23,42,0.78);color:#f8fafc;border:1px solid rgba(148,163,184,0.35);border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;backdrop-filter:blur(8px);';
  hudWrap.appendChild(pillBtn);

  const drawer = document.createElement('div');
  drawer.hidden = true;
  drawer.style.cssText =
    'width:236px;background:rgba(15,23,42,0.92);color:#e2e8f0;border:1px solid rgba(148,163,184,0.28);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;backdrop-filter:blur(12px);font-size:11px;box-shadow:0 12px 28px rgba(0,0,0,0.45);';
  hudWrap.appendChild(drawer);

  const statusLine = document.createElement('div');
  statusLine.style.cssText = 'font-size:11px;color:#94a3b8;line-height:1.35;';
  drawer.appendChild(statusLine);

  // Episode switcher
  const epRow = document.createElement('div');
  epRow.style.cssText = 'display:flex;flex-direction:column;gap:4px;';
  const epButtons = EPISODES.map((ep, idx) => {
    const b = document.createElement('button');
    b.textContent = ep.label;
    b.style.cssText =
      'text-align:left;padding:6px 8px;border-radius:8px;border:1px solid rgba(148,163,184,0.25);background:rgba(30,41,59,0.8);color:#e2e8f0;font-size:11px;font-weight:600;cursor:pointer;';
    b.addEventListener('click', () => loadEpisode(idx));
    epRow.appendChild(b);
    return b;
  });
  drawer.appendChild(epRow);

  // Dip-to-black transition overlay (driven by evaluateCameraAt.fadeAlpha)
  const fadeOverlay = document.createElement('div');
  fadeOverlay.style.cssText =
    'position:absolute;inset:0;background:#020617;pointer-events:none;z-index:7;opacity:0;';
  phoneFrame.appendChild(fadeOverlay);

  // Cut jump row (3 cols -> fits 6 cuts cleanly in 2 rows)
  const cutRow = document.createElement('div');
  cutRow.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:4px;';
  drawer.appendChild(cutRow);

  // Mood selector row
  const moodLabel = document.createElement('div');
  moodLabel.textContent = '조명 무드 (실시간 전환 · 셰이더 재컴파일 0)';
  moodLabel.style.cssText = 'font-size:10px;color:#94a3b8;margin-top:2px;';
  drawer.appendChild(moodLabel);

  const moodRow = document.createElement('div');
  moodRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';
  const moodButtons = new Map();
  for (const m of VALID_MOODS) {
    const b = document.createElement('button');
    b.textContent = MOOD_PRESETS[m].label;
    b.style.cssText =
      'padding:4px 7px;border-radius:6px;border:1px solid rgba(148,163,184,0.25);background:rgba(30,41,59,0.75);color:#cbd5e1;font-size:10px;cursor:pointer;';
    b.addEventListener('click', () => applyMoodEverywhere(m));
    moodRow.appendChild(b);
    moodButtons.set(m, b);
  }
  drawer.appendChild(moodRow);

  // PostFX toggle
  const fxBtn = document.createElement('button');
  fxBtn.textContent = '✨ PostFX (MSAA + Bloom + Vignette): ON';
  fxBtn.style.cssText =
    'padding:6px 8px;border-radius:8px;border:1px solid rgba(56,189,248,0.45);background:rgba(14,116,144,0.35);color:#e0f2fe;font-size:11px;font-weight:600;cursor:pointer;';
  fxBtn.addEventListener('click', () => {
    const next = !postfx.isEnabled();
    postfx.setEnabled(next);
    fxBtn.textContent = `✨ PostFX (MSAA + Bloom + Vignette): ${next ? 'ON' : 'OFF'}`;
    fxBtn.style.opacity = next ? '1' : '0.6';
  });
  drawer.appendChild(fxBtn);

  // Ghost Overlay slider
  const ghostWrap = document.createElement('label');
  ghostWrap.style.cssText = 'display:flex;flex-direction:column;gap:3px;font-size:10px;color:#cbd5e1;';
  const ghostText = document.createElement('span');
  ghostText.textContent = 'Ghost Overlay 투명도: 0%';
  const ghostSlider = document.createElement('input');
  ghostSlider.type = 'range';
  ghostSlider.min = '0';
  ghostSlider.max = '100';
  ghostSlider.value = '0';
  ghostSlider.addEventListener('input', () => {
    ghostOpacity = Number(ghostSlider.value) / 100;
    ghostText.textContent = `Ghost Overlay 투명도: ${ghostSlider.value}%`;
    ghostImg.style.opacity = String(ghostOpacity);
  });
  ghostWrap.append(ghostText, ghostSlider);
  drawer.appendChild(ghostWrap);

  // story.json viewer button
  const jsonBtn = document.createElement('button');
  jsonBtn.textContent = '📄 story.json 보기';
  jsonBtn.style.cssText =
    'padding:6px 8px;border-radius:8px;border:1px solid rgba(148,163,184,0.28);background:rgba(30,41,59,0.85);color:#e2e8f0;font-size:11px;cursor:pointer;';
  drawer.appendChild(jsonBtn);

  // Modal for story.json inspection
  const modal = document.createElement('div');
  modal.hidden = true;
  modal.style.cssText =
    'position:absolute;inset:12px;z-index:30;background:rgba(2,6,23,0.95);border:1px solid rgba(148,163,184,0.3);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;color:#e2e8f0;';
  const modalHead = document.createElement('div');
  modalHead.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;';
  const modalTitle = document.createElement('span');
  modalTitle.textContent = 'story.json';
  const modalClose = document.createElement('button');
  modalClose.textContent = '✕';
  modalClose.style.cssText = 'background:transparent;border:none;color:#f8fafc;font-size:14px;cursor:pointer;';
  modalClose.addEventListener('click', () => { modal.hidden = true; });
  modalHead.append(modalTitle, modalClose);
  const modalPre = document.createElement('pre');
  modalPre.style.cssText =
    'margin:0;flex:1;overflow:auto;font-size:10px;line-height:1.45;color:#a7f3d0;background:rgba(15,23,42,0.8);padding:8px;border-radius:8px;';
  modal.append(modalHead, modalPre);
  phoneFrame.appendChild(modal);

  jsonBtn.addEventListener('click', () => {
    if (!activeManifest) return;
    modalTitle.textContent = `${activeManifest.meta.id}/story.json`;
    modalPre.textContent = JSON.stringify(activeManifest, null, 2);
    modal.hidden = false;
  });

  pillBtn.addEventListener('click', () => {
    drawer.hidden = !drawer.hidden;
    pillBtn.textContent = drawer.hidden ? '🎛 조작' : '✕ 닫기';
  });

  phoneFrame.appendChild(hudWrap);

  function applyMoodEverywhere(moodName) {
    stage.applyMood(moodName);
    postfx.applyMood(moodName);
    for (const [key, btn] of moodButtons.entries()) {
      const active = key === moodName;
      btn.style.borderColor = active ? '#38bdf8' : 'rgba(148,163,184,0.25)';
      btn.style.background = active ? 'rgba(14,116,144,0.55)' : 'rgba(30,41,59,0.75)';
      btn.style.color = active ? '#ffffff' : '#cbd5e1';
    }
  }

  function clearProps() {
    for (const mesh of propMeshes.values()) {
      propGroup.remove(mesh);
      mesh.geometry?.dispose?.();
      mesh.material?.map?.dispose?.();
      mesh.material?.dispose?.();
    }
    propMeshes.clear();
  }

  async function syncLayersAndProps(manifest) {
    // Sky cylinder layer
    const skyLayer = (manifest.assets?.layers || []).find((l) => l.kind === 'sky_cylinder');
    if (skyLayer?.src) {
      try {
        const tex = await texLoader.loadAsync(skyLayer.src);
        loadedTextures.push(tex);
        stage.setSkyTexture(tex);
      } catch {}
    }

    // Billboard props
    clearProps();
    for (const prop of manifest.assets?.props || []) {
      if (prop.kind !== 'billboard') continue;
      try {
        const tex = await texLoader.loadAsync(prop.src);
        tex.colorSpace = THREE.SRGBColorSpace;
        const aspect = (tex.image?.width || 1) / Math.max(1, tex.image?.height || 1);
        const h = 1.72 * (prop.scale ?? 1.0);
        const w = h * aspect;
        const geo = new THREE.PlaneGeometry(w, h);
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.35,
          roughness: 0.75,
          metalness: 0.08,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(STAGE_SLOTS.bg_center.x + 0.85, h * 0.5, STAGE_SLOTS.bg_center.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        propGroup.add(mesh);
        propMeshes.set(prop.id, mesh);
      } catch {}
    }
  }

  function rebuildCutButtons() {
    cutRow.innerHTML = '';
    if (!timeline) return;
    timeline.compiledShots.forEach((shot, idx) => {
      const b = document.createElement('button');
      b.textContent = `C${idx + 1} ${shot.shotType}`;
      b.style.cssText =
        'padding:5px 2px;border-radius:6px;border:1px solid rgba(148,163,184,0.25);background:rgba(30,41,59,0.8);color:#e2e8f0;font-size:10px;font-weight:700;cursor:pointer;';
      b.addEventListener('click', () => {
        const timelineInput = document.getElementById('timeline');
        if (timelineInput && timeline.totalDuration > 0) {
          const frac = Math.min(0.999, (shot.start + 0.02) / timeline.totalDuration);
          timelineInput.value = String(Math.round(frac * 1000));
          timelineInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      cutRow.appendChild(b);
    });
  }

  async function loadEpisode(idx) {
    activeEpisodeIdx = idx;
    const ep = EPISODES[idx];
    epButtons.forEach((btn, i) => {
      const sel = i === idx;
      btn.style.borderColor = sel ? '#10b981' : 'rgba(148,163,184,0.25)';
      btn.style.background = sel ? 'rgba(6,95,70,0.65)' : 'rgba(30,41,59,0.8)';
    });

    onStatus?.(`${ep.label} 로딩 중...`);
    const resp = await fetch(`${ep.url}?v=20261218-01`);
    const raw = await resp.json();
    const check = validateStoryManifest(raw);
    if (!check.ok) {
      throw new Error(`Invalid story.json: ${check.errors.join('; ')}`);
    }
    if (isDisposed) return;

    activeManifest = check.manifest;
    timeline = compileStoryTimeline(activeManifest);
    meta.duration = timeline.totalDuration;

    storyboardUrls = new Map((activeManifest.assets?.storyboards || []).map((s) => [s.id, s.src]));
    audioAssets = new Map((activeManifest.assets?.audio || []).map((a) => [a.id, a.src]));

    applyMoodEverywhere(activeManifest.meta.mood || 'golden_hour');
    await Promise.all([
      director.syncActorsForManifest(activeManifest),
      syncLayersAndProps(activeManifest),
    ]);
    if (isDisposed) return;

    const mainVoice = audioAssets.get('voice_main');
    if (mainVoice) audio.loadVoice(mainVoice);

    activeShotIndex = -1;
    firedSfxKeys.clear();
    rebuildCutButtons();

    if (timeline.compiledShots.length > 0) {
      activateShot(0, true);
    }

    statusLine.textContent = `${activeManifest.meta.title} · ${timeline.compiledShots.length}컷 · ${timeline.totalDuration}s`;
    onStatus?.(`준비 완료: ${activeManifest.meta.title}`);
    onAudioStatus?.('상단 버튼으로 음성을 켜면 5모음 립싱크와 SFX가 함께 재생됩니다.');
  }

  function activateShot(idx, snap = false) {
    activeShotIndex = idx;
    const shot = timeline.compiledShots[idx];
    if (!shot) return;

    director.applyShot(shot, snap);

    // Visible props per shot
    const visProps = new Set(shot.visibleProps || []);
    for (const [id, mesh] of propMeshes.entries()) {
      mesh.visible = visProps.size === 0 || visProps.has(id);
    }

    // Ghost Overlay image for this shot
    const sbUrl = shot.storyboardId ? storyboardUrls.get(shot.storyboardId) : null;
    if (sbUrl) {
      ghostImg.src = sbUrl;
      ghostImg.style.opacity = String(ghostOpacity);
    } else {
      ghostImg.style.opacity = '0';
    }

    // Highlight active cut button
    [...cutRow.children].forEach((btn, i) => {
      const on = i === idx;
      btn.style.borderColor = on ? '#10b981' : 'rgba(148,163,184,0.25)';
      btn.style.background = on ? 'rgba(16,185,129,0.35)' : 'rgba(30,41,59,0.8)';
    });
  }

  function findShotIndex(t) {
    if (!timeline || !timeline.compiledShots.length) return -1;
    const shots = timeline.compiledShots;
    for (let i = 0; i < shots.length; i++) {
      if (t >= shots[i].start && t < shots[i].end) return i;
    }
    return shots.length - 1;
  }

  loadEpisode(0).catch((err) => {
    console.error('StoryPlayer loadEpisode error:', err);
    statusLine.textContent = `로드 오류: ${err.message}`;
    onStatus?.(`로드 오류: ${err.message}`);
  });

  return {
    scene,
    camera,
    supportsAudioLipsync: true,

    render() {
      postfx.render();
    },

    update(t, dt) {
      if (!timeline || !timeline.compiledShots.length) return;
      const clampedT = ((t % timeline.totalDuration) + timeline.totalDuration) % timeline.totalDuration;

      // Loop wrap detection -> reset SFX triggers
      if (clampedT < lastTime - 0.5) {
        firedSfxKeys.clear();
      }
      lastTime = clampedT;

      const shotIdx = findShotIndex(clampedT);
      if (shotIdx !== activeShotIndex && shotIdx >= 0) {
        // Snap actor slot placement on cut boundary (zero visible floor sliding after cuts)
        activateShot(shotIdx, true);
      }

      const shot = timeline.compiledShots[activeShotIndex];
      if (!shot) return;
      const localT = Math.max(0, clampedT - shot.start);

      // Deterministic camera from SHOT_GRAMMAR (180-degree eyeline + handheld breathing + whip/fade)
      const cam = evaluateCameraAt(shot, localT);
      camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
      camera.fov = cam.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(cam.lookAt[0], cam.lookAt[1], cam.lookAt[2]);
      if (cam.roll) camera.rotation.z += cam.roll;
      fadeOverlay.style.opacity = cam.fadeAlpha > 0.005 ? String(cam.fadeAlpha.toFixed(3)) : '0';

      // Trigger procedural SFX
      for (const sfx of shot.sfx || []) {
        const key = `${shot.id}:${sfx.audioId}:${sfx.at}`;
        if (!firedSfxKeys.has(key) && localT >= sfx.at && localT < sfx.at + 0.35) {
          firedSfxKeys.add(key);
          const src = audioAssets.get(sfx.audioId) || '';
          if (src.startsWith('procedural:')) {
            audio.playProceduralSfx(src.slice('procedural:'.length), sfx.volume);
          }
        }
      }

      // Sync voice & sample 5-vowel FFT lip-sync + vocal acting energy
      audio.syncTime(isHostPlaying, clampedT);
      const vowels = audio.sampleVowels(clampedT, isHostPlaying);
      const speechEnergy = Math.min(1, (vowels.aa + vowels.ih + vowels.ou + vowels.ee + vowels.oh) * 1.15);

      // Update AnimationMixers + accumulation-proof voice-driven acting overlays
      director.update(dt, clampedT, {
        cameraPos: camera.position,
        speakerId: shot.dialogue?.actorId || null,
        vowels,
        speechEnergy,
      });

      // Render 2D Shorts caption overlay
      captions.render(shot, localT);
    },

    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      postfx.setSize(w, h);
      captions.resize(w, h);
    },

    async toggleAudioPlay() {
      if (audio.isActive()) {
        audio.pause();
        onAudioPlayState?.(false);
        return false;
      }
      await audio.enableAndPlay(lastTime);
      onAudioPlayState?.(true);
      return true;
    },

    getAudioStream() {
      return audio.getAudioStream();
    },

    async prepareForRecording() {
      firedSfxKeys.clear();
      await audio.enableAndPlay(0);
      onAudioPlayState?.(true);
    },

    onRecordingStop() {
      // Keep playback smooth after recording stops
    },

    resetSampleAudio() {
      firedSfxKeys.clear();
      audio.syncTime(isHostPlaying, 0);
    },

    syncPlayback(isPlaying, elapsed) {
      isHostPlaying = Boolean(isPlaying);
      audio.syncTime(isHostPlaying, elapsed);
    },

    async loadCustomVrm(blobUrl, filename) {
      onStatus?.(`커스텀 VRM 적용 중: ${filename}`);
      await director.replaceVrmActor('hero', blobUrl);
      if (timeline && activeShotIndex >= 0) {
        director.applyShot(timeline.compiledShots[activeShotIndex], true);
      }
      onStatus?.(`적용 완료: ${filename}`);
    },

    dispose() {
      isDisposed = true;
      audio.dispose();
      director.dispose();
      clearProps();
      scene.remove(propGroup);
      loadedTextures.forEach((tex) => tex.dispose?.());
      stage.dispose();
      postfx.dispose();
      captions.dispose();
      ghostImg.remove();
      fadeOverlay.remove();
      hudWrap.remove();
      modal.remove();
    },
  };
}

export default {
  ...meta,
  create,
};
