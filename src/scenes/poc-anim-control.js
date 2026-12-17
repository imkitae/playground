import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const SKY_HORIZON_URL = './assets/poc/poc-sky-horizon.webp';
const VENDING_BILLBOARD_URL = './assets/poc/poc-prop-vending.webp';
const FLOOR_Y = 0;

// Official Pixiv Mixamo -> VRM 1.0 Humanoid Bone Map (colon-stripped keys for safe GLTFLoader matching)
const MIXAMO_TO_VRM = {
  mixamorigHips: 'hips',
  mixamorigSpine: 'spine',
  mixamorigSpine1: 'chest',
  mixamorigSpine2: 'upperChest',
  mixamorigNeck: 'neck',
  mixamorigHead: 'head',
  mixamorigLeftShoulder: 'leftShoulder',
  mixamorigLeftArm: 'leftUpperArm',
  mixamorigLeftForeArm: 'leftLowerArm',
  mixamorigLeftHand: 'leftHand',
  mixamorigRightShoulder: 'rightShoulder',
  mixamorigRightArm: 'rightUpperArm',
  mixamorigRightForeArm: 'rightLowerArm',
  mixamorigRightHand: 'rightHand',
  mixamorigLeftUpLeg: 'leftUpperLeg',
  mixamorigLeftLeg: 'leftLowerLeg',
  mixamorigLeftFoot: 'leftFoot',
  mixamorigLeftToeBase: 'leftToes',
  mixamorigRightUpLeg: 'rightUpperLeg',
  mixamorigRightLeg: 'rightLowerLeg',
  mixamorigRightFoot: 'rightFoot',
  mixamorigRightToeBase: 'rightToes',
};

const MOCAP_CLIPS = [
  { id: 'idle', label: '대기' },
  { id: 'walk', label: '걷기' },
  { id: 'run', label: '달리기' },
  { id: 'agree', label: '끄덕' },
  { id: 'headShake', label: '도리도리' },
  { id: 'sad_pose', label: '시무룩' },
  { id: 'sneak_pose', label: '살금' },
];

const CODE_POSES = [
  { id: 'talk', label: '대화', emo: 'happy' },
  { id: 'point', label: '삿대질', emo: 'angry' },
  { id: 'shock', label: '충격', emo: 'surprised' },
  { id: 'shrug', label: '으쓱', emo: 'sad' },
  { id: 'cheer', label: '만세점프', emo: 'happy' },
  { id: 'walk_code', label: '코드걷기', emo: 'happy' },
];

const HYBRID_PRESETS = [
  { id: 'walk_wave', label: '모캡걷기+손인사', base: 'walk', overlay: 'wave', emo: 'happy' },
  { id: 'idle_point', label: '모캡대기+삿대질', base: 'idle', overlay: 'point', emo: 'angry' },
  { id: 'agree_cheer', label: '모캡끄덕+양손만세', base: 'agree', overlay: 'cheer', emo: 'happy' },
];

// Declarative 12s sequence proving zero-GUI JSON timeline chaining: Mocap -> Code -> Hybrid -> Code
const AUTO_SEQUENCE = [
  { start: 0.0, end: 2.4, mode: 'mocap', action: 'idle', emo: 'happy', desc: '모캡(idle) 대기 + 시선 추적' },
  { start: 2.4, end: 4.8, mode: 'code', action: 'point', emo: 'angry', desc: '코드(point) 삿대질 + 검지 펼침' },
  { start: 4.8, end: 7.0, mode: 'code', action: 'shock', emo: 'surprised', desc: '코드(shock) 뒤로 움찔 + 양손 볼' },
  { start: 7.0, end: 9.6, mode: 'hybrid', action: 'walk_wave', emo: 'happy', desc: '하이브리드(모캡 walk + 코드 손인사)' },
  { start: 9.6, end: 12.0, mode: 'code', action: 'cheer', emo: 'happy', desc: '코드(cheer) 리듬 점프 + 양팔 만세' },
];

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const stripColon = (s) => String(s || '').replace(/:/g, '');

export default {
  id: 'poc-anim-control',
  title: 'POC-6. VRM 애니메이션 컨트롤 (모캡 vs 코드 vs 하이브리드)',
  subtitle: 'Mixamo→VRM 1.0 실시간 리타겟팅·크로스페이드 vs 코드 프로시저럴 포즈·손가락 제어 vs 하이브리드 레이어링 비교 검증',
  duration: 12.0,
  tags: ['poc-6', 'retargeting', 'procedural', 'hybrid', 'vrm-1.0'],
  accent: '#06b6d4',

  create({ THREE, width, height, onStatus }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#c9886e');
    scene.fog = new THREE.FogExp2('#df9c76', 0.042);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 80);
    camera.position.set(0, 1.24, 3.65);
    camera.lookAt(0, 0.96, 0);
    scene.add(camera);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // ------------------------------------------------------------------
    // 1. Proven Golden-Hour Rooftop Stage (3D Floor + Far 2D Sky + Billboard)
    // ------------------------------------------------------------------
    scene.add(new THREE.HemisphereLight('#ffd8b5', '#6e4e5c', 1.15));

    const keyLight = new THREE.DirectionalLight('#ffbe86', 1.12);
    keyLight.position.set(2.2, 3.4, 3.0);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#ffe1c8', 0.65);
    fillLight.position.set(-1.5, 1.6, 4.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#ff8440', 1.48);
    rimLight.position.set(-0.6, 2.6, -3.2);
    scene.add(rimLight);

    const texLoader = new THREE.TextureLoader();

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

    // Tiled rooftop floor (Y = 0) with clear grid lines to verify foot grounding!
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = 256;
    tileCanvas.height = 256;
    const tctx = tileCanvas.getContext('2d');
    tctx.fillStyle = '#a48377';
    tctx.fillRect(0, 0, 256, 256);
    tctx.strokeStyle = 'rgba(68, 46, 48, 0.32)';
    tctx.lineWidth = 4;
    tctx.strokeRect(2, 2, 252, 252);
    tctx.strokeStyle = 'rgba(255, 212, 175, 0.16)';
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
    const addBox = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y + h / 2, z);
      scene.add(m);
    };
    addBox(11.0, 0.68, 0.34, 0, FLOOR_Y, -2.3, wallMat);
    addBox(11.1, 0.08, 0.42, 0, FLOOR_Y + 0.68, -2.3, wallCapMat);
    addBox(10.8, 0.035, 0.035, 0, FLOOR_Y + 1.12, -2.3, railMat);
    addBox(10.8, 0.025, 0.025, 0, FLOOR_Y + 0.92, -2.3, railMat);
    for (let x = -4.8; x <= 4.8; x += 1.2) addBox(0.035, 0.44, 0.035, x, FLOOR_Y + 0.72, -2.3, railMat);

    // 2D Billboard Vending Machine (grounded at Y=0)
    const vendingTex = track(texLoader.load(VENDING_BILLBOARD_URL));
    vendingTex.colorSpace = THREE.SRGBColorSpace;
    const vendingH = 1.88;
    const vendingGeo = track(new THREE.PlaneGeometry(vendingH * (768 / 1024), vendingH));
    vendingGeo.translate(0, vendingH / 2, 0);
    const vendingBillboard = new THREE.Mesh(
      vendingGeo,
      track(new THREE.MeshBasicMaterial({ map: vendingTex, color: '#f2d8c5', transparent: true, alphaTest: 0.08, side: THREE.DoubleSide }))
    );
    vendingBillboard.position.set(-1.35, FLOOR_Y, -1.45);
    scene.add(vendingBillboard);

    // Grounded contact shadow right under VRM feet (Y = 0.006)
    const sCanvas = document.createElement('canvas');
    sCanvas.width = 128; sCanvas.height = 128;
    const sctx = sCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 56);
    sg.addColorStop(0, 'rgba(42, 22, 24, 0.62)');
    sg.addColorStop(0.55, 'rgba(48, 26, 28, 0.25)');
    sg.addColorStop(1, 'rgba(48, 26, 28, 0.0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
    const heroShadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.95, 0.95)),
      track(new THREE.MeshBasicMaterial({ map: track(new THREE.CanvasTexture(sCanvas)), transparent: true, depthWrite: false }))
    );
    heroShadow.rotation.x = -Math.PI / 2;
    heroShadow.position.set(0, FLOOR_Y + 0.006, 0);
    scene.add(heroShadow);

    // ------------------------------------------------------------------
    // 2. Mixamo GLB -> VRM 1.0 Retargeting Engine
    // ------------------------------------------------------------------
    let activeVrm = null;
    let vrmFaceSplit = null;
    let vrmMixer = null;
    let vrmRestHipsY = 0.92;
    let mixamoGltf = null;
    const retargetedActions = {};
    let currentMocapName = null;
    let isDisposed = false;

    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0, 1.4, 3.0);
    scene.add(lookAtTarget);

    function retargetMixamoClipToVrm(clip, sourceGltf, vrm) {
      sourceGltf.scene.updateMatrixWorld(true);
      const nodeByCleanName = new Map();
      sourceGltf.scene.traverse((obj) => {
        if (obj.name) nodeByCleanName.set(stripColon(obj.name), obj);
      });

      const mixamoHipsNode = nodeByCleanName.get('mixamorigHips');
      const vrmHipsNode = vrm.humanoid?.getNormalizedBoneNode('hips');
      if (!mixamoHipsNode || !vrmHipsNode) return null;

      const mixamoHipsWorldPos = new THREE.Vector3();
      mixamoHipsNode.getWorldPosition(mixamoHipsWorldPos);
      const mixamoHipsHeight = Math.max(0.1, Math.abs(mixamoHipsWorldPos.y));
      const hipsScale = vrmRestHipsY / mixamoHipsHeight;
      const isVrm0 = vrm.meta?.metaVersion === '0';

      const tracks = [];
      const restRotInv = new THREE.Quaternion();
      const parentRestWorldRot = new THREE.Quaternion();
      const q = new THREE.Quaternion();

      for (const tr of clip.tracks) {
        const dotIdx = tr.name.lastIndexOf('.');
        if (dotIdx < 0) continue;
        const rawNodeName = tr.name.slice(0, dotIdx);
        const prop = tr.name.slice(dotIdx + 1);
        const cleanName = stripColon(rawNodeName);
        const vrmBoneName = MIXAMO_TO_VRM[cleanName];
        if (!vrmBoneName) continue;

        const vrmNode = vrm.humanoid.getNormalizedBoneNode(vrmBoneName);
        const srcNode = nodeByCleanName.get(cleanName);
        if (!vrmNode || !srcNode || !srcNode.parent) continue;

        if (tr instanceof THREE.QuaternionKeyframeTrack && prop === 'quaternion') {
          srcNode.getWorldQuaternion(restRotInv).invert();
          srcNode.parent.getWorldQuaternion(parentRestWorldRot);
          const outValues = new Float32Array(tr.values.length);
          for (let i = 0; i < tr.values.length; i += 4) {
            q.fromArray(tr.values, i);
            q.premultiply(parentRestWorldRot).multiply(restRotInv);
            if (isVrm0) {
              q.x = -q.x;
              q.z = -q.z;
            }
            q.toArray(outValues, i);
          }
          tracks.push(new THREE.QuaternionKeyframeTrack(`${vrmNode.name}.quaternion`, tr.times, outValues));
        } else if (tr instanceof THREE.VectorKeyframeTrack && prop === 'position' && vrmBoneName === 'hips') {
          // Keep vertical bounce scaled to VRM leg length; zero horizontal drift so character stays on stage!
          const outValues = new Float32Array(tr.values.length);
          const baseX = tr.values[0];
          const baseY = tr.values[1];
          const baseZ = tr.values[2];
          for (let i = 0; i < tr.values.length; i += 3) {
            const dx = (tr.values[i] - baseX) * hipsScale * 0.25;
            const dy = vrmRestHipsY + (tr.values[i + 1] - baseY) * hipsScale;
            const dz = (tr.values[i + 2] - baseZ) * hipsScale * 0.15;
            outValues[i] = isVrm0 ? -dx : dx;
            outValues[i + 1] = Math.max(0.45, dy);
            outValues[i + 2] = isVrm0 ? -dz : dz;
          }
          tracks.push(new THREE.VectorKeyframeTrack(`${vrmNode.name}.position`, tr.times, outValues));
        }
      }

      return new THREE.AnimationClip(`vrm_${clip.name}`, clip.duration, tracks);
    }

    function buildRetargetedClipsIfReady() {
      if (!activeVrm || !mixamoGltf) return;
      vrmMixer = new THREE.AnimationMixer(activeVrm.scene);
      for (const k of Object.keys(retargetedActions)) delete retargetedActions[k];

      for (const clip of mixamoGltf.animations) {
        const retargeted = retargetMixamoClipToVrm(clip, mixamoGltf, activeVrm);
        if (retargeted) {
          const act = vrmMixer.clipAction(retargeted);
          act.enabled = true;
          retargetedActions[clip.name] = act;
        }
      }
      currentMocapName = null;
      onStatus?.(`POC-6 준비 완료: VRM + Mixamo ${Object.keys(retargetedActions).length}클립 리타겟팅 완료`);
    }

    function playMocapClip(name, fadeSec = 0.30, timeScale = 1.0) {
      if (!vrmMixer || !retargetedActions[name]) return;
      const nextAct = retargetedActions[name];
      nextAct.timeScale = timeScale;
      if (currentMocapName === name) return;

      const prevAct = currentMocapName ? retargetedActions[currentMocapName] : null;
      nextAct.reset().setEffectiveWeight(1).play();
      if (prevAct && prevAct !== nextAct) {
        prevAct.crossFadeTo(nextAct, fadeSec, true);
      }
      currentMocapName = name;
    }

    // ------------------------------------------------------------------
    // 3. Code-Driven Procedural VRM 1.0 Motion Engine (Spring-Damped + Fingers!)
    // ------------------------------------------------------------------
    const procQuatState = new Map(); // boneName -> THREE.Quaternion (smoothly slerped)
    let procHipsY = 0.92;
    let procHipsX = 0;
    const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
    const _targetQ = new THREE.Quaternion();

    const ALL_PROC_BONES = [
      'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
      'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand',
      'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
      'leftUpperLeg', 'leftLowerLeg', 'leftFoot',
      'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
      'leftThumbProximal', 'leftIndexProximal', 'leftMiddleProximal', 'leftRingProximal', 'leftLittleProximal',
      'rightThumbProximal', 'rightIndexProximal', 'rightMiddleProximal', 'rightRingProximal', 'rightLittleProximal',
    ];

    function setHandGrip(poseMap, side, style) {
      const sign = side === 'left' ? 1 : -1;
      const p = (f) => `${side}${f}Proximal`;
      if (style === 'open') {
        poseMap[p('Thumb')] = [0, 0, sign * 0.10];
        poseMap[p('Index')] = [0, 0, sign * -0.06];
        poseMap[p('Middle')] = [0, 0, sign * -0.08];
        poseMap[p('Ring')] = [0, 0, sign * -0.10];
        poseMap[p('Little')] = [0, 0, sign * -0.12];
      } else if (style === 'point') {
        poseMap[p('Thumb')] = [0, sign * 0.45, sign * 0.35];
        poseMap[p('Index')] = [0, 0, 0]; // extended straight!
        poseMap[p('Middle')] = [0, 0, sign * 1.15];
        poseMap[p('Ring')] = [0, 0, sign * 1.22];
        poseMap[p('Little')] = [0, 0, sign * 1.25];
      } else if (style === 'fist') {
        poseMap[p('Thumb')] = [0, sign * 0.55, sign * 0.45];
        poseMap[p('Index')] = [0, 0, sign * 1.18];
        poseMap[p('Middle')] = [0, 0, sign * 1.22];
        poseMap[p('Ring')] = [0, 0, sign * 1.25];
        poseMap[p('Little')] = [0, 0, sign * 1.25];
      } else {
        // relaxed natural curve
        poseMap[p('Thumb')] = [0, sign * 0.15, sign * 0.12];
        poseMap[p('Index')] = [0, 0, sign * 0.28];
        poseMap[p('Middle')] = [0, 0, sign * 0.36];
        poseMap[p('Ring')] = [0, 0, sign * 0.44];
        poseMap[p('Little')] = [0, 0, sign * 0.50];
      }
    }

    function evaluateCodePose(poseId, t) {
      const p = {};
      let hipsYOffset = 0;
      let hipsXOffset = 0;
      const breath = Math.sin(t * 2.4);

      if (poseId === 'talk') {
        hipsXOffset = Math.sin(t * 1.1) * 0.03;
        p.hips = [0, Math.sin(t * 1.1) * 0.08, Math.sin(t * 1.1) * -0.03];
        p.spine = [0.03 + breath * 0.02, Math.sin(t * 1.5) * 0.06, Math.sin(t * 1.1) * 0.04];
        p.chest = [breath * 0.02, Math.cos(t * 1.8) * 0.05, 0];
        p.head = [Math.sin(t * 5.2) * 0.06, Math.sin(t * 1.6) * 0.09, Math.cos(t * 2.3) * 0.05];
        p.leftUpperArm = [-0.20 + Math.sin(t * 3.1) * 0.12, 0.15, -1.08 + Math.cos(t * 2.4) * 0.08];
        p.leftLowerArm = [0, 0.85 + Math.sin(t * 3.1) * 0.25, 0];
        p.leftHand = [0.15, 0.2, 0.15];
        p.rightUpperArm = [-0.28 + Math.cos(t * 3.6) * 0.16, -0.18, 1.02 - Math.sin(t * 2.9) * 0.12];
        p.rightLowerArm = [0, -0.95 - Math.cos(t * 3.6) * 0.30, 0];
        p.rightHand = [0.18, -0.22, -0.18];
        setHandGrip(p, 'left', 'relaxed');
        setHandGrip(p, 'right', 'open');
      } else if (poseId === 'point') {
        // Confident decisive point: left hand on hip, right arm pointing forward with extended index finger!
        hipsXOffset = -0.04;
        p.hips = [0.04, -0.18, 0.05];
        p.spine = [0.09 + breath * 0.015, 0.12, -0.04];
        p.chest = [0.05, 0.10, 0];
        p.head = [-0.04 + Math.sin(t * 6.0) * 0.04, -0.08, -0.06];
        p.leftShoulder = [0, 0, 0.10];
        p.leftUpperArm = [0.12, -0.25, -0.88];
        p.leftLowerArm = [0, 1.48, 0];
        p.leftHand = [0, 0, -0.45];
        p.rightShoulder = [0, 0.18, -0.08];
        p.rightUpperArm = [-1.18 + Math.sin(t * 7.5) * 0.08, -0.12, 0.18];
        p.rightLowerArm = [0, -0.16 + Math.sin(t * 7.5) * 0.06, 0];
        p.rightHand = [-0.1, 0, 0];
        p.leftUpperLeg = [0.06, 0, 0.07];
        p.rightUpperLeg = [-0.08, 0, -0.05];
        setHandGrip(p, 'left', 'fist');
        setHandGrip(p, 'right', 'point');
      } else if (poseId === 'shock') {
        // Recoil backward, raised shoulders, both hands flying up near cheeks with wide open fingers!
        const jitter = Math.sin(t * 28) * 0.025;
        hipsYOffset = -0.04;
        p.hips = [-0.08, 0, jitter];
        p.spine = [-0.14, 0, -jitter];
        p.chest = [-0.08, 0, 0];
        p.head = [-0.08 + jitter * 1.5, Math.sin(t * 14) * 0.05, jitter * 1.2];
        p.leftShoulder = [0, 0, -0.24];
        p.rightShoulder = [0, 0, 0.24];
        p.leftUpperArm = [-0.72, 0.42, -0.62];
        p.leftLowerArm = [0, 1.58, 0];
        p.leftHand = [0.25, 0.2, -0.15];
        p.rightUpperArm = [-0.72, -0.42, 0.62];
        p.rightLowerArm = [0, -1.58, 0];
        p.rightHand = [0.25, -0.2, 0.15];
        p.leftUpperLeg = [0.18, 0, 0.06];
        p.leftLowerLeg = [-0.28, 0, 0];
        p.rightUpperLeg = [0.18, 0, -0.06];
        p.rightLowerLeg = [-0.28, 0, 0];
        setHandGrip(p, 'left', 'open');
        setHandGrip(p, 'right', 'open');
      } else if (poseId === 'shrug') {
        // Cute pleading shrug: raised shoulders, elbows in, palms up, head tilt!
        const bounce = Math.sin(t * 4.2);
        hipsYOffset = bounce * 0.018;
        p.spine = [0.04, 0, Math.sin(t * 2.1) * 0.06];
        p.head = [0.06, Math.sin(t * 2.1) * 0.10, 0.16 + Math.sin(t * 2.1) * 0.06];
        p.leftShoulder = [0, 0, -0.26 - bounce * 0.05];
        p.rightShoulder = [0, 0, 0.26 + bounce * 0.05];
        p.leftUpperArm = [-0.18, 0.25, -0.82];
        p.leftLowerArm = [0.35, 1.22, 0.25];
        p.leftHand = [-0.45, 0.25, 0.25];
        p.rightUpperArm = [-0.18, -0.25, 0.82];
        p.rightLowerArm = [0.35, -1.22, -0.25];
        p.rightHand = [-0.45, -0.25, -0.25];
        setHandGrip(p, 'left', 'open');
        setHandGrip(p, 'right', 'open');
      } else if (poseId === 'cheer') {
        // Energetic rhythmic jump + both arms pumping skyward!
        const hopPhase = Math.abs(Math.sin(t * 6.2));
        const pump = Math.sin(t * 12.4);
        hipsYOffset = hopPhase * 0.13 - 0.02;
        p.hips = [0.04, Math.sin(t * 3.1) * 0.10, 0];
        p.spine = [-0.06, 0, Math.sin(t * 6.2) * 0.05];
        p.head = [-0.08, 0, Math.sin(t * 6.2) * 0.08];
        p.leftUpperArm = [-0.35, 0.1, -0.22 + pump * 0.16];
        p.leftLowerArm = [0, 0.28 + pump * 0.12, 0];
        p.rightUpperArm = [-0.35, -0.1, 0.22 - pump * 0.16];
        p.rightLowerArm = [0, -0.28 - pump * 0.12, 0];
        p.leftUpperLeg = [hopPhase * 0.25, 0, 0.05];
        p.leftLowerLeg = [-hopPhase * 0.45, 0, 0];
        p.rightUpperLeg = [hopPhase * 0.25, 0, -0.05];
        p.rightLowerLeg = [-hopPhase * 0.45, 0, 0];
        setHandGrip(p, 'left', 'open');
        setHandGrip(p, 'right', 'open');
      } else if (poseId === 'walk_code') {
        // Pure procedural 2-legged walk cycle to directly compare against Mixamo mocap walk!
        const w = t * 6.4;
        const s = Math.sin(w);
        const c = Math.cos(w);
        hipsYOffset = -Math.abs(s) * 0.045 + 0.015;
        hipsXOffset = c * 0.025;
        p.hips = [0.04, s * 0.10, c * 0.04];
        p.spine = [0.05, -s * 0.12, -c * 0.03];
        p.head = [-0.03, s * 0.04, 0];
        // Legs: opposite swing + knee bend on swing-through
        p.leftUpperLeg = [s * 0.52, 0, 0.02];
        p.leftLowerLeg = [-Math.max(0, -c) * 0.82 - 0.06, 0, 0];
        p.leftFoot = [Math.max(0, c) * 0.24, 0, 0];
        p.rightUpperLeg = [-s * 0.52, 0, -0.02];
        p.rightLowerLeg = [-Math.max(0, c) * 0.82 - 0.06, 0, 0];
        p.rightFoot = [Math.max(0, -c) * 0.24, 0, 0];
        // Opposite arm swing
        p.leftUpperArm = [-s * 0.42, 0, -1.24];
        p.leftLowerArm = [0, 0.25 + Math.max(0, s) * 0.35, 0];
        p.rightUpperArm = [s * 0.42, 0, 1.24];
        p.rightLowerArm = [0, -0.25 - Math.max(0, -s) * 0.35, 0];
        setHandGrip(p, 'left', 'relaxed');
        setHandGrip(p, 'right', 'relaxed');
      }
      return { bones: p, hipsYOffset, hipsXOffset };
    }

    function applyCodePoseToVrm(poseId, t, dt, fadeSec, bonesFilter = null) {
      if (!activeVrm?.humanoid) return;
      const { bones, hipsYOffset, hipsXOffset } = evaluateCodePose(poseId, t);
      const smooth = 1 - Math.exp(-dt / Math.max(0.05, fadeSec * 0.35));

      const targetList = bonesFilter || ALL_PROC_BONES;
      for (const boneName of targetList) {
        const node = activeVrm.humanoid.getNormalizedBoneNode(boneName);
        if (!node) continue;
        const rot = bones[boneName] || [0, 0, 0];
        _euler.set(rot[0], rot[1], rot[2], 'XYZ');
        _targetQ.setFromEuler(_euler);

        if (!procQuatState.has(boneName)) {
          procQuatState.set(boneName, node.quaternion.clone());
        }
        const curQ = procQuatState.get(boneName);
        curQ.slerp(_targetQ, smooth);
        node.quaternion.copy(curQ);
      }

      if (!bonesFilter) {
        const hipsNode = activeVrm.humanoid.getNormalizedBoneNode('hips');
        if (hipsNode) {
          procHipsY = lerp(procHipsY, vrmRestHipsY + hipsYOffset, smooth);
          procHipsX = lerp(procHipsX, hipsXOffset, smooth);
          hipsNode.position.set(procHipsX, procHipsY, 0);
        }
      }
    }

    // Hybrid Upper-Body Code Overlay on top of Mocap Base!
    function applyHybridOverlay(overlayId, t, dt, fadeSec) {
      if (!activeVrm?.humanoid) return;
      const smooth = 1 - Math.exp(-dt / Math.max(0.05, fadeSec * 0.35));
      const p = {};
      if (overlayId === 'wave') {
        p.rightShoulder = [0, 0, 0.14];
        p.rightUpperArm = [-0.45, -0.15, 0.38];
        p.rightLowerArm = [0, -1.15, -0.45 + Math.sin(t * 10.5) * 0.42];
        p.rightHand = [0, 0, Math.sin(t * 10.5) * 0.25];
        setHandGrip(p, 'right', 'open');
      } else if (overlayId === 'point') {
        p.rightShoulder = [0, 0.16, -0.06];
        p.rightUpperArm = [-1.15 + Math.sin(t * 7.0) * 0.08, -0.10, 0.18];
        p.rightLowerArm = [0, -0.16, 0];
        p.rightHand = [-0.08, 0, 0];
        setHandGrip(p, 'right', 'point');
      } else if (overlayId === 'cheer') {
        const pump = Math.sin(t * 10.0);
        p.leftUpperArm = [-0.35, 0.1, -0.22 + pump * 0.16];
        p.leftLowerArm = [0, 0.28, 0];
        p.rightUpperArm = [-0.35, -0.1, 0.22 - pump * 0.16];
        p.rightLowerArm = [0, -0.28, 0];
        setHandGrip(p, 'left', 'open');
        setHandGrip(p, 'right', 'open');
      }

      for (const [boneName, rot] of Object.entries(p)) {
        const node = activeVrm.humanoid.getNormalizedBoneNode(boneName);
        if (!node) continue;
        _euler.set(rot[0], rot[1], rot[2], 'XYZ');
        _targetQ.setFromEuler(_euler);
        if (!procQuatState.has(`hyb_${boneName}`)) {
          procQuatState.set(`hyb_${boneName}`, node.quaternion.clone());
        }
        const curQ = procQuatState.get(`hyb_${boneName}`);
        curQ.slerp(_targetQ, smooth);
        node.quaternion.copy(curQ);
      }
    }

    // ------------------------------------------------------------------
    // 4. Load VRM 1.0 Heroine (with Eye/Brow Split) & Xbot.glb Mixamo Source
    // ------------------------------------------------------------------
    const gltfLoader = new GLTFLoader();
    gltfLoader.register((parser) => new VRMLoaderPlugin(parser));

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

        vrm.scene.position.set(0, FLOOR_Y, 0);
        applyGoldenHourVrmGrade(vrm.scene);
        vrm.scene.traverse((obj) => { obj.frustumCulled = false; });
        if (vrm.lookAt) vrm.lookAt.target = lookAtTarget;

        const hipsNode = vrm.humanoid?.getNormalizedBoneNode('hips');
        if (hipsNode) {
          vrm.scene.updateMatrixWorld(true);
          const hp = new THREE.Vector3();
          hipsNode.getWorldPosition(hp);
          vrmRestHipsY = Math.max(0.5, hp.y);
          procHipsY = vrmRestHipsY;
        }

        // Separate eye/brow channels (proven in POC-3 v4)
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
        vrmFaceSplit = Object.values(split).some((a) => a.length > 0) ? split : null;

        scene.add(vrm.scene);
        activeVrm = vrm;
        procQuatState.clear();
        buildRetargetedClipsIfReady();
      });
    }

    loadVrmFromUrl('./assets/models/vrm-hero.vrm', 'VRM1_Constraint_Twist_Sample.vrm');

    // Load Xbot.glb purely as a Mixamo motion library (NOT added to scene!)
    const mixamoLoader = new GLTFLoader();
    mixamoLoader.load('./assets/models/Xbot.glb', (gltf) => {
      if (isDisposed) return;
      mixamoGltf = gltf;
      buildRetargetedClipsIfReady();
    });

    // ------------------------------------------------------------------
    // 5. POC-6 Interactive Animation Control HUD (Mounted inside #phone-frame)
    // ------------------------------------------------------------------
    let uiMode = 'auto'; // 'auto' | 'mocap' | 'code' | 'hybrid'
    let selectedMocap = 'walk';
    let selectedCode = 'point';
    let selectedHybrid = 'walk_wave';
    let fadeSec = 0.30;
    let playSpeed = 1.0;
    let lookAtEnabled = true;

    const phoneFrameEl = document.getElementById('phone-frame');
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
      background: 'rgba(10, 14, 24, 0.78)',
      backdropFilter: 'blur(6px)',
      border: '1px solid rgba(255,255,255,0.16)',
      color: '#f8fafc',
      fontFamily: '"Pretendard", system-ui, sans-serif',
      fontSize: '11px',
    });

    function makeBtn(label, onClick) {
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

    const modeRow = document.createElement('div');
    Object.assign(modeRow.style, { display: 'flex', gap: '4px', flexWrap: 'wrap' });
    const subRow = document.createElement('div');
    Object.assign(subRow.style, { display: 'flex', gap: '4px', flexWrap: 'wrap' });
    const optRow = document.createElement('div');
    Object.assign(optRow.style, { display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' });
    const statusLine = document.createElement('div');
    Object.assign(statusLine.style, { fontSize: '10px', color: '#67e8f9', letterSpacing: '0.01em' });

    const modeBtns = [];
    const MODES = [
      { id: 'auto', label: '▶ 자동시퀀스' },
      { id: 'mocap', label: '모캡(Mixamo)' },
      { id: 'code', label: '코드제어' },
      { id: 'hybrid', label: '하이브리드' },
    ];

    function renderSubButtons() {
      subRow.innerHTML = '';
      if (uiMode === 'auto') {
        subRow.style.display = 'none';
        return;
      }
      subRow.style.display = 'flex';
      const list = uiMode === 'mocap' ? MOCAP_CLIPS : uiMode === 'code' ? CODE_POSES : HYBRID_PRESETS;
      const activeId = uiMode === 'mocap' ? selectedMocap : uiMode === 'code' ? selectedCode : selectedHybrid;
      for (const item of list) {
        const b = makeBtn(item.label, () => {
          if (uiMode === 'mocap') selectedMocap = item.id;
          else if (uiMode === 'code') selectedCode = item.id;
          else selectedHybrid = item.id;
          renderSubButtons();
        });
        if (item.id === activeId) {
          b.style.background = '#0891b2';
          b.style.borderColor = '#22d3ee';
        }
        subRow.appendChild(b);
      }
    }

    function refreshModeStyles() {
      modeBtns.forEach(({ id, btn }) => {
        const on = uiMode === id;
        btn.style.background = on ? '#06b6d4' : 'rgba(255,255,255,0.08)';
        btn.style.borderColor = on ? '#67e8f9' : 'rgba(255,255,255,0.22)';
      });
      renderSubButtons();
    }

    for (const m of MODES) {
      const btn = makeBtn(m.label, () => {
        uiMode = m.id;
        procQuatState.clear();
        refreshModeStyles();
      });
      modeBtns.push({ id: m.id, btn });
      modeRow.appendChild(btn);
    }

    const fadeBtn = makeBtn('페이드 0.30s', () => {
      fadeSec = fadeSec < 0.2 ? 0.30 : fadeSec < 0.4 ? 0.55 : 0.15;
      fadeBtn.textContent = `페이드 ${fadeSec.toFixed(2)}s`;
    });
    const speedBtn = makeBtn('배속 1.0x', () => {
      playSpeed = playSpeed < 0.85 ? 1.0 : playSpeed < 1.2 ? 1.4 : 0.7;
      speedBtn.textContent = `배속 ${playSpeed.toFixed(1)}x`;
    });
    const lookBtn = makeBtn('시선 ON', () => {
      lookAtEnabled = !lookAtEnabled;
      lookBtn.textContent = lookAtEnabled ? '시선 ON' : '시선 OFF';
      lookBtn.style.background = lookAtEnabled ? 'rgba(6, 182, 212, 0.35)' : 'rgba(255,255,255,0.08)';
    });
    lookBtn.style.background = 'rgba(6, 182, 212, 0.35)';

    optRow.appendChild(fadeBtn);
    optRow.appendChild(speedBtn);
    optRow.appendChild(lookBtn);

    hudEl.appendChild(modeRow);
    hudEl.appendChild(subRow);
    hudEl.appendChild(optRow);
    hudEl.appendChild(statusLine);
    refreshModeStyles();
    if (phoneFrameEl) phoneFrameEl.appendChild(hudEl);

    // ------------------------------------------------------------------
    // 6. Update Loop
    // ------------------------------------------------------------------
    let animClock = 0;

    return {
      scene,
      camera,
      loadCustomVrm(blobUrl, filename) {
        loadVrmFromUrl(blobUrl, filename);
      },
      update(t, dt) {
        animClock += dt * playSpeed;

        // Subtle camera orbit so you can inspect 3D shoulder/arm/foot alignment cleanly
        const yaw = Math.sin(t * 0.42) * THREE.MathUtils.degToRad(14);
        const rad = 3.55;
        camera.position.set(Math.sin(yaw) * rad, 1.22, Math.cos(yaw) * rad);
        camera.lookAt(0, 0.94, 0);

        const dx = camera.position.x - vendingBillboard.position.x;
        const dz = camera.position.z - vendingBillboard.position.z;
        vendingBillboard.rotation.y = Math.atan2(dx, dz);

        if (!activeVrm) return;

        // Resolve active mode & action
        let activeMode = uiMode;
        let activeAction = uiMode === 'mocap' ? selectedMocap : uiMode === 'code' ? selectedCode : selectedHybrid;
        let activeEmo = 'happy';
        let infoText = '';

        if (uiMode === 'auto') {
          const seg = AUTO_SEQUENCE.find((s) => t >= s.start && t < s.end) || AUTO_SEQUENCE[AUTO_SEQUENCE.length - 1];
          activeMode = seg.mode;
          activeAction = seg.action;
          activeEmo = seg.emo;
          infoText = `자동시퀀스 · ${seg.desc}`;
        } else if (uiMode === 'mocap') {
          activeEmo = selectedMocap === 'sad_pose' ? 'sad' : selectedMocap === 'headShake' ? 'angry' : 'happy';
          infoText = `모캡 리타겟팅 · Xbot.${selectedMocap} → VRM 1.0 (fade ${fadeSec.toFixed(2)}s)`;
        } else if (uiMode === 'code') {
          const meta = CODE_POSES.find((p) => p.id === selectedCode);
          activeEmo = meta?.emo || 'happy';
          infoText = `코드 프로시저럴 · ${selectedCode} (스프링 댐핑 + 손가락 제어)`;
        } else {
          const hyb = HYBRID_PRESETS.find((h) => h.id === selectedHybrid) || HYBRID_PRESETS[0];
          activeEmo = hyb.emo;
          infoText = `하이브리드 · 모캡(${hyb.base}) + 코드(${hyb.overlay}) + 시선`;
        }
        statusLine.textContent = infoText;

        // Execute animation track
        if (activeMode === 'mocap') {
          playMocapClip(activeAction, fadeSec, playSpeed);
          if (vrmMixer) vrmMixer.update(dt);
        } else if (activeMode === 'code') {
          applyCodePoseToVrm(activeAction, animClock, dt, fadeSec);
        } else if (activeMode === 'hybrid') {
          const hyb = HYBRID_PRESETS.find((h) => h.id === activeAction) || HYBRID_PRESETS[0];
          playMocapClip(hyb.base, fadeSec, playSpeed);
          if (vrmMixer) vrmMixer.update(dt);
          applyHybridOverlay(hyb.overlay, animClock, dt, fadeSec);
        }

        // LookAt eye-tracking layer
        if (activeVrm.lookAt) {
          if (lookAtEnabled) {
            lookAtTarget.position.set(camera.position.x * 0.75, 1.38, camera.position.z);
            activeVrm.lookAt.target = lookAtTarget;
          } else {
            activeVrm.lookAt.target = null;
          }
        }

        // Blink + decoupled Eye/Brow emotions
        const blinkPhase = t % 3.2;
        const blink = blinkPhase > 3.06 ? Math.sin(((blinkPhase - 3.06) / 0.14) * Math.PI) : 0;
        const em = activeVrm.expressionManager;
        if (em) {
          em.setValue('happy', 0);
          em.setValue('angry', 0);
          em.setValue('surprised', 0);
          em.setValue('sad', 0);
          em.setValue('blink', blink);
        }

        activeVrm.update(dt);

        if (vrmFaceSplit) {
          for (const [emo, targets] of Object.entries(vrmFaceSplit)) {
            const val = emo === activeEmo ? 0.78 : 0;
            for (const tg of targets) {
              tg.mesh.morphTargetInfluences[tg.idx] = val * tg.weight * (tg.isEye ? (1 - blink) : 1);
            }
          }
        }
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      },
      dispose() {
        isDisposed = true;
        hudEl.remove();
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
