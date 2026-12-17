import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const SKY_HORIZON_URL = './assets/poc/poc-sky-horizon.webp';
const VENDING_BILLBOARD_URL = './assets/poc/poc-prop-vending.webp';
const VOICE_AUDIO_URL = './assets/poc/poc3-diet-ko.mp3';

const FLOOR_Y = 0;

// POC-5 Zero-GUI Declarative Shot Grammar Table (promoted to src/pipeline/shot-grammar.js in Stage 1)
const SHOT_GRAMMAR = {
  WS:  { code: 'WS',  label: '와이드 2샷',     fov: 40, dist: 4.35, camY: 1.24, lookX: 0.02,  lookY: 1.02, yawRange: [-9, 3],  dollyDelta: -0.35 },
  MS:  { code: 'MS',  label: '미디엄 2샷',     fov: 37, dist: 3.10, camY: 1.22, lookX: -0.02, lookY: 1.15, yawRange: [5, 13],  dollyDelta: -0.22 },
  CU:  { code: 'CU',  label: '주인공 클로즈업', fov: 28, dist: 1.85, camY: 1.44, lookX: -0.36, lookY: 1.40, yawRange: [-5, 4],  dollyDelta: -0.15 },
  LOW: { code: 'LOW', label: '로우앵글 엔딩',   fov: 42, dist: 3.55, camY: 0.62, lookX: 0.02,  lookY: 1.32, yawRange: [-7, 7],  dollyDelta: 0.35  },
};

// 4-Cut Storyboard Reference Panels (Nano Banana 3 9:16) mapped purely to SHOT_GRAMMAR keys
const STORYBOARD_CUTS = [
  { id: 0, code: 'WS',  sbUrl: './assets/poc/poc5-sb-cut1.webp', start: 0.00, end: 2.85,  sampleT: 1.20 },
  { id: 1, code: 'MS',  sbUrl: './assets/poc/poc5-sb-cut2.webp', start: 2.85, end: 6.10,  sampleT: 4.20 },
  { id: 2, code: 'CU',  sbUrl: './assets/poc/poc5-sb-cut3.webp', start: 6.10, end: 10.10, sampleT: 7.40 },
  { id: 3, code: 'LOW', sbUrl: './assets/poc/poc5-sb-cut4.webp', start: 10.10, end: 14.90, sampleT: 13.60 },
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

// Caption timeline synced to exact measured speech segments of poc3-diet-ko.mp3 (14.86s)
const CAPTIONS = [
  {
    start: 0.0, end: 2.85, emotion: 'confident', highlight: '다이어트', accent: '#38bdf8',
    lines: [
      [{ text: '야, ', start: 0.05, end: 0.40 }, { text: '나 오늘부터 진짜', start: 0.60, end: 1.55 }],
      [{ text: '다이어트 시작했거든?', start: 1.55, end: 2.65 }],
    ],
  },
  {
    start: 2.85, end: 4.60, emotion: 'emphatic', highlight: '절대 안 먹어!', accent: '#fb7185',
    lines: [
      [{ text: '치킨? ', start: 2.95, end: 3.30 }, { text: '절대 안 먹어!', start: 3.55, end: 4.45 }],
    ],
  },
  {
    start: 4.60, end: 6.10, emotion: 'emphatic', highlight: '물만', accent: '#38bdf8',
    lines: [
      [{ text: '물만 마실 거야!', start: 4.70, end: 5.65 }],
    ],
  },
  {
    start: 6.10, end: 8.15, emotion: 'shock', highlight: '잠깐...?!', accent: '#facc15',
    lines: [
      [{ text: '잠깐...?!', start: 6.55, end: 7.75 }],
    ],
  },
  {
    start: 8.15, end: 10.25, emotion: 'shock', highlight: '양념치킨 냄새', accent: '#fb923c',
    lines: [
      [{ text: '지금 양념치킨 냄새', start: 8.25, end: 9.20 }],
      [{ text: '나지 않아?!', start: 9.20, end: 9.80 }],
    ],
  },
  {
    start: 10.25, end: 12.80, emotion: 'pleading', highlight: '0칼로리', accent: '#c084fc',
    lines: [
      [{ text: '아, ', start: 10.45, end: 10.65 }, { text: '딱 한 조각은', start: 11.00, end: 11.75 }],
      [{ text: '0칼로리 맞지?', start: 11.75, end: 12.70 }],
    ],
  },
  {
    start: 12.80, end: 14.90, emotion: 'cheer', highlight: '치킨은 못 참지!', accent: '#facc15',
    lines: [
      [{ text: '가자!', start: 12.90, end: 13.25 }],
      [{ text: '치킨은 못 참지!', start: 13.55, end: 14.85 }],
    ],
  },
];

// Procedural Web Audio SFX beat schedule
const SFX_CUES = [
  { id: 'pop1', at: 2.88, kind: 'pop' },
  { id: 'shock', at: 6.15, kind: 'shock' },
  { id: 'bloop', at: 10.15, kind: 'bloop' },
  { id: 'chime', at: 12.82, kind: 'chime' },
];

export default {
  id: 'poc-shorts',
  title: 'POC-3. 대사·립싱크·자막·SFX·빌보드 합체',
  subtitle: '14.9초 한국어 코미디 대사 + VRM 5모음 립싱크 + 표정 + 쇼츠 자막 + 효과음(SFX) + 2D 빌보드 자판기 종합 체감 검증',
  duration: 14.9,
  tags: ['poc-3', 'lipsync', 'captions', 'sfx', 'billboard'],
  accent: '#ec4899',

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
    // 1. Proven Golden-Hour Lighting + Far 2D Sky + Simple 3D Stage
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

    // Far panoramic sky/horizon cylinder (R = 34m)
    const skyTex = track(texLoader.load(SKY_HORIZON_URL));
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const arcRad = THREE.MathUtils.degToRad(155);
    const skyGeo = track(new THREE.CylinderGeometry(34, 34, 34, 48, 1, true, Math.PI - arcRad / 2, arcRad));
    skyGeo.scale(-1, 1, 1);
    const skyMesh = new THREE.Mesh(
      skyGeo,
      track(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.FrontSide, toneMapped: false, fog: false }))
    );
    skyMesh.position.set(0, 11.5, 0);
    scene.add(skyMesh);

    // 3D Rooftop tiled floor (Y = 0)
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
      const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
      mesh.position.set(x, y + h / 2, z);
      scene.add(mesh);
      return mesh;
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

    // Distant hazy city blocks
    const cityBlocks = [
      [-11.5, 5.8, -13.5, 3.2, 3.0, cityMatNear],
      [-7.2, 4.2, -11.8, 2.8, 2.6, cityMatNear],
      [-3.8, 6.8, -15.5, 2.9, 2.8, cityMatFar],
      [-0.6, 4.9, -13.0, 3.0, 2.5, cityMatNear],
      [3.4, 7.6, -16.8, 3.4, 3.0, cityMatFar],
      [7.4, 5.2, -12.5, 2.8, 2.6, cityMatNear],
      [11.2, 6.4, -14.8, 3.2, 3.0, cityMatFar],
    ];
    for (const [bx, bh, bz, bw, bd, mat] of cityBlocks) {
      addSimpleBox(bw, bh, bd, bx, FLOOR_Y - 5.2, bz, mat);
    }

    // ------------------------------------------------------------------
    // 2. 2D Y-Axis Billboard Prop Test: Anime Vending Machine on Y = 0!
    // ------------------------------------------------------------------
    const vendingTex = track(texLoader.load(VENDING_BILLBOARD_URL));
    vendingTex.colorSpace = THREE.SRGBColorSpace;
    const vendingH = 1.88;
    const vendingW = vendingH * (768 / 1024);
    const vendingGeo = track(new THREE.PlaneGeometry(vendingW, vendingH));
    // Shift pivot to bottom edge so vending machine feet sit EXACTLY on Y = 0!
    vendingGeo.translate(0, vendingH / 2, 0);
    const vendingBillboard = new THREE.Mesh(
      vendingGeo,
      track(new THREE.MeshBasicMaterial({
        map: vendingTex,
        color: '#f2d8c5', // gentle golden-hour tint match
        transparent: true,
        alphaTest: 0.08,
        side: THREE.DoubleSide,
      }))
    );
    vendingBillboard.position.set(-1.38, FLOOR_Y, -1.48);
    scene.add(vendingBillboard);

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
    const shadowTex = track(new THREE.CanvasTexture(shadowCanvas));
    const shadowMat = track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    const shadowGeo = track(new THREE.PlaneGeometry(1.0, 1.25));

    function makeContactShadow(x, z, scale = 1.0) {
      const m = new THREE.Mesh(shadowGeo, shadowMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = -0.35;
      m.scale.setScalar(scale);
      m.position.set(x, FLOOR_Y + 0.006, z);
      scene.add(m);
      return m;
    }

    const heroShadow = makeContactShadow(-0.34, 0.14, 0.95);
    const robotShadow = makeContactShadow(0.54, 0.06, 0.95);
    makeContactShadow(-1.26, -1.36, 1.35); // vending machine grounded shadow!

    // Shared sunset dust particles
    const particleCount = 32;
    const pPositions = new Float32Array(particleCount * 3);
    const pPhases = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3 + 0] = (Math.random() - 0.5) * 4.0;
      pPositions[i * 3 + 1] = 0.3 + Math.random() * 2.5;
      pPositions[i * 3 + 2] = -2.0 + Math.random() * 4.0;
      pPhases[i] = Math.random() * Math.PI * 2;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    scene.add(new THREE.Points(
      pGeo,
      track(new THREE.PointsMaterial({
        color: '#ffd6a8',
        size: 0.04,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }))
    ));

    // Unified sunset lens glaze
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
    const glazeTex = track(new THREE.CanvasTexture(glazeCanvas));
    glazeTex.colorSpace = THREE.SRGBColorSpace;
    const glazeMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(2.0, 2.0)),
      track(new THREE.MeshBasicMaterial({ map: glazeTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
    );
    glazeMesh.renderOrder = 20;
    camera.add(glazeMesh);

    // ------------------------------------------------------------------
    // 3. YouTube Shorts Safe-Zone Caption Renderer (Canvas Overlay!)
    //    Larger typography, lower safe position, audio-synced char-by-char
    //    reveal + emotion-driven typo motion!
    // ------------------------------------------------------------------
    const capCanvas = document.createElement('canvas');
    capCanvas.width = 960;
    capCanvas.height = 340;
    const cctx = capCanvas.getContext('2d');
    const capTex = track(new THREE.CanvasTexture(capCanvas));
    capTex.colorSpace = THREE.SRGBColorSpace;

    const capMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.0, 340 / 960)),
      track(new THREE.MeshBasicMaterial({
        map: capTex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }))
    );
    capMesh.renderOrder = 35;
    camera.add(capMesh);

    function layoutCameraAttachments() {
      const dist = 1.2;
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * dist;
      const halfW = halfH * camera.aspect;

      glazeMesh.scale.set(halfW * 1.05, halfH * 1.05, 1);
      glazeMesh.position.set(0, 0, -dist + 0.02);

      // Larger caption seated lower, cleanly above Shorts bottom description bar (~18-20% from bottom)
      const capScale = (halfW * 1.94) / 1.0;
      capMesh.scale.setScalar(capScale);
      capMesh.position.set(0, -halfH * 0.62, -dist);
    }
    layoutCameraAttachments();

    let lastCapFrame = -1;
    function drawCaption(cap, activeT) {
      if (!cap) return;
      // Redraw at ~30fps for smooth emotion typo animations without GPU overhead
      const frameBucket = Math.floor(activeT * 30);
      if (frameBucket === lastCapFrame) return;
      lastCapFrame = frameBucket;

      const w = capCanvas.width;
      const h = capCanvas.height;
      cctx.clearRect(0, 0, w, h);

      const numLines = cap.lines.length;
      const fontSize = numLines > 1 ? 72 : 80;
      cctx.font = `700 ${fontSize}px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
      cctx.textAlign = 'center';
      cctx.textBaseline = 'middle';
      cctx.lineJoin = 'round';

      const lineH = fontSize * 1.30;
      const startY = h / 2 - ((numLines - 1) * lineH) / 2;
      let globalCharIdx = 0;

      cap.lines.forEach((segs, lineIdx) => {
        const fullLine = segs.map((s) => s.text).join('');
        const hi = cap.highlight || '';
        const hiStart = hi ? fullLine.indexOf(hi) : -1;
        const hiEnd = hiStart >= 0 ? hiStart + hi.length : -1;

        // Pre-measure full line so characters never jitter horizontally as they appear
        const charEntries = [];
        let lineCharPos = 0;
        for (const seg of segs) {
          const chars = Array.from(seg.text);
          const nonSpaceCount = Math.max(1, chars.filter((ch) => ch !== ' ').length);
          let spokenIdx = 0;
          const segDur = Math.max(0.08, seg.end - seg.start);
          for (const ch of chars) {
            const revealAt = seg.start + (spokenIdx / nonSpaceCount) * segDur * 0.88;
            if (ch !== ' ') spokenIdx++;
            const cw = cctx.measureText(ch).width;
            const isHi = hiStart >= 0 && lineCharPos >= hiStart && lineCharPos < hiEnd;
            charEntries.push({ ch, cw, revealAt, isHi, gIdx: globalCharIdx++ });
            lineCharPos++;
          }
        }

        const totalW = charEntries.reduce((acc, e) => acc + e.cw, 0);
        let curX = w / 2 - totalW / 2;
        const baseY = startY + lineIdx * lineH;

        for (const entry of charEntries) {
          const cx = curX + entry.cw / 2;
          curX += entry.cw;
          if (entry.ch === ' ') continue;

          const age = activeT - entry.revealAt;
          if (age < 0) continue; // Not spoken yet!

          // Crisp per-character pop-in
          const pop = easeOutBack(Math.min(1, age / 0.13));
          let scale = 0.25 + pop * 0.75;
          let ox = 0;
          let oy = (1 - Math.min(1, pop)) * 22;
          let rot = 0;
          let fillColor = entry.isHi ? (cap.accent || '#facc15') : '#ffffff';

          // Emotion-driven typo animation
          if (cap.emotion === 'confident') {
            if (entry.isHi) {
              oy += Math.sin(activeT * 6.5 - entry.gIdx * 0.55) * 4.5;
              scale *= 1.05;
            }
          } else if (cap.emotion === 'emphatic') {
            // Punchy slam-in on emphatic words
            const slam = age < 0.14 ? lerp(1.38, 1.0, easeInOutCubic(age / 0.14)) : 1.0;
            scale *= entry.isHi ? slam * 1.08 : slam;
            if (entry.isHi) rot = Math.sin(entry.gIdx * 1.9) * 0.045;
          } else if (cap.emotion === 'shock') {
            // Anxious comic jitter / tremble!
            const amp = entry.isHi ? 5.5 : 3.2;
            ox += Math.sin(activeT * 54 + entry.gIdx * 2.3) * amp;
            oy += Math.cos(activeT * 47 + entry.gIdx * 1.7) * amp;
            rot = Math.sin(activeT * 38 + entry.gIdx) * (entry.isHi ? 0.075 : 0.035);
            if (entry.isHi) scale *= 1.09;
          } else if (cap.emotion === 'pleading') {
            // Cute wheedling wave
            oy += Math.sin(activeT * 7.2 - entry.gIdx * 0.65) * (entry.isHi ? 7.5 : 4.5);
            rot = Math.sin(activeT * 5.0 - entry.gIdx * 0.5) * 0.04;
            if (entry.isHi) scale *= 1.08;
          } else if (cap.emotion === 'cheer') {
            // Energetic celebratory bounce
            oy += -Math.abs(Math.sin(activeT * 9.5 - entry.gIdx * 0.55)) * (entry.isHi ? 12 : 6);
            if (entry.isHi) {
              scale *= 1.08 + Math.sin(activeT * 12 + entry.gIdx) * 0.04;
              rot = Math.sin(activeT * 9 - entry.gIdx * 0.6) * 0.05;
            }
          }

          cctx.save();
          cctx.translate(cx + ox, baseY + oy);
          cctx.rotate(rot);
          cctx.scale(scale, scale);

          // Clean outline + subtle shadow so Hangul strokes stay sharp and never look bloated
          cctx.shadowColor = 'rgba(8, 10, 18, 0.58)';
          cctx.shadowBlur = 7;
          cctx.shadowOffsetY = 3;
          cctx.lineWidth = 9;
          cctx.strokeStyle = 'rgba(10, 12, 22, 0.88)';
          cctx.strokeText(entry.ch, 0, 0);

          cctx.shadowColor = 'transparent';
          cctx.fillStyle = fillColor;
          cctx.fillText(entry.ch, 0, 0);
          cctx.restore();
        }
      });

      capTex.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    // 4. Web Audio Voice + 5-Vowel Lip-Sync + Procedural SFX Synthesizer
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
    audioEl.src = VOICE_AUDIO_URL;

    function ensureAudioGraph() {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctx();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.42;
        freqData = new Uint8Array(analyser.frequencyBinCount);
        timeData = new Uint8Array(analyser.fftSize);
        // Master bus feeds BOTH speakers and MediaStreamDestination (for muxed WebM recording!)
        masterBus = audioCtx.createGain();
        masterBus.gain.value = 1.0;
        recordDest = audioCtx.createMediaStreamDestination();
        masterBus.connect(audioCtx.destination);
        masterBus.connect(recordDest);
      }
      if (!mediaElSource) {
        mediaElSource = audioCtx.createMediaElementSource(audioEl);
        mediaElSource.connect(analyser);
        analyser.connect(masterBus);
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
    }

    // Zero-KB procedural Shorts SFX synthesizer (routed through masterBus so SFX records into WebM too!)
    function playSfx(kind) {
      if (!audioCtx || !masterBus || audioCtx.state !== 'running') return;
      const now = audioCtx.currentTime;
      const gain = audioCtx.createGain();
      gain.connect(masterBus);

      if (kind === 'pop') {
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(780, now + 0.08);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (kind === 'shock') {
        // Dramatic anime shock ding + downward sweep
        const osc = audioCtx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1180, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.26);
        gain.gain.setValueAtTime(0.26, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.36);
      } else if (kind === 'bloop') {
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.12);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.16);
      } else if (kind === 'chime') {
        // Upbeat major triad sparkle chime!
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = 'triangle';
          const st = now + idx * 0.055;
          osc.frequency.setValueAtTime(freq, st);
          g.gain.setValueAtTime(0.16, st);
          g.gain.exponentialRampToValueAtTime(0.001, st + 0.32);
          osc.connect(g);
          g.connect(masterBus);
          osc.start(st);
          osc.stop(st + 0.34);
        });
      }
    }

    let firedSfx = new Set();
    let prevAudioT = 0;

    async function toggleAudioPlay() {
      ensureAudioGraph();
      if (audioEl.paused) {
        try {
          firedSfx.clear();
          audioEl.currentTime = 0;
          await audioEl.play();
          onAudioStatus?.('🔊 POC-3 대사 + 립싱크 + SFX 재생 중');
          onAudioPlayState?.(true);
          return true;
        } catch (err) {
          onAudioStatus?.(`재생 오류: ${err.message}`);
          return false;
        }
      } else {
        audioEl.pause();
        onAudioStatus?.('⏸ 일시정지됨 (소리 켜고 립싱크 시작 클릭)');
        onAudioPlayState?.(false);
        return false;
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
        let acc = 0;
        let cnt = 0;
        for (let i = i0; i <= i1; i++) {
          acc += freqData[i] / 255;
          cnt++;
        }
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
      // Sharp winner-take-most + sum-normalized cap so additive VRM vowel morphs NEVER push past the chin
      const rawWeights = {};
      let rawSum = 0;
      for (const k of keys) {
        const w = Math.pow(targets[k] / maxVal, 2.4);
        rawWeights[k] = w;
        rawSum += w;
      }
      const maxMouthBudget = 0.68 * gate;
      const normScale = rawSum > 0.001 ? maxMouthBudget / rawSum : 0;
      const lerpAlpha = Math.min(1, dt * 22);
      for (const k of keys) {
        const targetW = rawWeights[k] * normScale;
        smoothedVowels[k] += (targetW - smoothedVowels[k]) * lerpAlpha;
      }
    }

    // ------------------------------------------------------------------
    // 5. Load VRM 1.0 Heroine (Lip-Sync + Expressions) & RobotExpressive Sidekick
    // ------------------------------------------------------------------
    const gltfLoader = new GLTFLoader();
    gltfLoader.register((parser) => new VRMLoaderPlugin(parser));

    let activeVrm = null;
    let vrmFaceSplit = null; // Separate Fcl_EYE_* / Fcl_BRW_* channels so emotions NEVER open the mouth!
    let robotActor = null;
    let isDisposed = false;

    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0.2, 1.4, 2.5);
    scene.add(lookAtTarget);

    function applyGoldenHourVrmGrade(root) {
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
            mat.color.setHSL(hsl.h, hsl.s * 0.80, hsl.l * 0.93);
            mat.color.multiply(warmTint);
          }
          if (mat.shadeColorFactor?.isColor) mat.shadeColorFactor.lerp(warmShade, 0.55);
          if (mat.parametricRimColorFactor?.isColor) mat.parametricRimColorFactor.lerp(warmRim, 0.6);
          if (mat.emissive?.isColor) mat.emissive.multiplyScalar(0.35);
          mat.needsUpdate = true;
        });
      });
    }

    function loadVrmFromUrl(url, label = 'VRM 1.0') {
      onStatus?.(`VRM 로딩 중: ${label}...`);
      gltfLoader.load(url, (gltf) => {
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

        vrm.scene.position.set(-0.36, FLOOR_Y, 0.05);
        vrm.scene.rotation.y = 0.22;
        applyGoldenHourVrmGrade(vrm.scene);
        vrm.scene.traverse((obj) => { obj.frustumCulled = false; });
        if (vrm.lookAt) vrm.lookAt.target = lookAtTarget;

        // Critical VRM/VRoid fix: VRoid presets (happy/surprised/angry/sad) bind Fcl_ALL_* which
        // forces the mouth permanently open! Extract separate Fcl_EYE_* & Fcl_BRW_* morph targets
        // so eyes/brows stay 100% expressive while the mouth is controlled EXCLUSIVELY by lip-sync!
        const split = { happy: [], angry: [], surprised: [], sad: [] };
        const mapPatterns = {
          happy: ['Fcl_BRW_Joy', 'Fcl_EYE_Joy'],
          angry: ['Fcl_BRW_Angry', 'Fcl_EYE_Angry'],
          surprised: ['Fcl_BRW_Surprised', 'Fcl_EYE_Surprised', 'Fcl_EYE_Spread'],
          sad: ['Fcl_BRW_Sorrow', 'Fcl_EYE_Sorrow'],
        };
        vrm.scene.traverse((obj) => {
          if (!obj.isMesh || !obj.morphTargetDictionary || !obj.morphTargetInfluences) return;
          for (const [mName, idx] of Object.entries(obj.morphTargetDictionary)) {
            for (const [emo, patterns] of Object.entries(mapPatterns)) {
              if (patterns.some((p) => mName.endsWith(p))) {
                split[emo].push({
                  mesh: obj,
                  idx,
                  isEye: mName.includes('_EYE_'),
                  weight: mName.endsWith('Fcl_EYE_Spread') ? 0.45 : 1.0,
                });
              }
            }
          }
        });
        const hasSplit = Object.values(split).some((arr) => arr.length > 0);
        vrmFaceSplit = hasSplit ? split : null;

        const em = vrm.expressionManager;
        if (em) {
          for (const preset of ['happy', 'angry', 'sad', 'surprised', 'relaxed']) {
            const expr = em.getExpression?.(preset);
            if (expr) expr.overrideMouth = 'none';
          }
        }

        scene.add(vrm.scene);
        activeVrm = vrm;
        onStatus?.(`POC-3 v4 준비 완료: ${label} (소리 버튼 클릭!)`);
      });
    }

    loadVrmFromUrl('./assets/models/vrm-hero.vrm', 'VRM1_Constraint_Twist_Sample.vrm');

    // Load RobotExpressive sidekick
    const robotLoader = new GLTFLoader();
    robotLoader.load('./assets/models/RobotExpressive.glb', (gltf) => {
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
      root.scale.setScalar(size.y > 0.001 ? 1.36 / size.y : 1);

      const container = new THREE.Group();
      container.position.set(0.48, FLOOR_Y, -0.06);
      container.rotation.y = -0.35;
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

      robotActor = { container, root, mixer, actions, faceMesh };
    });

    function blendRobot(clipA, clipB, localT, switchAt, fadeSec = 0.25, timeScale = 1.1) {
      if (!robotActor) return;
      const wB = fadeSec > 0 ? clamp01((localT - switchAt) / fadeSec) : (localT >= switchAt ? 1 : 0);
      const wA = 1 - wB;
      for (const [name, act] of Object.entries(robotActor.actions)) {
        if (name === clipA && name === clipB) act.setEffectiveWeight(1);
        else if (name === clipA) act.setEffectiveWeight(wA);
        else if (name === clipB) act.setEffectiveWeight(wB);
        else act.setEffectiveWeight(0);
      }
      robotActor.mixer.setTime(localT * timeScale);
    }

    function setRobotFace(exprs) {
      if (!robotActor?.faceMesh) return;
      const dict = robotActor.faceMesh.morphTargetDictionary;
      const infl = robotActor.faceMesh.morphTargetInfluences;
      for (const k of Object.keys(dict)) infl[dict[k]] = exprs[k] || 0;
    }

    function setBone(name, rx = 0, ry = 0, rz = 0) {
      const b = activeVrm?.humanoid?.getNormalizedBoneNode(name);
      if (b) b.rotation.set(rx, ry, rz);
    }

    function setCameraFov(fov) {
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
        layoutCameraAttachments();
      }
    }

    // Apply deterministic zero-GUI SHOT_GRAMMAR camera preset
    function applyShotGrammar(code, u, extra = {}) {
      const g = SHOT_GRAMMAR[code] || SHOT_GRAMMAR.WS;
      const fov = extra.fovOverride ?? g.fov;
      const yaw = THREE.MathUtils.degToRad(lerp(g.yawRange[0], g.yawRange[1], u));
      const rad = g.dist + g.dollyDelta * u;
      const shakeX = extra.shakeX || 0;
      const shakeY = extra.shakeY || 0;
      setCameraFov(fov);
      camera.position.set(
        g.lookX + Math.sin(yaw) * rad + shakeX,
        g.camY + shakeY,
        Math.cos(yaw) * rad
      );
      camera.lookAt(g.lookX, g.lookY, 0.02);
      camera.rotation.z = extra.roll || 0;
      return g;
    }

    // ------------------------------------------------------------------
    // 5.5 POC-5 Interactive Ghost Overlay HUD (Mounted inside #phone-frame)
    // ------------------------------------------------------------------
    let lockedCutIdx = -1; // -1 = auto timeline, 0..3 = locked to storyboard cut
    let ghostOpacity = 0.42;
    let lastHudCutIdx = -1;
    let isRecordingHidden = false;

    const phoneFrameEl = document.getElementById('phone-frame');
    const ghostImgEl = document.createElement('img');
    ghostImgEl.alt = 'Storyboard Ghost Overlay';
    ghostImgEl.src = STORYBOARD_CUTS[0].sbUrl;
    Object.assign(ghostImgEl.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      pointerEvents: 'none',
      opacity: String(ghostOpacity),
      zIndex: '4',
      transition: 'opacity 120ms ease',
    });

    const hudEl = document.createElement('div');
    Object.assign(hudEl.style, {
      position: 'absolute',
      top: '8px',
      left: '8px',
      right: '8px',
      zIndex: '12',
      display: 'flex',
      flexDirection: 'column',
      gap: '5px',
      padding: '7px 8px',
      borderRadius: '10px',
      background: 'rgba(10, 14, 24, 0.74)',
      backdropFilter: 'blur(6px)',
      border: '1px solid rgba(255,255,255,0.16)',
      color: '#f8fafc',
      fontFamily: '"Pretendard", system-ui, sans-serif',
      fontSize: '11px',
    });

    const btnRowEl = document.createElement('div');
    Object.assign(btnRowEl.style, { display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' });
    const cutButtons = [];

    function makeHudBtn(label, onClick) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      Object.assign(b.style, {
        padding: '3px 7px',
        borderRadius: '6px',
        border: '1px solid rgba(255,255,255,0.22)',
        background: 'rgba(255,255,255,0.08)',
        color: '#f8fafc',
        fontSize: '11px',
        fontWeight: '600',
        cursor: 'pointer',
      });
      b.addEventListener('click', onClick);
      return b;
    }

    function refreshHudStyles() {
      cutButtons.forEach(({ idx, btn }) => {
        const active = lockedCutIdx === idx;
        btn.style.background = active ? '#ec4899' : 'rgba(255,255,255,0.08)';
        btn.style.borderColor = active ? '#f472b6' : 'rgba(255,255,255,0.22)';
      });
    }

    const autoBtn = makeHudBtn('▶ 자동', () => { lockedCutIdx = -1; refreshHudStyles(); });
    cutButtons.push({ idx: -1, btn: autoBtn });
    btnRowEl.appendChild(autoBtn);

    STORYBOARD_CUTS.forEach((c, idx) => {
      const b = makeHudBtn(`C${idx + 1} ${c.code}`, () => { lockedCutIdx = idx; refreshHudStyles(); });
      cutButtons.push({ idx, btn: b });
      btnRowEl.appendChild(b);
    });

    const sliderRowEl = document.createElement('div');
    Object.assign(sliderRowEl.style, { display: 'flex', alignItems: 'center', gap: '6px' });
    const ghostLabelEl = document.createElement('span');
    ghostLabelEl.textContent = 'Ghost 42%';
    ghostLabelEl.style.minWidth = '62px';
    ghostLabelEl.style.fontWeight = '600';

    const ghostSliderEl = document.createElement('input');
    ghostSliderEl.type = 'range';
    ghostSliderEl.min = '0';
    ghostSliderEl.max = '100';
    ghostSliderEl.value = '42';
    ghostSliderEl.style.flex = '1';
    ghostSliderEl.style.accentColor = '#ec4899';
    ghostSliderEl.addEventListener('input', () => {
      ghostOpacity = Number(ghostSliderEl.value) / 100;
      ghostImgEl.style.opacity = isRecordingHidden ? '0' : String(ghostOpacity);
      ghostLabelEl.textContent = `Ghost ${ghostSliderEl.value}%`;
    });

    const cycleGhostBtn = makeHudBtn('전환', () => {
      const cur = Math.round(ghostOpacity * 100);
      const next = cur === 0 ? 42 : cur < 90 ? 100 : 0;
      ghostSliderEl.value = String(next);
      ghostOpacity = next / 100;
      ghostImgEl.style.opacity = isRecordingHidden ? '0' : String(ghostOpacity);
      ghostLabelEl.textContent = `Ghost ${next}%`;
    });

    sliderRowEl.appendChild(ghostLabelEl);
    sliderRowEl.appendChild(ghostSliderEl);
    sliderRowEl.appendChild(cycleGhostBtn);

    const specReadoutEl = document.createElement('div');
    Object.assign(specReadoutEl.style, { fontSize: '10px', color: '#cbd5e1', letterSpacing: '0.01em' });
    specReadoutEl.textContent = 'C1 · SHOT_GRAMMAR.WS (와이드 2샷) · fov 40° · dist 4.35m · camY 1.24m';

    hudEl.appendChild(btnRowEl);
    hudEl.appendChild(sliderRowEl);
    hudEl.appendChild(specReadoutEl);
    refreshHudStyles();

    if (phoneFrameEl) {
      phoneFrameEl.appendChild(ghostImgEl);
      phoneFrameEl.appendChild(hudEl);
    }

    // ------------------------------------------------------------------
    // 6. 14.9-Second Full Shorts Skit + POC-5 Zero-GUI Shot Grammar
    // ------------------------------------------------------------------
    return {
      scene,
      camera,
      supportsAudioLipsync: true,
      loadCustomVrm(blobUrl, filename) {
        loadVrmFromUrl(blobUrl, filename);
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
        lockedCutIdx = -1;
        refreshHudStyles();
        ensureAudioGraph();
        if (audioCtx && audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }
        firedSfx.clear();
        prevAudioT = 0;
        audioEl.loop = false;
        audioEl.currentTime = 0;
        try {
          await audioEl.play();
          onAudioStatus?.('🔴 오디오+SFX 포함 1루프 녹화 중...');
          onAudioPlayState?.(true);
        } catch (err) {
          onAudioStatus?.(`녹화 오디오 시작 오류: ${err.message}`);
        }
      },
      onRecordingStop() {
        isRecordingHidden = false;
        ghostImgEl.style.opacity = String(ghostOpacity);
        hudEl.style.display = 'flex';
        audioEl.loop = true;
        audioEl.pause();
        onAudioPlayState?.(false);
      },
      resetSampleAudio() {
        audioEl.src = VOICE_AUDIO_URL;
        audioEl.currentTime = 0;
        firedSfx.clear();
        toggleAudioPlay();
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
        // Lock timeline to audioEl.currentTime when playing, OR to selected Storyboard Cut when inspecting Ghost Overlay
        const activeT = lockedCutIdx >= 0
          ? STORYBOARD_CUTS[lockedCutIdx].sampleT
          : (!audioEl.paused ? audioEl.currentTime : t);

        // Reset SFX triggers on loop wrap
        if (activeT < prevAudioT - 1.0) firedSfx.clear();
        prevAudioT = activeT;

        if (!audioEl.paused && lockedCutIdx < 0) {
          for (const cue of SFX_CUES) {
            if (!firedSfx.has(cue.id) && activeT >= cue.at && activeT < cue.at + 0.35) {
              firedSfx.add(cue.id);
              playSfx(cue.kind);
            }
          }
        }

        analyzeSpeech(dt);
        const speakBoost = Math.min(1, smoothedRms * 5.8);

        // Update audio-synced character-by-character caption overlay
        const activeCap = CAPTIONS.find((c) => activeT >= c.start && activeT < c.end) || CAPTIONS[CAPTIONS.length - 1];
        drawCaption(activeCap, activeT);

        // Drift sunset dust
        const pos = pGeo.attributes.position;
        for (let i = 0; i < particleCount; i++) {
          let px = pos.getX(i) + dt * (0.06 + (i % 3) * 0.02);
          let py = pos.getY(i) + Math.sin(activeT * 1.1 + pPhases[i]) * dt * 0.04;
          if (px > 2.0) px = -2.0;
          if (py > 3.0) py = 0.3;
          pos.setXY(i, px, py);
        }
        pos.needsUpdate = true;

        // Default VRM emotions
        let exprHappy = 0;
        let exprAngry = 0;
        let exprSurprised = 0;
        let exprSad = 0;
        let headNodAmp = 0.05;
        let armPose = 'relaxed';

        setRobotFace({});

        // Determine active storyboard cut (0..3) and update Ghost Overlay image + SHOT_GRAMMAR readout
        const sbCutIdx = lockedCutIdx >= 0
          ? lockedCutIdx
          : (activeT < 2.85 ? 0 : activeT < 6.10 ? 1 : activeT < 10.10 ? 2 : 3);
        if (sbCutIdx !== lastHudCutIdx) {
          lastHudCutIdx = sbCutIdx;
          const sb = STORYBOARD_CUTS[sbCutIdx];
          const g = SHOT_GRAMMAR[sb.code];
          ghostImgEl.src = sb.sbUrl;
          specReadoutEl.textContent = `C${sbCutIdx + 1} · SHOT_GRAMMAR.${g.code} (${g.label}) · fov ${g.fov}° · dist ${g.dist}m · camY ${g.camY}m`;
        }

        // ============================================================
        // CUT 1 (0.00s – 2.85s): SHOT_GRAMMAR.WS — Wide Establishing Two-Shot
        // ============================================================
        if (sbCutIdx === 0) {
          const lt = activeT;
          const u = lockedCutIdx >= 0 ? 0.45 : easeInOutCubic(lt / 2.85);
          exprHappy = 0.65;
          armPose = 'confident';
          blendRobot('Wave', 'Idle', lt, 1.8, 0.3, 1.05);
          applyShotGrammar('WS', u);
        }

        // ============================================================
        // CUT 2 (2.85s – 6.10s): SHOT_GRAMMAR.MS — Medium Emphatic Two-Shot
        // ============================================================
        else if (sbCutIdx === 1) {
          const lt = activeT - 2.85;
          const u = lockedCutIdx >= 0 ? 0.45 : easeInOutCubic(lt / 3.25);
          exprAngry = 0.72;
          headNodAmp = 0.085;
          armPose = 'emphatic';
          setRobotFace({ Surprised: lt > 1.0 ? 0.85 : 0.4 });
          blendRobot('No', 'Idle', lt, 2.0, 0.3, 1.15);
          applyShotGrammar('MS', u);
        }

        // ============================================================
        // CUT 3 (6.10s – 10.10s): SHOT_GRAMMAR.CU — Heroine Close-Up Zoom-Punch
        // ============================================================
        else if (sbCutIdx === 2) {
          const lt = activeT - 6.10;
          const u = lockedCutIdx >= 0 ? 0.50 : easeInOutCubic(lt / 4.0);
          exprSurprised = 0.92;
          headNodAmp = 0.07;
          armPose = 'shocked';
          setRobotFace({ Surprised: 1 });
          blendRobot('Jump', 'Idle', lt, 1.4, 0.25, 1.1);

          const punch = lockedCutIdx >= 0 ? 1 : easeOutBack(lt / 0.28);
          const shake = lockedCutIdx < 0 && lt < 0.32 ? Math.sin(lt * 72) * (1 - lt / 0.32) * 0.03 : 0;
          applyShotGrammar('CU', u, {
            fovOverride: lerp(35, SHOT_GRAMMAR.CU.fov, punch),
            shakeX: shake,
            shakeY: shake * 0.5,
            roll: lockedCutIdx >= 0 ? 0 : -0.018 + shake * 0.25,
          });
        }

        // ============================================================
        // CUT 4 (10.10s – 14.90s): SHOT_GRAMMAR.LOW — Dynamic Low-Angle Finale
        // ============================================================
        else {
          const lt = activeT - 10.10;
          const u = lockedCutIdx >= 0 ? 0.50 : easeInOutCubic(lt / 4.8);
          if (activeT < 12.80 && lockedCutIdx < 0) {
            exprSad = lt < 1.1 ? 0.55 : 0.1;
            exprHappy = lt >= 1.1 ? 0.72 : 0.2;
            armPose = 'pleading';
            blendRobot('Yes', 'Yes', lt, 0, 0, 1.25);
          } else {
            exprHappy = 0.95;
            armPose = 'cheer';
            blendRobot('Dance', 'ThumbsUp', Math.max(0, activeT - 12.80), 1.05, 0.25, 1.2);
          }
          applyShotGrammar('LOW', u);
        }

        // Y-axis Billboard: vending machine gently faces camera horizontally while planted on Y = 0!
        const dx = camera.position.x - vendingBillboard.position.x;
        const dz = camera.position.z - vendingBillboard.position.z;
        vendingBillboard.rotation.y = Math.atan2(dx, dz);

        // Animate VRM heroine (speech-reactive posture + 5-vowel lip-sync + expressions)
        if (activeVrm) {
          lookAtTarget.position.set(
            camera.position.x * 0.45,
            1.38 + Math.sin(activeT * 1.2) * 0.04,
            2.2
          );

          setBone('spine', 0.02 + Math.sin(activeT * 1.6) * 0.018, 0, Math.sin(activeT * 1.1) * 0.018);
          setBone(
            'head',
            -0.02 + Math.sin(activeT * 8.5) * headNodAmp * (0.25 + speakBoost),
            Math.sin(activeT * 1.3) * 0.05,
            Math.sin(activeT * 2.4) * 0.045 + Math.cos(activeT * 5.6) * 0.035 * speakBoost
          );

          if (armPose === 'confident') {
            setBone('leftUpperArm', -0.05, 0, -1.12);
            setBone('rightUpperArm', -0.18, 0, 1.05 - speakBoost * 0.15);
            setBone('rightLowerArm', 0, -0.55 - speakBoost * 0.2, 0);
            setBone('leftLowerArm', 0, 0.25, 0);
          } else if (armPose === 'emphatic') {
            setBone('leftUpperArm', -0.25, 0, -0.95);
            setBone('rightUpperArm', -0.35 - speakBoost * 0.2, 0, 0.85);
            setBone('leftLowerArm', 0, 0.65, 0);
            setBone('rightLowerArm', 0, -0.75, 0);
          } else if (armPose === 'shocked') {
            setBone('leftUpperArm', -0.45, 0, -0.78);
            setBone('rightUpperArm', -0.45, 0, 0.78);
            setBone('leftLowerArm', 0, 1.05, 0);
            setBone('rightLowerArm', 0, -1.05, 0);
          } else if (armPose === 'pleading') {
            setBone('leftUpperArm', -0.32, 0, -0.92);
            setBone('rightUpperArm', -0.32, 0, 0.92);
            setBone('leftLowerArm', 0, 0.85, 0);
            setBone('rightLowerArm', 0, -0.85, 0);
          } else if (armPose === 'cheer') {
            setBone('leftUpperArm', -0.3, 0, -0.35 + Math.sin(activeT * 9) * 0.12);
            setBone('rightUpperArm', -0.3, 0, 0.35 - Math.sin(activeT * 9) * 0.12);
            setBone('leftLowerArm', 0, 0.35, 0);
            setBone('rightLowerArm', 0, -0.35, 0);
          }

          const blinkPhase = activeT % 3.1;
          const blink = blinkPhase > 2.96 ? Math.sin(((blinkPhase - 2.96) / 0.14) * Math.PI) : 0;

          const em = activeVrm.expressionManager;
          if (em) {
            // Total active vowel openness (capped <= 0.72) so mouth opens naturally and closes 100% cleanly on silence
            const totalVowel = smoothedVowels.aa + smoothedVowels.ih + smoothedVowels.ou + smoothedVowels.ee + smoothedVowels.oh;
            const vowelScale = totalVowel > 0.72 ? 0.72 / totalVowel : 1.0;

            if (vrmFaceSplit) {
              // Zero out Fcl_ALL_* presets so they NEVER force the mouth open when silent or speaking!
              em.setValue('happy', 0);
              em.setValue('angry', 0);
              em.setValue('surprised', 0);
              em.setValue('sad', 0);
            } else {
              // Fallback for non-VRoid custom VRMs without separate Fcl_EYE_*/Fcl_BRW_* targets
              const mouthOpenRatio = Math.min(1, totalVowel / 0.55);
              em.setValue('happy', Math.min(0.35, exprHappy) * (1 - mouthOpenRatio * 0.7));
              em.setValue('angry', Math.min(0.45, exprAngry) * (1 - mouthOpenRatio * 0.4));
              em.setValue('surprised', Math.min(0.25, exprSurprised) * (1 - mouthOpenRatio * 0.9));
              em.setValue('sad', Math.min(0.35, exprSad) * (1 - mouthOpenRatio * 0.6));
            }

            em.setValue('aa', smoothedVowels.aa * vowelScale);
            em.setValue('ih', smoothedVowels.ih * vowelScale);
            em.setValue('ou', smoothedVowels.ou * vowelScale);
            em.setValue('ee', smoothedVowels.ee * vowelScale);
            em.setValue('oh', smoothedVowels.oh * vowelScale);
            em.setValue('blink', blink);
          }

          activeVrm.update(dt);

          // Apply eye & eyebrow emotion morphs AFTER vrm.update(dt) — zero mouth interference!
          if (vrmFaceSplit) {
            const emoValues = {
              happy: exprHappy,
              angry: exprAngry,
              surprised: exprSurprised,
              sad: exprSad,
            };
            for (const [emo, targets] of Object.entries(vrmFaceSplit)) {
              const baseVal = emoValues[emo] || 0;
              for (const t of targets) {
                // Eyes yield cleanly to blink; brows stay 100% expressive
                const v = baseVal * t.weight * (t.isEye ? (1 - blink) : 1);
                t.mesh.morphTargetInfluences[t.idx] = v;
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
        hudEl.remove();
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
        if (audioCtx && audioCtx.state !== 'closed') {
          audioCtx.close().catch(() => {});
        }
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
