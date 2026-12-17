import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { validateStoryManifest } from '../pipeline/story-schema.js?v=20261217-21';
import { compileStoryTimeline, evaluateCameraAt } from '../pipeline/shot-compiler.js?v=20261217-21';

const BUILTIN_STORIES = [
  { id: 'demo-02', label: 'EP.2 지각위기', url: './assets/stories/demo-02/story.json?v=20261217-21' },
  { id: 'demo-01', label: 'EP.1 다이어트', url: './assets/stories/demo-01/story.json?v=20261217-21' },
];
const FLOOR_Y = 0;

// Exact speech-synced caption segments for the demo-01 voice track
const DEMO_CAPTIONS = [
  { start: 0.00, end: 2.85, emotion: 'confident', highlight: '다이어트', accent: '#38bdf8', lines: [[{ text: '야, ', start: 0.05, end: 0.40 }, { text: '나 오늘부터 진짜', start: 0.60, end: 1.55 }], [{ text: '다이어트 시작했거든?', start: 1.55, end: 2.65 }]] },
  { start: 2.85, end: 4.60, emotion: 'emphatic', highlight: '절대 안 먹어!', accent: '#fb7185', lines: [[{ text: '치킨? ', start: 2.95, end: 3.30 }, { text: '절대 안 먹어!', start: 3.55, end: 4.45 }]] },
  { start: 4.60, end: 6.10, emotion: 'emphatic', highlight: '물만', accent: '#38bdf8', lines: [[{ text: '물만 마실 거야!', start: 4.70, end: 5.65 }]] },
  { start: 6.10, end: 8.15, emotion: 'shock', highlight: '잠깐...?!', accent: '#facc15', lines: [[{ text: '잠깐...?!', start: 6.55, end: 7.75 }]] },
  { start: 8.15, end: 10.25, emotion: 'shock', highlight: '양념치킨 냄새', accent: '#fb923c', lines: [[{ text: '지금 양념치킨 냄새', start: 8.25, end: 9.20 }], [{ text: '나지 않아?!', start: 9.20, end: 9.80 }]] },
  { start: 10.25, end: 12.80, emotion: 'pleading', highlight: '0칼로리', accent: '#c084fc', lines: [[{ text: '아, ', start: 10.45, end: 10.65 }, { text: '딱 한 조각은', start: 11.00, end: 11.75 }], [{ text: '0칼로리 맞지?', start: 11.75, end: 12.70 }]] },
  { start: 12.80, end: 14.90, emotion: 'cheer', highlight: '치킨은 못 참지!', accent: '#facc15', lines: [[{ text: '가자!', start: 12.90, end: 13.25 }], [{ text: '치킨은 못 참지!', start: 13.55, end: 14.85 }]] },
];

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
function easeInOutCubic(x) {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function easeOutBack(x) {
  const t = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export default {
  id: 'story-player',
  title: '10. StoryPlayer (story.json 구동 공용 플레이어)',
  subtitle: 'story.json 하나만 읽어 샷 문법(WS/MS/CU/LOW)·재사용 모션·5모음 립싱크·자막·SFX·Ghost Overlay를 자동 재생',
  duration: 14.9,
  tags: ['story.json', 'stage-1', 'pipeline', 'hybrid-anim', 'shorts'],
  accent: '#10b981',

  create({ THREE, width, height, onStatus, onAudioStatus, onAudioPlayState }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#c9886e');
    scene.fog = new THREE.FogExp2('#df9c76', 0.042);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    camera.position.set(0, 1.25, 4.3);
    scene.add(camera);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // ------------------------------------------------------------------
    // 1. Lighting + Grounded 3D Stage
    // ------------------------------------------------------------------
    scene.add(new THREE.HemisphereLight('#ffd8b5', '#6e4e5c', 1.12));

    const keyLight = new THREE.DirectionalLight('#ffbe86', 1.1);
    keyLight.position.set(2.2, 3.4, 3.0);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#ffe1c8', 0.65);
    fillLight.position.set(-1.5, 1.6, 4.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#ff8440', 1.48);
    rimLight.position.set(-0.6, 2.6, -3.2);
    scene.add(rimLight);

    const texLoader = new THREE.TextureLoader();

    // Tiled rooftop floor (Y = 0)
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = 256;
    tileCanvas.height = 256;
    const tctx = tileCanvas.getContext('2d');
    tctx.fillStyle = '#a48377';
    tctx.fillRect(0, 0, 256, 256);
    tctx.strokeStyle = 'rgba(68, 46, 48, 0.28)';
    tctx.lineWidth = 4;
    tctx.strokeRect(2, 2, 252, 252);
    tctx.strokeStyle = 'rgba(255, 212, 175, 0.14)';
    tctx.lineWidth = 2;
    tctx.beginPath();
    tctx.moveTo(128, 0); tctx.lineTo(128, 256);
    tctx.moveTo(0, 128); tctx.lineTo(256, 128);
    tctx.stroke();

    const floorTex = track(new THREE.CanvasTexture(tileCanvas));
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(7, 7);

    const rooftopFloor = new THREE.Mesh(
      track(new THREE.PlaneGeometry(11, 9)),
      track(new THREE.MeshLambertMaterial({ map: floorTex }))
    );
    rooftopFloor.rotation.x = -Math.PI / 2;
    rooftopFloor.position.set(0, FLOOR_Y, 0.5);
    scene.add(rooftopFloor);

    const wallMat = track(new THREE.MeshLambertMaterial({ color: '#97746b' }));
    const wallCapMat = track(new THREE.MeshLambertMaterial({ color: '#b89080' }));
    const railMat = track(new THREE.MeshLambertMaterial({ color: '#5c454a' }));
    const cityMatNear = track(new THREE.MeshLambertMaterial({ color: '#8a646e' }));
    const cityMatFar = track(new THREE.MeshLambertMaterial({ color: '#a07578' }));

    function addSimpleBox(w, h, d, x, y, z, mat) {
      const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y + h / 2, z);
      scene.add(m);
      return m;
    }

    addSimpleBox(11.0, 0.68, 0.34, 0, FLOOR_Y, -2.3, wallMat);
    addSimpleBox(11.1, 0.08, 0.42, 0, FLOOR_Y + 0.68, -2.3, wallCapMat);
    addSimpleBox(10.8, 0.035, 0.035, 0, FLOOR_Y + 1.12, -2.3, railMat);
    addSimpleBox(10.8, 0.025, 0.025, 0, FLOOR_Y + 0.92, -2.3, railMat);
    for (let x = -4.8; x <= 4.8; x += 1.2) {
      addSimpleBox(0.035, 0.44, 0.035, x, FLOOR_Y + 0.72, -2.3, railMat);
    }
    addSimpleBox(1.8, 2.35, 1.5, 3.05, FLOOR_Y, -2.55, wallMat);
    addSimpleBox(1.92, 0.12, 1.62, 3.05, FLOOR_Y + 2.35, -2.55, wallCapMat);
    [
      [-11.5, 5.8, -13.5, 3.2, 3.0, cityMatNear],
      [-7.2, 4.2, -11.8, 2.8, 2.6, cityMatNear],
      [-3.8, 6.8, -15.5, 2.9, 2.8, cityMatFar],
      [-0.6, 4.9, -13.0, 3.0, 2.5, cityMatNear],
      [3.4, 7.6, -16.8, 3.4, 3.0, cityMatFar],
      [7.4, 5.2, -12.5, 2.8, 2.6, cityMatNear],
      [11.2, 6.4, -14.8, 3.2, 3.0, cityMatFar],
    ].forEach(([bx, bh, bz, bw, bd, mat]) => addSimpleBox(bw, bh, bd, bx, FLOOR_Y - 5.2, bz, mat));

    // Contact shadow helper
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    const sGrad = sctx.createRadialGradient(56, 62, 6, 66, 66, 56);
    sGrad.addColorStop(0, 'rgba(42, 22, 24, 0.58)');
    sGrad.addColorStop(0.5, 'rgba(48, 26, 28, 0.25)');
    sGrad.addColorStop(1, 'rgba(48, 26, 28, 0.0)');
    sctx.fillStyle = sGrad;
    sctx.fillRect(0, 0, 128, 128);
    const shadowMat = track(new THREE.MeshBasicMaterial({ map: track(new THREE.CanvasTexture(shadowCanvas)), transparent: true, depthWrite: false }));
    const shadowGeo = track(new THREE.PlaneGeometry(1.0, 1.25));
    const makeShadow = (x, z, scale = 1.0) => {
      const m = new THREE.Mesh(shadowGeo, shadowMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = -0.35;
      m.scale.setScalar(scale);
      m.position.set(x, FLOOR_Y + 0.006, z);
      scene.add(m);
      return m;
    };

    // Dynamic story asset registries
    const layerObjects = new Map();
    const propObjects = new Map();
    const billboardProps = [];
    const shadowMeshes = new Map();
    let storyboardMap = new Map();
    let manifest = null;
    let timeline = null;
    let isDisposed = false;

    // Sunset lens glaze
    const glazeCanvas = document.createElement('canvas');
    glazeCanvas.width = 256;
    glazeCanvas.height = 512;
    const gctx = glazeCanvas.getContext('2d');
    const glazeGrad = gctx.createRadialGradient(128, 170, 20, 128, 220, 260);
    glazeGrad.addColorStop(0, 'rgba(255, 194, 130, 0.10)');
    glazeGrad.addColorStop(0.55, 'rgba(225, 132, 95, 0.04)');
    glazeGrad.addColorStop(1, 'rgba(54, 28, 48, 0.14)');
    gctx.fillStyle = glazeGrad;
    gctx.fillRect(0, 0, 256, 512);
    const glazeMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(2.0, 2.0)),
      track(new THREE.MeshBasicMaterial({ map: track(new THREE.CanvasTexture(glazeCanvas)), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
    );
    glazeMesh.renderOrder = 20;
    camera.add(glazeMesh);

    // ------------------------------------------------------------------
    // 2. Shorts Safe-Zone Caption Renderer
    // ------------------------------------------------------------------
    const capCanvas = document.createElement('canvas');
    capCanvas.width = 960;
    capCanvas.height = 340;
    const cctx = capCanvas.getContext('2d');
    const capTex = track(new THREE.CanvasTexture(capCanvas));
    capTex.colorSpace = THREE.SRGBColorSpace;
    const capMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.0, 340 / 960)),
      track(new THREE.MeshBasicMaterial({ map: capTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
    );
    capMesh.renderOrder = 35;
    camera.add(capMesh);

    function layoutCameraAttachments() {
      const dist = 1.2;
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * dist;
      const halfW = halfH * camera.aspect;
      glazeMesh.scale.set(halfW * 1.05, halfH * 1.05, 1);
      glazeMesh.position.set(0, 0, -dist + 0.02);
      capMesh.scale.setScalar(halfW * 1.94);
      capMesh.position.set(0, -halfH * 0.62, -dist);
    }
    layoutCameraAttachments();

    let lastCapFrame = -1;
    function drawCaptionFromShot(compiledShot, activeT) {
      const frameBucket = Math.floor(activeT * 30);
      if (frameBucket === lastCapFrame) return;
      lastCapFrame = frameBucket;

      const w = capCanvas.width;
      const h = capCanvas.height;
      cctx.clearRect(0, 0, w, h);

      // Prefer exact word-timed caption if playing demo-01 voiceover; otherwise render shot.dialogue.text directly from JSON!
      const timedCap = manifest?.meta?.id === 'demo-01'
        ? DEMO_CAPTIONS.find((c) => activeT >= c.start && activeT < c.end)
        : null;

      if (timedCap) {
        const numLines = timedCap.lines.length;
        const fontSize = numLines > 1 ? 72 : 80;
        cctx.font = `700 ${fontSize}px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
        cctx.textAlign = 'center';
        cctx.textBaseline = 'middle';
        cctx.lineJoin = 'round';
        const lineH = fontSize * 1.3;
        const startY = h / 2 - ((numLines - 1) * lineH) / 2;
        let gIdx = 0;

        timedCap.lines.forEach((segs, lineIdx) => {
          const fullLine = segs.map((s) => s.text).join('');
          const hi = timedCap.highlight || '';
          const hiStart = hi ? fullLine.indexOf(hi) : -1;
          const hiEnd = hiStart >= 0 ? hiStart + hi.length : -1;

          const entries = [];
          let pos = 0;
          for (const seg of segs) {
            const chars = Array.from(seg.text);
            const nonSpace = Math.max(1, chars.filter((ch) => ch !== ' ').length);
            let spoken = 0;
            const segDur = Math.max(0.08, seg.end - seg.start);
            for (const ch of chars) {
              const revealAt = seg.start + (spoken / nonSpace) * segDur * 0.88;
              if (ch !== ' ') spoken++;
              entries.push({ ch, cw: cctx.measureText(ch).width, revealAt, isHi: hiStart >= 0 && pos >= hiStart && pos < hiEnd, gIdx: gIdx++ });
              pos++;
            }
          }
          const totalW = entries.reduce((acc, e) => acc + e.cw, 0);
          let curX = w / 2 - totalW / 2;
          const baseY = startY + lineIdx * lineH;

          for (const e of entries) {
            const cx = curX + e.cw / 2;
            curX += e.cw;
            if (e.ch === ' ') continue;
            const age = activeT - e.revealAt;
            if (age < 0) continue;
            const pop = easeOutBack(Math.min(1, age / 0.13));
            let scale = 0.25 + pop * 0.75;
            let ox = 0;
            let oy = (1 - Math.min(1, pop)) * 22;
            let rot = 0;
            if (timedCap.emotion === 'shock') {
              const amp = e.isHi ? 5.5 : 3.2;
              ox += Math.sin(activeT * 54 + e.gIdx * 2.3) * amp;
              oy += Math.cos(activeT * 47 + e.gIdx * 1.7) * amp;
              rot = Math.sin(activeT * 38 + e.gIdx) * (e.isHi ? 0.075 : 0.035);
              if (e.isHi) scale *= 1.09;
            } else if (timedCap.emotion === 'cheer') {
              oy += -Math.abs(Math.sin(activeT * 9.5 - e.gIdx * 0.55)) * (e.isHi ? 12 : 6);
              if (e.isHi) scale *= 1.08;
            } else if (e.isHi) {
              scale *= 1.06;
            }
            cctx.save();
            cctx.translate(cx + ox, baseY + oy);
            cctx.rotate(rot);
            cctx.scale(scale, scale);
            cctx.shadowColor = 'rgba(8,10,18,0.58)';
            cctx.shadowBlur = 7;
            cctx.shadowOffsetY = 3;
            cctx.lineWidth = 9;
            cctx.strokeStyle = 'rgba(10,12,22,0.88)';
            cctx.strokeText(e.ch, 0, 0);
            cctx.shadowColor = 'transparent';
            cctx.fillStyle = e.isHi ? (timedCap.accent || '#facc15') : '#ffffff';
            cctx.fillText(e.ch, 0, 0);
            cctx.restore();
          }
        });
      } else if (compiledShot?.dialogue?.text) {
        // Generic auto-wrapped, char-by-char animated + highlighted Shorts caption for ANY story.json!
        const dlg = compiledShot.dialogue;
        const rawText = dlg.text.trim();
        const highlights = Array.isArray(dlg.highlight) ? dlg.highlight : (dlg.highlight ? [dlg.highlight] : []);
        const emotion = dlg.emotion || 'confident';
        const accent = dlg.accent || '#facc15';

        const words = rawText.split(/\s+/);
        const lines = [];
        let cur = '';
        for (const wd of words) {
          const cand = cur ? `${cur} ${wd}` : wd;
          if (cur && cand.length > 14 && lines.length === 0) {
            lines.push(cur);
            cur = wd;
          } else {
            cur = cand;
          }
        }
        if (cur) lines.push(cur);

        const fontSize = lines.length > 1 ? 66 : 76;
        cctx.font = `700 ${fontSize}px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
        cctx.textAlign = 'center';
        cctx.textBaseline = 'middle';
        cctx.lineJoin = 'round';
        const lineH = fontSize * 1.3;
        const startY = h / 2 - ((lines.length - 1) * lineH) / 2;

        const allChars = lines.reduce((n, l) => n + Array.from(l).filter((ch) => ch !== ' ').length, 0);
        const revealSpan = Math.max(0.4, compiledShot.duration * 0.72);
        let spokenIdx = 0;
        let gIdx = 0;

        lines.forEach((lineStr, lineIdx) => {
          const chars = Array.from(lineStr);
          const hiMask = new Array(chars.length).fill(false);
          for (const kw of highlights) {
            let pos = lineStr.indexOf(kw);
            while (pos >= 0) {
              for (let k = pos; k < pos + kw.length; k++) hiMask[k] = true;
              pos = lineStr.indexOf(kw, pos + kw.length);
            }
          }
          const entries = chars.map((ch, idx) => {
            const revealAt = compiledShot.start + (spokenIdx / Math.max(1, allChars)) * revealSpan;
            if (ch !== ' ') spokenIdx++;
            return { ch, cw: cctx.measureText(ch).width, revealAt, isHi: hiMask[idx], gIdx: gIdx++ };
          });
          const totalW = entries.reduce((acc, e) => acc + e.cw, 0);
          let curX = w / 2 - totalW / 2;
          const baseY = startY + lineIdx * lineH;

          for (const e of entries) {
            const cx = curX + e.cw / 2;
            curX += e.cw;
            if (e.ch === ' ') continue;
            const age = activeT - e.revealAt;
            if (age < 0) continue;
            const pop = easeOutBack(Math.min(1, age / 0.13));
            let scale = 0.25 + pop * 0.75;
            let ox = 0;
            let oy = (1 - Math.min(1, pop)) * 22;
            let rot = 0;
            if (emotion === 'shock') {
              const amp = e.isHi ? 5.2 : 2.8;
              ox += Math.sin(activeT * 54 + e.gIdx * 2.3) * amp;
              oy += Math.cos(activeT * 47 + e.gIdx * 1.7) * amp;
              rot = Math.sin(activeT * 38 + e.gIdx) * (e.isHi ? 0.07 : 0.03);
              if (e.isHi) scale *= 1.08;
            } else if (emotion === 'cheer') {
              oy += -Math.abs(Math.sin(activeT * 9.5 - e.gIdx * 0.55)) * (e.isHi ? 11 : 5);
              if (e.isHi) scale *= 1.08;
            } else if (emotion === 'pleading') {
              oy += Math.sin(activeT * 7.2 - e.gIdx * 0.65) * (e.isHi ? 7 : 4);
            } else if (e.isHi) {
              scale *= 1.07;
            }
            cctx.save();
            cctx.translate(cx + ox, baseY + oy);
            cctx.rotate(rot);
            cctx.scale(scale, scale);
            cctx.shadowColor = 'rgba(8,10,18,0.58)';
            cctx.shadowBlur = 7;
            cctx.shadowOffsetY = 3;
            cctx.lineWidth = 9;
            cctx.strokeStyle = 'rgba(10,12,22,0.88)';
            cctx.strokeText(e.ch, 0, 0);
            cctx.shadowColor = 'transparent';
            cctx.fillStyle = e.isHi ? accent : '#ffffff';
            cctx.fillText(e.ch, 0, 0);
            cctx.restore();
          }
        });
      }

      capTex.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    // 3. Web Audio Voice + 5-Vowel Lip-Sync + Procedural SFX
    // ------------------------------------------------------------------
    let audioCtx = null;
    let analyser = null;
    let mediaElSource = null;
    let masterBus = null;
    let recordDest = null;
    let freqData = null;
    let timeData = null;

    const audioEl = new Audio();
    audioEl.crossOrigin = 'anonymous';
    audioEl.loop = true;
    audioEl.preload = 'auto';

    function ensureAudioGraph() {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctx();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.42;
        freqData = new Uint8Array(analyser.frequencyBinCount);
        timeData = new Uint8Array(analyser.fftSize);
        masterBus = audioCtx.createGain();
        recordDest = audioCtx.createMediaStreamDestination();
        masterBus.connect(audioCtx.destination);
        masterBus.connect(recordDest);
      }
      if (!mediaElSource) {
        mediaElSource = audioCtx.createMediaElementSource(audioEl);
        mediaElSource.connect(analyser);
        analyser.connect(masterBus);
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
    }

    function playSfx(kind, volume = 0.8) {
      if (!audioCtx || !masterBus || audioCtx.state !== 'running') return;
      const now = audioCtx.currentTime;
      const gain = audioCtx.createGain();
      gain.connect(masterBus);
      if (kind === 'pop') {
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(780, now + 0.08);
        gain.gain.setValueAtTime(0.22 * volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(gain); osc.start(now); osc.stop(now + 0.12);
      } else if (kind === 'shock') {
        const osc = audioCtx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1180, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.26);
        gain.gain.setValueAtTime(0.26 * volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(gain); osc.start(now); osc.stop(now + 0.36);
      } else if (kind === 'bloop') {
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.12);
        gain.gain.setValueAtTime(0.18 * volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain); osc.start(now); osc.stop(now + 0.16);
      } else if (kind === 'chime') {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = 'triangle';
          const st = now + idx * 0.055;
          osc.frequency.setValueAtTime(freq, st);
          g.gain.setValueAtTime(0.16 * volume, st);
          g.gain.exponentialRampToValueAtTime(0.001, st + 0.32);
          osc.connect(g); g.connect(masterBus); osc.start(st); osc.stop(st + 0.34);
        });
      }
    }

    const smoothedVowels = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
    let smoothedRms = 0;

    function analyzeSpeech(dt) {
      if (!analyser || !freqData || !timeData || audioEl.paused) {
        const decay = Math.max(0, 1 - dt * 16);
        for (const k of Object.keys(smoothedVowels)) smoothedVowels[k] *= decay;
        smoothedRms *= decay;
        return;
      }
      analyser.getByteTimeDomainData(timeData);
      analyser.getByteFrequencyData(freqData);
      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const v = (timeData[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / timeData.length);
      smoothedRms += (rms - smoothedRms) * Math.min(1, dt * 18);

      const binHz = audioCtx.sampleRate / analyser.fftSize;
      const bandAvg = (fMin, fMax) => {
        const i0 = Math.max(1, Math.floor(fMin / binHz));
        const i1 = Math.min(freqData.length - 1, Math.ceil(fMax / binHz));
        let acc = 0; let cnt = 0;
        for (let i = i0; i <= i1; i++) { acc += freqData[i] / 255; cnt++; }
        return cnt > 0 ? acc / cnt : 0;
      };
      const eLow = bandAvg(180, 480);
      const eMidLow = bandAvg(480, 1050);
      const eMidHigh = bandAvg(1050, 2200);
      const eHigh = bandAvg(2200, 4200);
      const gate = Math.max(0, Math.min(1, (rms - 0.010) * 13.5));
      const targets = {
        aa: Math.max(0, eMidLow * 1.35 + eMidHigh * 0.4 - eLow * 0.25),
        ih: Math.max(0, eHigh * 1.5 + eMidHigh * 0.35 - eMidLow * 0.55),
        ou: Math.max(0, eLow * 1.35 - eMidHigh * 0.45 - eHigh * 0.45),
        ee: Math.max(0, eMidHigh * 1.15 + eHigh * 0.6 - eLow * 0.4),
        oh: Math.max(0, eLow * 0.85 + eMidLow * 0.85 - eHigh * 0.55),
      };
      const maxVal = Math.max(0.001, ...Object.values(targets));
      const keys = Object.keys(smoothedVowels);
      const rawWeights = {};
      let rawSum = 0;
      for (const k of keys) {
        rawWeights[k] = Math.pow(targets[k] / maxVal, 2.4);
        rawSum += rawWeights[k];
      }
      const normScale = rawSum > 0.001 ? (0.68 * gate) / rawSum : 0;
      const alpha = Math.min(1, dt * 22);
      for (const k of keys) smoothedVowels[k] += (rawWeights[k] * normScale - smoothedVowels[k]) * alpha;
    }

    async function toggleAudioPlay() {
      ensureAudioGraph();
      if (audioEl.paused) {
        try {
          firedSfx.clear();
          audioEl.currentTime = 0;
          await audioEl.play();
          onAudioStatus?.('🔊 story.json 대사 + 립싱크 + SFX 재생 중');
          onAudioPlayState?.(true);
          return true;
        } catch (err) {
          onAudioStatus?.(`재생 오류: ${err.message}`);
          return false;
        }
      } else {
        audioEl.pause();
        onAudioStatus?.('⏸ 일시정지됨');
        onAudioPlayState?.(false);
        return false;
      }
    }

    // ------------------------------------------------------------------
    // 4. Actor Loaders (VRM + GLB Motion Clip Library)
    // ------------------------------------------------------------------
    const gltfLoader = new GLTFLoader();
    gltfLoader.register((parser) => new VRMLoaderPlugin(parser));
    const robotLoader = new GLTFLoader();

    let activeVrm = null;
    let vrmFaceSplit = null;
    let vrmActorId = 'hero';
    const glbActors = new Map();
    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0.2, 1.4, 2.5);
    scene.add(lookAtTarget);

    function applyGoldenHourGrade(root) {
      const warmTint = new THREE.Color('#e9c7b0');
      const warmShade = new THREE.Color('#7f5661');
      const warmRim = new THREE.Color('#ff9d5c');
      root.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat) => {
          if (mat.color) {
            const hsl = {};
            mat.color.getHSL(hsl);
            mat.color.setHSL(hsl.h, hsl.s * 0.8, hsl.l * 0.93);
            mat.color.multiply(warmTint);
          }
          if (mat.shadeColorFactor?.isColor) mat.shadeColorFactor.lerp(warmShade, 0.55);
          if (mat.parametricRimColorFactor?.isColor) mat.parametricRimColorFactor.lerp(warmRim, 0.6);
          if (mat.emissive?.isColor) mat.emissive.multiplyScalar(0.35);
          mat.needsUpdate = true;
        });
      });
    }

    function loadVrmAsset(asset) {
      vrmActorId = asset.id;
      gltfLoader.load(asset.src, (gltf) => {
        if (isDisposed) return;
        const vrm = gltf.userData.vrm;
        if (!vrm) return;
        if (activeVrm) {
          scene.remove(activeVrm.scene);
          VRMUtils.deepDispose(activeVrm.scene);
        }
        VRMUtils.removeUnnecessaryVertices(gltf.scene);
        VRMUtils.combineSkeletons(gltf.scene);
        VRMUtils.combineMorphs(vrm);
        VRMUtils.rotateVRM0(vrm);
        applyGoldenHourGrade(vrm.scene);
        vrm.scene.traverse((obj) => { obj.frustumCulled = false; });
        if (vrm.lookAt) vrm.lookAt.target = lookAtTarget;

        // Decouple Eye/Brow morphs from Fcl_ALL_* presets so mouth closes cleanly on silence
        const split = { happy: [], angry: [], surprised: [], sad: [] };
        const patterns = {
          happy: ['Fcl_BRW_Joy', 'Fcl_EYE_Joy'],
          angry: ['Fcl_BRW_Angry', 'Fcl_EYE_Angry'],
          surprised: ['Fcl_BRW_Surprised', 'Fcl_EYE_Surprised', 'Fcl_EYE_Spread'],
          sad: ['Fcl_BRW_Sorrow', 'Fcl_EYE_Sorrow'],
        };
        vrm.scene.traverse((obj) => {
          if (!obj.isMesh || !obj.morphTargetDictionary || !obj.morphTargetInfluences) return;
          for (const [mName, idx] of Object.entries(obj.morphTargetDictionary)) {
            for (const [emo, list] of Object.entries(patterns)) {
              if (list.some((p) => mName.endsWith(p))) {
                split[emo].push({ mesh: obj, idx, isEye: mName.includes('_EYE_'), weight: mName.endsWith('Fcl_EYE_Spread') ? 0.45 : 1.0 });
              }
            }
          }
        });
        vrmFaceSplit = Object.values(split).some((a) => a.length > 0) ? split : null;

        vrm.scene.position.set(-0.36, FLOOR_Y, 0.05);
        vrm.scene.rotation.y = 0.22;
        scene.add(vrm.scene);
        activeVrm = vrm;
        if (!shadowMeshes.has(asset.id)) shadowMeshes.set(asset.id, makeShadow(-0.36, 0.05, 0.95));
      });
    }

    function loadGlbAsset(asset) {
      robotLoader.load(asset.src, (gltf) => {
        if (isDisposed) return;
        const root = gltf.scene;
        root.traverse((obj) => {
          obj.frustumCulled = false;
          if (obj.isMesh && obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((mat) => {
              if (typeof mat.metalness === 'number') mat.metalness = Math.min(mat.metalness, 0.18);
              if (typeof mat.roughness === 'number') mat.roughness = Math.max(mat.roughness, 0.55);
              if (mat.color) mat.color.multiply(new THREE.Color('#f2d6c0'));
              mat.needsUpdate = true;
            });
          }
        });
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        root.scale.setScalar((size.y > 0.001 ? 1.36 / size.y : 1) * (asset.scale || 1));

        const container = new THREE.Group();
        container.position.set(0.48, FLOOR_Y, -0.06);
        container.add(root);
        scene.add(container);

        const mixer = new THREE.AnimationMixer(root);
        const actions = {};
        for (const clip of gltf.animations) {
          const act = mixer.clipAction(clip);
          act.enabled = true;
          act.setEffectiveWeight(0);
          act.play();
          actions[clip.name] = act;
        }
        let faceMesh = null;
        root.traverse((obj) => {
          if (obj.isMesh && obj.morphTargetDictionary && 'Angry' in obj.morphTargetDictionary) faceMesh = obj;
        });
        glbActors.set(asset.id, { container, mixer, actions, faceMesh });
        if (!shadowMeshes.has(asset.id)) shadowMeshes.set(asset.id, makeShadow(0.48, -0.06, 0.95));
      });
    }

    function setBone(name, rx = 0, ry = 0, rz = 0) {
      const b = activeVrm?.humanoid?.getNormalizedBoneNode(name);
      if (b) b.rotation.set(rx, ry, rz);
    }

    function applyStoryManifest(rawManifest, sourceLabel = 'story.json') {
      const check = validateStoryManifest(rawManifest);
      if (!check.ok) {
        onStatus?.(`❌ story.json 오류: ${check.errors[0]}`);
        jsonPreviewEl.textContent = `검증 실패:\n${check.errors.join('\n')}`;
        return false;
      }

      // Clean previously loaded dynamic layers/props
      layerObjects.forEach((o) => scene.remove(o));
      layerObjects.clear();
      propObjects.forEach((o) => scene.remove(o));
      propObjects.clear();
      billboardProps.length = 0;

      manifest = check.manifest;
      timeline = compileStoryTimeline(manifest);
      storyboardMap = new Map((manifest.assets.storyboards || []).map((s) => [s.id, s.src]));

      // Mount layers
      for (const layer of manifest.assets.layers || []) {
        if (layer.kind === 'sky_cylinder') {
          const tex = track(texLoader.load(layer.src));
          tex.colorSpace = THREE.SRGBColorSpace;
          const arcRad = THREE.MathUtils.degToRad(155);
          const geo = track(new THREE.CylinderGeometry(34, 34, 34, 48, 1, true, Math.PI - arcRad / 2, arcRad));
          geo.scale(-1, 1, 1);
          const mesh = new THREE.Mesh(geo, track(new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide, toneMapped: false, fog: false })));
          mesh.position.set(0, 11.5, 0);
          scene.add(mesh);
          layerObjects.set(layer.id, mesh);
        }
      }

      // Mount billboard props grounded at Y = 0
      for (const prop of manifest.assets.props || []) {
        if (prop.kind === 'billboard') {
          const tex = track(texLoader.load(prop.src));
          tex.colorSpace = THREE.SRGBColorSpace;
          const h = 1.88 * (prop.scale || 1);
          const geo = track(new THREE.PlaneGeometry(h * (768 / 1024), h));
          geo.translate(0, h / 2, 0);
          const mesh = new THREE.Mesh(geo, track(new THREE.MeshBasicMaterial({ map: tex, color: '#f2d8c5', transparent: true, alphaTest: 0.08, side: THREE.DoubleSide })));
          mesh.position.set(-1.38, FLOOR_Y, -1.48);
          scene.add(mesh);
          propObjects.set(prop.id, mesh);
          billboardProps.push(mesh);
          makeShadow(-1.26, -1.36, 1.35);
        }
      }

      // Load actors
      for (const actor of manifest.assets.actors || []) {
        if (actor.kind === 'vrm') loadVrmAsset(actor);
        else if (actor.kind === 'glb') loadGlbAsset(actor);
      }

      // Hook primary voice track if present
      const firstAudio = (manifest.assets.audio || []).find((a) => !a.src.startsWith('procedural:'));
      if (firstAudio) {
        audioEl.src = firstAudio.src;
        audioEl.load();
      }

      // Rebuild cut selector buttons from compiled story.json shots!
      buildCutButtons();
      jsonPreviewEl.textContent = JSON.stringify(manifest, null, 2);
      onStatus?.(`✅ ${sourceLabel} 검증·컴파일 완료 (${timeline.compiledShots.length}컷 · ${timeline.totalDuration}s)`);
      return true;
    }

    // ------------------------------------------------------------------
    // 5. Collapsed Top-Right HUD (Ghost Overlay + Cut Jump + story.json Viewer)
    // ------------------------------------------------------------------
    let lockedShotIdx = -1;
    let ghostOpacity = 0.0; // Start unobstructed so user immediately sees the live 3D story!
    let hudOpen = false;
    let jsonOpen = false;
    let isRecordingHidden = false;
    let lastShotId = null;

    const phoneFrameEl = document.getElementById('phone-frame');
    const ghostImgEl = document.createElement('img');
    ghostImgEl.alt = 'Storyboard Ghost Overlay';
    Object.assign(ghostImgEl.style, {
      position: 'absolute', inset: '0', width: '100%', height: '100%',
      objectFit: 'cover', pointerEvents: 'none', opacity: '0', zIndex: '4', transition: 'opacity 120ms ease',
    });

    const hudToggleBtn = document.createElement('button');
    hudToggleBtn.type = 'button';
    hudToggleBtn.textContent = '🎛 조작';
    Object.assign(hudToggleBtn.style, {
      position: 'absolute', top: '10px', right: '10px', zIndex: '14',
      padding: '5px 10px', borderRadius: '999px', border: '1px solid rgba(255,255,255,0.28)',
      background: 'rgba(10, 14, 24, 0.72)', backdropFilter: 'blur(6px)', color: '#f8fafc',
      fontFamily: '"Pretendard", system-ui, sans-serif', fontSize: '11px', fontWeight: '700',
      cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.32)',
    });

    const hudEl = document.createElement('div');
    Object.assign(hudEl.style, {
      position: 'absolute', top: '44px', left: '8px', right: '8px', zIndex: '13',
      display: 'none', flexDirection: 'column', gap: '6px', padding: '8px 9px', borderRadius: '10px',
      background: 'rgba(10, 14, 24, 0.86)', backdropFilter: 'blur(8px)',
      border: '1px solid rgba(255,255,255,0.18)', color: '#f8fafc',
      fontFamily: '"Pretendard", system-ui, sans-serif', fontSize: '11px',
    });

    const cutRowEl = document.createElement('div');
    Object.assign(cutRowEl.style, { display: 'flex', gap: '4px', flexWrap: 'wrap' });
    const cutButtons = [];

    const makeBtn = (label, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      Object.assign(b.style, {
        padding: '3px 7px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.22)',
        background: 'rgba(255,255,255,0.08)', color: '#f8fafc', fontSize: '10.5px', fontWeight: '600', cursor: 'pointer',
      });
      b.addEventListener('click', onClick);
      return b;
    };

    function refreshCutBtns() {
      cutButtons.forEach(({ idx, btn }) => {
        const active = lockedShotIdx === idx;
        btn.style.background = active ? '#10b981' : 'rgba(255,255,255,0.08)';
        btn.style.borderColor = active ? '#6ee7b7' : 'rgba(255,255,255,0.22)';
      });
    }

    function buildCutButtons() {
      cutRowEl.innerHTML = '';
      cutButtons.length = 0;
      const autoBtn = makeBtn('▶ 자동', () => { lockedShotIdx = -1; refreshCutBtns(); });
      cutButtons.push({ idx: -1, btn: autoBtn });
      cutRowEl.appendChild(autoBtn);
      (timeline?.compiledShots || []).forEach((s, idx) => {
        const b = makeBtn(`C${idx + 1} ${s.shotType}`, () => { lockedShotIdx = idx; refreshCutBtns(); });
        cutButtons.push({ idx, btn: b });
        cutRowEl.appendChild(b);
      });
      refreshCutBtns();
    }

    const sliderRowEl = document.createElement('div');
    Object.assign(sliderRowEl.style, { display: 'flex', alignItems: 'center', gap: '6px' });
    const ghostLabelEl = document.createElement('span');
    ghostLabelEl.textContent = 'Ghost 0%';
    ghostLabelEl.style.minWidth = '60px';
    const ghostSliderEl = document.createElement('input');
    ghostSliderEl.type = 'range';
    ghostSliderEl.min = '0'; ghostSliderEl.max = '100'; ghostSliderEl.value = '0';
    ghostSliderEl.style.flex = '1'; ghostSliderEl.style.accentColor = '#10b981';
    ghostSliderEl.addEventListener('input', () => {
      ghostOpacity = Number(ghostSliderEl.value) / 100;
      ghostImgEl.style.opacity = isRecordingHidden ? '0' : String(ghostOpacity);
      ghostLabelEl.textContent = `Ghost ${ghostSliderEl.value}%`;
    });
    const ghostCycleBtn = makeBtn('42%', () => {
      const cur = Math.round(ghostOpacity * 100);
      const next = cur === 0 ? 42 : cur < 90 ? 100 : 0;
      ghostSliderEl.value = String(next);
      ghostOpacity = next / 100;
      ghostImgEl.style.opacity = isRecordingHidden ? '0' : String(ghostOpacity);
      ghostLabelEl.textContent = `Ghost ${next}%`;
    });
    sliderRowEl.appendChild(ghostLabelEl);
    sliderRowEl.appendChild(ghostSliderEl);
    sliderRowEl.appendChild(ghostCycleBtn);

    const specReadoutEl = document.createElement('div');
    Object.assign(specReadoutEl.style, { fontSize: '10px', color: '#6ee7b7' });
    specReadoutEl.textContent = 'story.json 로딩 중...';

    const jsonRowEl = document.createElement('div');
    Object.assign(jsonRowEl.style, { display: 'flex', gap: '4px', alignItems: 'center' });
    const toggleJsonBtn = makeBtn('📄 story.json 보기', () => {
      jsonOpen = !jsonOpen;
      jsonPreviewEl.style.display = jsonOpen ? 'block' : 'none';
      toggleJsonBtn.textContent = jsonOpen ? 'JSON 숨기기' : '📄 story.json 보기';
    });
    const fileInput = document.createElement('input');
    fileInput.type = 'file'; fileInput.accept = '.json,application/json'; fileInput.hidden = true;
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        applyStoryManifest(parsed, f.name);
      } catch (err) {
        onStatus?.(`JSON 파싱 오류: ${err.message}`);
      }
      fileInput.value = '';
    });
    const loadJsonBtn = makeBtn('📂 다른 JSON 불러오기', () => fileInput.click());
    jsonRowEl.appendChild(toggleJsonBtn);
    jsonRowEl.appendChild(loadJsonBtn);
    jsonRowEl.appendChild(fileInput);

    const jsonPreviewEl = document.createElement('pre');
    Object.assign(jsonPreviewEl.style, {
      display: 'none', maxHeight: '180px', overflow: 'auto', margin: '0',
      padding: '6px', borderRadius: '6px', background: 'rgba(2,6,23,0.9)',
      fontSize: '9.5px', lineHeight: '1.35', color: '#cbd5e1', whiteSpace: 'pre-wrap',
    });

    const storyRowEl = document.createElement('div');
    Object.assign(storyRowEl.style, { display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' });
    const storyBtns = [];
    let activeStoryId = new URLSearchParams(window.location.search).get('story') || 'demo-02';

    function refreshStoryBtns() {
      storyBtns.forEach(({ id, btn }) => {
        const on = activeStoryId === id;
        btn.style.background = on ? '#0ea5e9' : 'rgba(255,255,255,0.08)';
        btn.style.borderColor = on ? '#7dd3fc' : 'rgba(255,255,255,0.22)';
      });
    }

    async function loadStoryById(id) {
      const item = BUILTIN_STORIES.find((s) => s.id === id) || BUILTIN_STORIES[0];
      activeStoryId = item.id;
      refreshStoryBtns();
      audioEl.pause();
      onAudioPlayState?.(false);
      firedSfx.clear();
      lockedShotIdx = -1;
      lastShotId = null;
      try {
        const res = await fetch(item.url);
        const data = await res.json();
        if (!isDisposed) applyStoryManifest(data, `${item.id}/story.json`);
      } catch (err) {
        onStatus?.(`story.json 로드 실패: ${err.message}`);
      }
    }

    for (const s of BUILTIN_STORIES) {
      const btn = makeBtn(s.label, () => loadStoryById(s.id));
      storyBtns.push({ id: s.id, btn });
      storyRowEl.appendChild(btn);
    }
    refreshStoryBtns();

    hudEl.appendChild(storyRowEl);
    hudEl.appendChild(cutRowEl);
    hudEl.appendChild(sliderRowEl);
    hudEl.appendChild(specReadoutEl);
    hudEl.appendChild(jsonRowEl);
    hudEl.appendChild(jsonPreviewEl);

    hudToggleBtn.addEventListener('click', () => {
      hudOpen = !hudOpen;
      hudEl.style.display = hudOpen ? 'flex' : 'none';
      hudToggleBtn.textContent = hudOpen ? '✕ 닫기' : '🎛 조작';
      hudToggleBtn.style.background = hudOpen ? 'rgba(16, 185, 129, 0.88)' : 'rgba(10, 14, 24, 0.72)';
    });

    if (phoneFrameEl) {
      phoneFrameEl.appendChild(ghostImgEl);
      phoneFrameEl.appendChild(hudToggleBtn);
      phoneFrameEl.appendChild(hudEl);
    }

    // Boot selected story.json (defaults to EP.2 demo-02 so user immediately sees the new episode!)
    loadStoryById(activeStoryId);

    // ------------------------------------------------------------------
    // 6. Runtime Update Loop Driven 100% by Compiled Story Timeline
    // ------------------------------------------------------------------
    let firedSfx = new Set();
    let prevAudioT = 0;

    return {
      scene,
      camera,
      supportsAudioLipsync: true,
      loadCustomVrm(blobUrl) {
        loadVrmAsset({ id: vrmActorId, kind: 'vrm', src: blobUrl });
      },
      toggleAudioPlay,
      getAudioStream() {
        ensureAudioGraph();
        return recordDest ? recordDest.stream : null;
      },
      async prepareForRecording() {
        isRecordingHidden = true;
        ghostImgEl.style.opacity = '0';
        hudEl.style.display = 'none';
        hudToggleBtn.style.display = 'none';
        lockedShotIdx = -1;
        refreshCutBtns();
        ensureAudioGraph();
        if (audioCtx?.state === 'suspended') await audioCtx.resume();
        firedSfx.clear(); prevAudioT = 0;
        audioEl.loop = false; audioEl.currentTime = 0;
        try {
          await audioEl.play();
          onAudioStatus?.('🔴 story.json 오디오+SFX 포함 녹화 중...');
          onAudioPlayState?.(true);
        } catch (err) {
          onAudioStatus?.(`녹화 오디오 시작 오류: ${err.message}`);
        }
      },
      onRecordingStop() {
        isRecordingHidden = false;
        ghostImgEl.style.opacity = String(ghostOpacity);
        hudToggleBtn.style.display = '';
        hudEl.style.display = hudOpen ? 'flex' : 'none';
        audioEl.loop = true; audioEl.pause();
        onAudioPlayState?.(false);
      },
      resetSampleAudio() {
        const firstAudio = (manifest?.assets?.audio || []).find((a) => !a.src.startsWith('procedural:'));
        if (firstAudio) {
          audioEl.src = firstAudio.src;
          audioEl.currentTime = 0;
          firedSfx.clear();
          toggleAudioPlay();
        }
      },
      syncPlayback(isPlaying, elapsed) {
        if (typeof elapsed === 'number' && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          audioEl.currentTime = elapsed % audioEl.duration;
          firedSfx.clear();
        }
        if (!isPlaying && !audioEl.paused) {
          audioEl.pause();
          onAudioPlayState?.(false);
        }
      },
      update(t, dt) {
        if (!timeline || timeline.compiledShots.length === 0) return;

        const dur = timeline.totalDuration || 14.9;
        const shotIdx = lockedShotIdx >= 0
          ? Math.min(lockedShotIdx, timeline.compiledShots.length - 1)
          : timeline.compiledShots.findIndex((s) => {
              const cur = !audioEl.paused ? audioEl.currentTime : (t % dur);
              return cur >= s.start && cur < s.end;
            });
        const activeIdx = shotIdx >= 0 ? shotIdx : timeline.compiledShots.length - 1;
        const shot = timeline.compiledShots[activeIdx];
        const activeT = lockedShotIdx >= 0
          ? shot.start + Math.min(shot.duration * 0.48, (t % Math.max(0.5, shot.duration)))
          : (!audioEl.paused ? audioEl.currentTime : (t % dur));
        const localT = Math.max(0, activeT - shot.start);

        if (activeT < prevAudioT - 1.0) firedSfx.clear();
        prevAudioT = activeT;

        // Fire declarative SFX cues from story.json
        if (!audioEl.paused && lockedShotIdx < 0) {
          for (const cue of shot.sfx || []) {
            const key = `${shot.id}:${cue.audioId}:${cue.at}`;
            if (!firedSfx.has(key) && activeT >= cue.absTime && activeT < cue.absTime + 0.35) {
              firedSfx.add(key);
              const audioAsset = (manifest.assets.audio || []).find((a) => a.id === cue.audioId);
              if (audioAsset?.src?.startsWith('procedural:')) {
                playSfx(audioAsset.src.slice('procedural:'.length), cue.volume);
              }
            }
          }
        }

        // Deterministic camera strictly from shot-compiler.js!
        const cam = evaluateCameraAt(shot, localT);
        if (Math.abs(camera.fov - cam.fov) > 0.05) {
          camera.fov = cam.fov;
          camera.updateProjectionMatrix();
          layoutCameraAttachments();
        }
        camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
        camera.lookAt(cam.lookAt[0], cam.lookAt[1], cam.lookAt[2]);
        camera.rotation.z = cam.roll;

        // Update Ghost Overlay & spec readout when cut changes
        if (shot.id !== lastShotId) {
          lastShotId = shot.id;
          const sbUrl = shot.storyboardId ? storyboardMap.get(shot.storyboardId) : null;
          if (sbUrl) ghostImgEl.src = sbUrl;
          specReadoutEl.textContent = `${shot.id} · ${shot.shotType} (${shot.label}) · move: ${shot.cameraMove} · fov ${shot.camera.fov}°`;
        }

        // Keep billboard props facing camera horizontally while grounded on Y = 0
        for (const bp of billboardProps) {
          bp.rotation.y = Math.atan2(camera.position.x - bp.position.x, camera.position.z - bp.position.z);
        }

        analyzeSpeech(dt);
        const speakBoost = Math.min(1, smoothedRms * 5.8);
        drawCaptionFromShot(shot, activeT);

        // Apply declarative actors from compiled shot!
        for (const entry of shot.actors) {
          const sh = shadowMeshes.get(entry.actorId);
          if (sh) sh.position.set(entry.position[0], FLOOR_Y + 0.006, entry.position[2]);

          // GLB reusable motion clip actor
          const glb = glbActors.get(entry.actorId);
          if (glb) {
            glb.container.position.set(entry.position[0], 0, entry.position[2]);
            glb.container.rotation.y = entry.rotationY;
            const targetClip = entry.motionClip;
            const fade = clamp01(localT / 0.28);
            const idleAct = glb.actions.Idle;
            const mainAct = glb.actions[targetClip] || idleAct;
            for (const act of Object.values(glb.actions)) act.setEffectiveWeight(0);
            if (mainAct) mainAct.setEffectiveWeight(localT < 2.0 ? 1 : 1 - fade * 0.1);
            if (idleAct && mainAct !== idleAct && localT >= 2.0) idleAct.setEffectiveWeight(0.1);
            glb.mixer.setTime(localT * 1.1);
            if (glb.faceMesh) {
              const d = glb.faceMesh.morphTargetDictionary;
              const infl = glb.faceMesh.morphTargetInfluences;
              for (const k of Object.keys(d)) infl[d[k]] = 0;
              if (entry.expression === 'surprised' && 'Surprised' in d) infl[d.Surprised] = 0.85;
              if (entry.expression === 'angry' && 'Angry' in d) infl[d.Angry] = 0.85;
            }
          }

          // VRM actor: hybrid base pose + pure-code lookAt, lipsync, decoupled eye/brow expressions!
          if (entry.actorId === vrmActorId && activeVrm) {
            activeVrm.scene.position.set(entry.position[0], 0, entry.position[2]);
            activeVrm.scene.rotation.y = entry.rotationY;
            lookAtTarget.position.set(camera.position.x * 0.45, 1.38 + Math.sin(activeT * 1.2) * 0.04, 2.2);

            setBone('spine', 0.02 + Math.sin(activeT * 1.6) * 0.018, 0, Math.sin(activeT * 1.1) * 0.018);
            setBone('head', -0.02 + Math.sin(activeT * 8.5) * 0.055 * (0.25 + speakBoost), Math.sin(activeT * 1.3) * 0.05, Math.sin(activeT * 2.4) * 0.045);

            const pose = entry.motionClip;
            if (pose === 'confident') {
              setBone('leftUpperArm', -0.05, 0, -1.12);
              setBone('rightUpperArm', -0.18, 0, 1.05 - speakBoost * 0.15);
              setBone('rightLowerArm', 0, -0.55 - speakBoost * 0.2, 0);
              setBone('leftLowerArm', 0, 0.25, 0);
            } else if (pose === 'emphatic') {
              setBone('leftUpperArm', -0.25, 0, -0.95);
              setBone('rightUpperArm', -0.35 - speakBoost * 0.2, 0, 0.85);
              setBone('leftLowerArm', 0, 0.65, 0);
              setBone('rightLowerArm', 0, -0.75, 0);
            } else if (pose === 'shocked') {
              setBone('leftUpperArm', -0.45, 0, -0.78);
              setBone('rightUpperArm', -0.45, 0, 0.78);
              setBone('leftLowerArm', 0, 1.05, 0);
              setBone('rightLowerArm', 0, -1.05, 0);
            } else if (pose === 'cheer') {
              setBone('leftUpperArm', -0.3, 0, -0.35 + Math.sin(activeT * 9) * 0.12);
              setBone('rightUpperArm', -0.3, 0, 0.35 - Math.sin(activeT * 9) * 0.12);
              setBone('leftLowerArm', 0, 0.35, 0);
              setBone('rightLowerArm', 0, -0.35, 0);
            } else {
              setBone('leftUpperArm', 0, 0, -1.18);
              setBone('rightUpperArm', 0, 0, 1.18);
              setBone('leftLowerArm', 0, 0.15, 0);
              setBone('rightLowerArm', 0, -0.15, 0);
            }

            const blinkPhase = activeT % 3.1;
            const blink = blinkPhase > 2.96 ? Math.sin(((blinkPhase - 2.96) / 0.14) * Math.PI) : 0;
            const em = activeVrm.expressionManager;
            if (em) {
              em.setValue('happy', 0); em.setValue('angry', 0); em.setValue('surprised', 0); em.setValue('sad', 0);
              const totalVowel = smoothedVowels.aa + smoothedVowels.ih + smoothedVowels.ou + smoothedVowels.ee + smoothedVowels.oh;
              const vs = totalVowel > 0.72 ? 0.72 / totalVowel : 1.0;
              em.setValue('aa', smoothedVowels.aa * vs);
              em.setValue('ih', smoothedVowels.ih * vs);
              em.setValue('ou', smoothedVowels.ou * vs);
              em.setValue('ee', smoothedVowels.ee * vs);
              em.setValue('oh', smoothedVowels.oh * vs);
              em.setValue('blink', blink);
            }

            activeVrm.update(dt);

            if (vrmFaceSplit) {
              for (const [emo, targets] of Object.entries(vrmFaceSplit)) {
                const val = entry.expression === emo ? 0.85 : 0;
                for (const tg of targets) {
                  tg.mesh.morphTargetInfluences[tg.idx] = val * tg.weight * (tg.isEye ? (1 - blink) : 1);
                }
              }
            }
          }
        }
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        layoutCameraAttachments();
      },
      dispose() {
        isDisposed = true;
        ghostImgEl.remove();
        hudToggleBtn.remove();
        hudEl.remove();
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
        if (audioCtx && audioCtx.state !== 'closed') audioCtx.close().catch(() => {});
        if (activeVrm) {
          scene.remove(activeVrm.scene);
          VRMUtils.deepDispose(activeVrm.scene);
          activeVrm = null;
        }
        disposables.forEach((d) => d.dispose?.());
      },
    };
  },
};
