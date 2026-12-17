import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const SKY_HORIZON_URL = './assets/poc/poc-sky-horizon.webp';
const VENDING_BILLBOARD_URL = './assets/poc/poc-prop-vending.webp';
const FLOOR_Y = 0;

// 100% Pure-Code Acting Beats (ZERO pre-made animation clips!)
const ACTING_BEATS = [
  { id: 'hair', label: '1.머리넘김', start: 0.0, end: 2.6, title: '도도한 등장 · 머리 넘기기 (콘트라포스토 + 손목 시차 + 윙크)' },
  { id: 'shock', label: '2.더블테이크', start: 2.6, end: 5.2, title: '더블테이크 충격 (예비 웅크림 → 반동 젖힘 → 오버슈트 떨림)' },
  { id: 'peek', label: '3.쪼그려엿보기', start: 5.2, end: 7.8, title: '의심 · 쪼그려 엿보기 (2-Bone 접지 스쿼트 + 탐정 포즈 + 시선 스캔)' },
  { id: 'tsun', label: '4.삿대질→팔짱', start: 7.8, end: 10.8, title: '분노 삿대질(검지 펼침) → 츤데레 팔짱 + 고개 돌림' },
  { id: 'peace', label: '5.점프→브이', start: 10.8, end: 14.0, title: '예비 스쿼트 → 점프(체공 스트레치) → 착지 스쿼시 → 브이(V) 엔딩' },
];

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const DEG = Math.PI / 180;

function smoothstep(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}
function easeOutBack(t, s = 1.70158) {
  const x = clamp01(t) - 1;
  return 1 + (s + 1) * x * x * x + s * x * x;
}
function easeOutCubic(t) {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}
function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

// Smooth piecewise keyframe evaluator with per-segment easing
function evalKeys(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0, easeFn] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t <= t1) {
      const u = (t - t0) / Math.max(0.0001, t1 - t0);
      const e = easeFn ? easeFn(u) : smoothstep(u);
      return lerp(v0, v1, e);
    }
  }
  return keys[keys.length - 1][1];
}

export default {
  id: 'poc-anim-control',
  title: 'POC-6 v2. 100% 순수 코드 연기 쇼케이스 (프리메이드 0%)',
  subtitle: '외부 모캡 클립 없이 순수 수학·스프링댐핑·오버슈트·손가락 안무·접지 계산만으로 14초 풀연기 구현',
  duration: 14.0,
  tags: ['poc-6', 'pure-code', 'procedural', '12-principles', 'vrm-1.0'],
  accent: '#06b6d4',

  create({ THREE, width, height, onStatus }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#c9886e');
    scene.fog = new THREE.FogExp2('#df9c76', 0.042);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 80);
    camera.position.set(0, 1.24, 3.6);
    camera.lookAt(0, 0.96, 0);
    scene.add(camera);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // ------------------------------------------------------------------
    // 1. Golden-Hour Rooftop Stage (3D Floor Grid + Far 2D Sky + Billboard)
    // ------------------------------------------------------------------
    scene.add(new THREE.HemisphereLight('#ffd8b5', '#6e4e5c', 1.15));

    const keyLight = new THREE.DirectionalLight('#ffbe86', 1.15);
    keyLight.position.set(2.2, 3.4, 3.0);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#ffe1c8', 0.68);
    fillLight.position.set(-1.5, 1.6, 4.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#ff8440', 1.5);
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

    // Clear tile grid floor so foot grounding & jump height are instantly readable
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = 256;
    tileCanvas.height = 256;
    const tctx = tileCanvas.getContext('2d');
    tctx.fillStyle = '#a48377';
    tctx.fillRect(0, 0, 256, 256);
    tctx.strokeStyle = 'rgba(68, 46, 48, 0.34)';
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

    // 2D Billboard Vending Machine
    const vendingTex = track(texLoader.load(VENDING_BILLBOARD_URL));
    vendingTex.colorSpace = THREE.SRGBColorSpace;
    const vendingH = 1.88;
    const vendingGeo = track(new THREE.PlaneGeometry(vendingH * (768 / 1024), vendingH));
    vendingGeo.translate(0, vendingH / 2, 0);
    const vendingBillboard = new THREE.Mesh(
      vendingGeo,
      track(new THREE.MeshBasicMaterial({ map: vendingTex, color: '#f2d8c5', transparent: true, alphaTest: 0.08, side: THREE.DoubleSide }))
    );
    vendingBillboard.position.set(-1.42, FLOOR_Y, -1.52);
    scene.add(vendingBillboard);

    // Dynamic contact shadow (shrinks & softens naturally during jump!)
    const sCanvas = document.createElement('canvas');
    sCanvas.width = 128; sCanvas.height = 128;
    const sctx = sCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 56);
    sg.addColorStop(0, 'rgba(42, 22, 24, 0.64)');
    sg.addColorStop(0.55, 'rgba(48, 26, 28, 0.25)');
    sg.addColorStop(1, 'rgba(48, 26, 28, 0.0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
    const shadowMat = track(new THREE.MeshBasicMaterial({ map: track(new THREE.CanvasTexture(sCanvas)), transparent: true, depthWrite: false }));
    const heroShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.95, 0.95)), shadowMat);
    heroShadow.rotation.x = -Math.PI / 2;
    heroShadow.position.set(0, FLOOR_Y + 0.006, 0);
    scene.add(heroShadow);

    // ------------------------------------------------------------------
    // 2. Load VRM 1.0 Character (ZERO external animation files!)
    // ------------------------------------------------------------------
    const gltfLoader = new GLTFLoader();
    gltfLoader.register((parser) => new VRMLoaderPlugin(parser));

    let activeVrm = null;
    let vrmFaceSplit = null;
    let vrmBlinkL = [];
    let vrmBlinkR = [];
    let vrmMouthMap = {};
    let restHipsY = 0.92;
    let thighLen = 0.42;
    let shinLen = 0.42;
    let isDisposed = false;

    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0, 1.4, 3.0);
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

        vrm.scene.position.set(0, FLOOR_Y, 0);
        applyGoldenHourVrmGrade(vrm.scene);
        vrm.scene.traverse((obj) => { obj.frustumCulled = false; });
        if (vrm.lookAt) vrm.lookAt.target = lookAtTarget;

        // Measure actual leg segment lengths for exact mathematical floor grounding!
        vrm.scene.updateMatrixWorld(true);
        const hp = new THREE.Vector3();
        const ul = new THREE.Vector3();
        const ll = new THREE.Vector3();
        const ft = new THREE.Vector3();
        const hNode = vrm.humanoid?.getNormalizedBoneNode('hips');
        const ulNode = vrm.humanoid?.getNormalizedBoneNode('leftUpperLeg');
        const llNode = vrm.humanoid?.getNormalizedBoneNode('leftLowerLeg');
        const ftNode = vrm.humanoid?.getNormalizedBoneNode('leftFoot');
        if (hNode) { hNode.getWorldPosition(hp); restHipsY = Math.max(0.5, hp.y); }
        if (ulNode && llNode && ftNode) {
          ulNode.getWorldPosition(ul);
          llNode.getWorldPosition(ll);
          ftNode.getWorldPosition(ft);
          thighLen = Math.max(0.2, ul.distanceTo(ll));
          shinLen = Math.max(0.2, ll.distanceTo(ft));
        }

        // Extract decoupled Eye/Brow + Wink + Mouth targets
        const split = { happy: [], angry: [], surprised: [], sad: [] };
        const mapPatterns = {
          happy: ['Fcl_BRW_Joy', 'Fcl_EYE_Joy'],
          angry: ['Fcl_BRW_Angry', 'Fcl_EYE_Angry'],
          surprised: ['Fcl_BRW_Surprised', 'Fcl_EYE_Surprised', 'Fcl_EYE_Spread'],
          sad: ['Fcl_BRW_Sorrow', 'Fcl_EYE_Sorrow'],
        };
        vrmBlinkL = [];
        vrmBlinkR = [];
        vrmMouthMap = {};

        vrm.scene.traverse((obj) => {
          if (!obj.isMesh || !obj.morphTargetDictionary || !obj.morphTargetInfluences) return;
          for (const [mName, idx] of Object.entries(obj.morphTargetDictionary)) {
            if (mName.endsWith('Fcl_EYE_Close_L')) vrmBlinkL.push({ mesh: obj, idx });
            if (mName.endsWith('Fcl_EYE_Close_R')) vrmBlinkR.push({ mesh: obj, idx });
            for (const mk of ['Fcl_MTH_Joy', 'Fcl_MTH_Angry', 'Fcl_MTH_Surprised', 'Fcl_MTH_Sorrow', 'Fcl_MTH_A', 'Fcl_MTH_I', 'Fcl_MTH_O']) {
              if (mName.endsWith(mk)) vrmMouthMap[mk] = { mesh: obj, idx };
            }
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
        boneQuats.clear();
        onStatus?.(`POC-6 v2 준비 완료: ${label} (100% 순수 코드 연기)`);
      });
    }

    loadVrmFromUrl('./assets/models/vrm-hero.vrm', 'VRM1_Constraint_Twist_Sample.vrm');

    // ------------------------------------------------------------------
    // 3. Gimbal-Free Character-Space Quaternion Pose Engine
    //    Canonical VRM 1.0 normalized frame: +X=Left, +Y=Up, +Z=Forward
    // ------------------------------------------------------------------
    const _axisX = new THREE.Vector3(1, 0, 0);
    const _axisY = new THREE.Vector3(0, 1, 0);
    const _axisZ = new THREE.Vector3(0, 0, 1);
    const _qa = new THREE.Quaternion();
    const _qb = new THREE.Quaternion();
    const _qc = new THREE.Quaternion();
    const boneQuats = new Map();

    // Compose torso/head rotation in character space: Yaw(Y) -> Pitch(X, +=nod down) -> Roll(Z)
    function makeBodyQ(pitchDeg, yawDeg, rollDeg) {
      _qa.setFromAxisAngle(_axisY, yawDeg * DEG);
      _qb.setFromAxisAngle(_axisX, pitchDeg * DEG);
      _qc.setFromAxisAngle(_axisZ, rollDeg * DEG);
      return new THREE.Quaternion().copy(_qa).multiply(_qb).multiply(_qc);
    }

    // Compose upper arm from canonical T-pose:
    //   downDeg: 0 = T-pose, 75 = relaxed down at side, -45 = raised above head!
    //   fwdDeg:  + = swing arm forward (+Z), - = swing backward
    //   twistDeg: axial roll around arm
    function makeUpperArmQ(side, downDeg, fwdDeg, twistDeg = 0) {
      const s = side === 'left' ? -1 : 1; // left uses -Z to lower & -Y to swing forward
      _qa.setFromAxisAngle(_axisY, s * fwdDeg * DEG);
      _qb.setFromAxisAngle(_axisZ, s * downDeg * DEG);
      _qc.setFromAxisAngle(_axisX, twistDeg * DEG);
      return new THREE.Quaternion().copy(_qa).multiply(_qb).multiply(_qc);
    }

    // Forearm bend from straight arm: bendDeg >= 0 always bends toward +Z (inward/forward)!
    function makeForearmQ(side, bendDeg, supinateDeg = 0) {
      const s = side === 'left' ? -1 : 1;
      _qa.setFromAxisAngle(_axisY, s * bendDeg * DEG);
      _qb.setFromAxisAngle(_axisX, supinateDeg * DEG);
      return new THREE.Quaternion().copy(_qa).multiply(_qb);
    }

    function makeHandQ(side, flexDeg, tiltDeg = 0) {
      const s = side === 'left' ? -1 : 1;
      _qa.setFromAxisAngle(_axisY, s * flexDeg * DEG);
      _qb.setFromAxisAngle(_axisZ, s * tiltDeg * DEG);
      return new THREE.Quaternion().copy(_qa).multiply(_qb);
    }

    // Leg in canonical frame (+X=Left, +Y=Up, +Z=Forward):
    //   thighFwdDeg: + = lifts thigh forward (+Z) -> negative X rotation!
    //   kneeBendDeg: + = bends knee backward -> positive X rotation!
    function makeLegQ(thighFwdDeg, splayDeg = 0, yawDeg = 0) {
      _qa.setFromAxisAngle(_axisY, yawDeg * DEG);
      _qb.setFromAxisAngle(_axisZ, splayDeg * DEG);
      _qc.setFromAxisAngle(_axisX, -thighFwdDeg * DEG);
      return new THREE.Quaternion().copy(_qa).multiply(_qb).multiply(_qc);
    }

    function makeKneeQ(kneeBendDeg) {
      return new THREE.Quaternion().setFromAxisAngle(_axisX, kneeBendDeg * DEG);
    }

    // Counter-rotate ankle so foot sole stays FLAT on Y = 0!
    function makeFootQ(thighFwdDeg, kneeBendDeg, extraPitchDeg = 0) {
      const flatDeg = thighFwdDeg - kneeBendDeg + extraPitchDeg;
      return new THREE.Quaternion().setFromAxisAngle(_axisX, -flatDeg * DEG);
    }

    // Detailed finger choreography helper (relaxed, open, fist, point, peace/V, hairTuck)
    // VRM 1.0 canonical frame: +X=Left, +Y=Up, +Z=Forward, palm faces -Y.
    //   Left fingers (+X):  curl into palm (-Y) = NEGATIVE Z; splay toward thumb (+Z) = NEGATIVE Y.
    //   Right fingers (-X): curl into palm (-Y) = POSITIVE Z; splay toward thumb (+Z) = POSITIVE Y.
    function setFingerCurl(pose, side, thumb, index, middle, ring, little, splay = 0) {
      const curlSign = side === 'left' ? -1 : 1;
      const spreadSign = side === 'left' ? -1 : 1;
      const setF = (name, deg, ySpread = 0) => {
        pose[`${side}${name}Proximal`] = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(0, spreadSign * ySpread * DEG, curlSign * deg * DEG, 'XYZ')
        );
        if (name !== 'Thumb') {
          pose[`${side}${name}Intermediate`] = new THREE.Quaternion().setFromAxisAngle(_axisZ, curlSign * deg * 0.9 * DEG);
          pose[`${side}${name}Distal`] = new THREE.Quaternion().setFromAxisAngle(_axisZ, curlSign * deg * 0.65 * DEG);
        } else {
          pose[`${side}${name}Distal`] = new THREE.Quaternion().setFromAxisAngle(_axisZ, curlSign * deg * 0.55 * DEG);
        }
      };
      // Thumb folds diagonally inward across the palm (toward -Y / +Z)
      pose[`${side}ThumbMetacarpal`] = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, -spreadSign * thumb * 0.45 * DEG, curlSign * thumb * 0.35 * DEG, 'XYZ')
      );
      setF('Thumb', thumb * 0.55, -thumb * 0.25);
      setF('Index', index, splay);
      setF('Middle', middle, -splay * 0.3);
      setF('Ring', ring, -splay * 0.6);
      setF('Little', little, -splay);
    }

    function applyHandPreset(pose, side, style) {
      if (style === 'peace') {
        // Iconic cute V peace sign!
        setFingerCurl(pose, side, 62, 0, 0, 78, 82, 18);
      } else if (style === 'point') {
        setFingerCurl(pose, side, 65, 0, 78, 82, 85, 0);
      } else if (style === 'fist') {
        setFingerCurl(pose, side, 68, 78, 82, 85, 86, 0);
      } else if (style === 'open') {
        setFingerCurl(pose, side, 8, -4, -5, -6, -8, 10);
      } else if (style === 'hair') {
        // Delicate curved fingers brushing hair behind ear
        setFingerCurl(pose, side, 18, 20, 26, 30, 34, 4);
      } else if (style === 'think') {
        setFingerCurl(pose, side, 25, 12, 65, 72, 76, 0);
      } else {
        setFingerCurl(pose, side, 20, 18, 24, 30, 36, 2);
      }
    }

    // ------------------------------------------------------------------
    // 4. 5-Beat Pure-Code Acting Choreography (14.0s Continuous Performance)
    // ------------------------------------------------------------------
    function evaluateFullActing(t) {
      const pose = {};
      let hipsX = 0;
      let hipsZ = 0;
      let jumpY = 0;
      let footL = { thigh: 0, knee: 0, splay: 3, extra: 0 };
      let footR = { thigh: 0, knee: 0, splay: -3, extra: 0 };
      let emo = { happy: 0, angry: 0, surprised: 0, sad: 0, winkL: 0, winkR: 0, mouthJoy: 0, mouthO: 0, mouthA: 0, mouthSorrow: 0, mouthAngry: 0 };
      let lookTarget = [0, 1.42, 3.0];

      // Subtle continuous breathing so the character always feels alive
      const breath = Math.sin(t * 2.5);

      // ---------------------------------------------------------------
      // BEAT 1 (0.0 – 2.6s): Confident Contrapposto Entry & Hair Tuck
      // ---------------------------------------------------------------
      if (t < 2.6) {
        const lt = t;
        const sway = Math.sin(lt * 1.9);
        const tuck = evalKeys(lt, [
          [0.0, 0.0],
          [0.55, 0.15, easeInOutCubic],
          [1.25, 1.0, easeOutBack],
          [1.90, 0.92, smoothstep],
          [2.55, 0.15, easeInOutCubic],
        ]);
        const wristLag = evalKeys(lt - 0.12, [
          [0.0, 0.0],
          [1.25, 1.0, smoothstep],
          [2.0, 0.5, smoothstep],
          [2.55, 0.0, smoothstep],
        ]);

        hipsX = lerp(-0.045, 0.02, smoothstep(lt / 2.2));
        pose.hips = makeBodyQ(2, -10 + sway * 5, 6.5);
        pose.spine = makeBodyQ(3 + breath * 1.2, 6, -4.5);
        pose.chest = makeBodyQ(breath * 1.5, 6, -3.0);
        pose.neck = makeBodyQ(2, 4, -3);
        pose.head = makeBodyQ(
          evalKeys(lt, [[0.0, 4], [1.1, 2], [1.5, 6], [2.4, 2]]),
          evalKeys(lt, [[0.0, 10], [1.2, -12], [2.1, 6]]),
          evalKeys(lt, [[0.0, -4], [1.2, 11], [2.2, 5]])
        );

        // Left hand resting sassily on hip
        pose.leftShoulder = makeBodyQ(0, 0, -4);
        pose.leftUpperArm = makeUpperArmQ('left', 58, -10, 12);
        pose.leftLowerArm = makeForearmQ('left', 82, 0);
        pose.leftHand = makeHandQ('left', -24, 15);
        applyHandPreset(pose, 'left', 'fist');

        // Right hand gracefully rises near ear to tuck hair behind ear (with wrist follow-through!)
        pose.rightShoulder = makeBodyQ(0, 0, lerp(0, 12, tuck));
        pose.rightUpperArm = makeUpperArmQ('right', lerp(74, 22, tuck), lerp(8, 48, tuck), lerp(0, -18, tuck));
        pose.rightLowerArm = makeForearmQ('right', lerp(18, 124, tuck), lerp(0, 40, wristLag));
        pose.rightHand = makeHandQ('right', lerp(0, -28, wristLag), lerp(0, 18, wristLag));
        applyHandPreset(pose, 'right', tuck > 0.35 ? 'hair' : 'relaxed');

        // Contrapposto legs (one straight supporting, one slightly forward relaxed)
        footL = { thigh: 3, knee: 5, splay: 3, extra: 0 };
        footR = { thigh: 14, knee: 24, splay: -8, extra: 0 };

        emo.happy = 0.78;
        emo.mouthJoy = 0.55;
        // Playful wink right as she finishes tucking hair!
        emo.winkR = evalKeys(lt, [[1.35, 0], [1.50, 1], [1.95, 1], [2.12, 0]]);
        lookTarget = [evalKeys(lt, [[0, 0.35], [1.1, -0.2], [1.5, 0]]), 1.44, 3.0];
      }

      // ---------------------------------------------------------------
      // BEAT 2 (2.6 – 5.2s): Double-Take Shock (Eyes → Head → Anticipation → Recoil)
      // ---------------------------------------------------------------
      else if (t < 5.2) {
        const lt = t - 2.6;
        // Double-take timing: anticipation dip (0.55–0.85), violent recoil (0.85–1.35), tremble hold
        const dip = evalKeys(lt, [[0.0, 0], [0.45, 0], [0.72, 1, easeInOutCubic], [0.95, 0, easeOutCubic]]);
        const shock = evalKeys(lt, [[0.0, 0], [0.74, 0], [1.02, 1.0, (x) => easeOutBack(x, 2.2)], [2.6, 0.88, smoothstep]]);
        const tremble = shock > 0.5 ? Math.sin(lt * 34) * 1.4 * Math.max(0.25, 1 - (lt - 1.0) * 0.45) : 0;

        hipsZ = -shock * 0.14 + dip * 0.04;
        const crouch = dip * 18 + shock * 14;
        footL = { thigh: crouch + 4, knee: crouch * 1.9 + 6, splay: 5, extra: 0 };
        footR = { thigh: crouch + 10, knee: crouch * 1.9 + 12, splay: -6, extra: 0 };

        pose.hips = makeBodyQ(dip * 10 - shock * 8, 0, tremble * 0.6);
        pose.spine = makeBodyQ(dip * 12 - shock * 14, 0, -tremble * 0.5);
        pose.chest = makeBodyQ(dip * 6 - shock * 8, 0, tremble * 0.4);
        pose.head = makeBodyQ(
          evalKeys(lt, [[0.0, 2], [0.4, -2], [0.72, 8], [1.0, -10], [2.4, -4]]) + tremble * 0.8,
          evalKeys(lt, [[0.0, 0], [0.3, -24], [0.65, -24], [0.92, 0]]),
          tremble
        );

        // Shoulders hike up high in shock; both hands flare up near cheeks with splayed fingers!
        pose.leftShoulder = makeBodyQ(0, 0, -lerp(0, 18, shock));
        pose.rightShoulder = makeBodyQ(0, 0, lerp(0, 18, shock));

        pose.leftUpperArm = makeUpperArmQ('left', lerp(68, 38, shock), lerp(8, 54, shock) + dip * 22, 0);
        pose.leftLowerArm = makeForearmQ('left', lerp(24, 108, shock), 15 * shock);
        pose.leftHand = makeHandQ('left', -20 * shock, 0);

        pose.rightUpperArm = makeUpperArmQ('right', lerp(68, 38, shock), lerp(8, 54, shock) + dip * 22, 0);
        pose.rightLowerArm = makeForearmQ('right', lerp(24, 108, shock), -15 * shock);
        pose.rightHand = makeHandQ('right', -20 * shock, 0);

        applyHandPreset(pose, 'left', shock > 0.3 ? 'open' : 'relaxed');
        applyHandPreset(pose, 'right', shock > 0.3 ? 'open' : 'relaxed');

        emo.surprised = Math.max(0.25, shock);
        emo.mouthO = shock * 0.85;
        // Eyes snap to the side BEFORE the head turns!
        lookTarget = [evalKeys(lt, [[0, 0], [0.18, -1.2], [0.85, -1.0], [1.2, -0.3]]), 1.35, 2.2];
      }

      // ---------------------------------------------------------------
      // BEAT 3 (5.2 – 7.8s): Suspicious Deep Crouch & Detective Peek
      // ---------------------------------------------------------------
      else if (t < 7.8) {
        const lt = t - 5.2;
        const crouchAmt = evalKeys(lt, [[0.0, 0.2], [0.65, 1.0, easeInOutCubic], [2.2, 1.0], [2.6, 0.72, smoothstep]]);
        const sway = Math.sin(lt * 2.1);

        // Deep grounded squat (feet stay mathematically locked on Y = 0!)
        const thigh = lerp(8, 52, crouchAmt);
        const knee = lerp(14, 92, crouchAmt);
        footL = { thigh: thigh + sway * 3, knee: knee + sway * 3, splay: 8, extra: 0 };
        footR = { thigh: thigh - sway * 3, knee: knee - sway * 3, splay: -8, extra: 0 };
        hipsX = sway * 0.04;
        hipsZ = -0.05 * crouchAmt;

        pose.hips = makeBodyQ(12 * crouchAmt, sway * 8, sway * -3);
        pose.spine = makeBodyQ(16 * crouchAmt + breath * 1.5, -sway * 5, sway * 2);
        pose.chest = makeBodyQ(8 * crouchAmt, 0, 0);
        pose.neck = makeBodyQ(-12 * crouchAmt, 0, 0);
        pose.head = makeBodyQ(-16 * crouchAmt, Math.sin(lt * 3.1) * 18, Math.cos(lt * 1.6) * 8);

        // Right hand curled under chin in curious detective pose
        pose.rightShoulder = makeBodyQ(0, 0, 6);
        pose.rightUpperArm = makeUpperArmQ('right', 48, 52, -12);
        pose.rightLowerArm = makeForearmQ('right', 112, 20);
        pose.rightHand = makeHandQ('right', 12, -10);
        applyHandPreset(pose, 'right', 'think');

        // Left arm braced near knee for balance
        pose.leftShoulder = makeBodyQ(0, 0, -4);
        pose.leftUpperArm = makeUpperArmQ('left', 54, 42, 0);
        pose.leftLowerArm = makeForearmQ('left', 52, 0);
        pose.leftHand = makeHandQ('left', 10, 0);
        applyHandPreset(pose, 'left', 'relaxed');

        emo.angry = 0.25;
        emo.sad = 0.25;
        emo.mouthSorrow = 0.15;
        lookTarget = [Math.sin(lt * 3.6) * 1.35, 1.05, 2.5];
      }

      // ---------------------------------------------------------------
      // BEAT 4 (7.8 – 10.8s): Wind-Up Angry Point → Tsundere Arm-Cross!
      // ---------------------------------------------------------------
      else if (t < 10.8) {
        const lt = t - 7.8;
        if (lt < 1.55) {
          // Anticipation twist back -> explosive lunge pointing straight ahead with index finger!
          const lunge = evalKeys(lt, [[0.0, -0.35], [0.42, -0.55, easeInOutCubic], [0.72, 1.0, (x) => easeOutBack(x, 2.3)], [1.55, 0.92, smoothstep]]);
          const armSnap = evalKeys(lt, [[0.0, 0], [0.42, -0.25], [0.72, 1.0, (x) => easeOutBack(x, 2.6)], [1.55, 0.95]]);
          const twist = lunge * 22;

          hipsZ = lunge * 0.14;
          footL = { thigh: Math.max(4, -lunge * 10 + 14), knee: Math.max(6, 22), splay: 6, extra: 0 };
          footR = { thigh: Math.max(6, lunge * 24 + 14), knee: Math.max(10, lunge * 28 + 16), splay: -5, extra: 0 };

          pose.hips = makeBodyQ(lunge * 8, twist, -3);
          pose.spine = makeBodyQ(lunge * 10, -twist * 0.7, 2);
          pose.chest = makeBodyQ(lunge * 6, -twist * 0.4, 0);
          pose.head = makeBodyQ(-6 + Math.sin(lt * 10) * 1.5, -twist * 0.3, -4);

          // Left hand fist on hip
          pose.leftUpperArm = makeUpperArmQ('left', 56, -12, 0);
          pose.leftLowerArm = makeForearmQ('left', 82, 0);
          applyHandPreset(pose, 'left', 'fist');

          // Right arm winds back then snaps forward pointing!
          pose.rightShoulder = makeBodyQ(0, armSnap * 14, 0);
          pose.rightUpperArm = makeUpperArmQ('right', lerp(66, 8, Math.max(0, armSnap)), lerp(10, 88, Math.max(0, armSnap)), 0);
          pose.rightLowerArm = makeForearmQ('right', lerp(75, 10, Math.max(0, armSnap)), 0);
          pose.rightHand = makeHandQ('right', evalKeys(lt, [[0.0, 15], [0.42, 35], [0.74, -8], [1.4, 0]]), 0);
          applyHandPreset(pose, 'right', armSnap > 0.3 ? 'point' : 'fist');

          emo.angry = 0.92;
          emo.mouthAngry = 0.55;
          emo.mouthA = evalKeys(lt, [[0.65, 0], [0.85, 0.75], [1.3, 0.35]]);
          lookTarget = [0, 1.38, 3.0];
        } else {
          // Snap back into classic Tsundere crossed arms ("흥!") + head turned away!
          const tl = lt - 1.55;
          const cross = evalKeys(tl, [[0.0, 0], [0.38, 1.0, (x) => easeOutBack(x, 1.8)], [1.45, 1.0]]);
          hipsX = -0.03 * cross;
          footL = { thigh: 6, knee: 10, splay: 4, extra: 0 };
          footR = { thigh: 14, knee: 24, splay: -8, extra: 0 };

          pose.hips = makeBodyQ(0, -14 * cross, 5 * cross);
          pose.spine = makeBodyQ(-4 * cross, 6 * cross, -3 * cross);
          pose.chest = makeBodyQ(-5 * cross, 6 * cross, 0);
          // Turn head huffily away with slight chin lift!
          pose.head = makeBodyQ(-10 * cross, -34 * cross, 7 * cross);

          // Crossed arms over chest
          pose.leftShoulder = makeBodyQ(0, -10 * cross, -6 * cross);
          pose.leftUpperArm = makeUpperArmQ('left', lerp(56, 48, cross), lerp(0, 62, cross), 12 * cross);
          pose.leftLowerArm = makeForearmQ('left', lerp(60, 108, cross), 0);
          applyHandPreset(pose, 'left', 'fist');

          pose.rightShoulder = makeBodyQ(0, 10 * cross, 6 * cross);
          pose.rightUpperArm = makeUpperArmQ('right', lerp(25, 42, cross), lerp(65, 68, cross), -12 * cross);
          pose.rightLowerArm = makeForearmQ('right', lerp(20, 112, cross), 0);
          applyHandPreset(pose, 'right', 'fist');

          emo.angry = 0.75;
          emo.mouthAngry = 0.65;
          lookTarget = [-0.6, 1.38, 2.5];
        }
      }

      // ---------------------------------------------------------------
      // BEAT 5 (10.8 – 14.0s): Anticipation Squat → Jump Stretch → Landing Squash → V Peace Sign!
      // ---------------------------------------------------------------
      else {
        const lt = t - 10.8;
        if (lt < 1.35) {
          // True 4-phase jump curve: anticipation crouch (0–0.38) -> airtime (0.38–0.92) -> landing squash (0.92–1.35)
          if (lt < 0.38) {
            const u = easeInOutCubic(lt / 0.38);
            const sq = u * 44;
            footL = { thigh: sq, knee: sq * 1.9, splay: 6, extra: 0 };
            footR = { thigh: sq, knee: sq * 1.9, splay: -6, extra: 0 };
            pose.hips = makeBodyQ(u * 14, 0, 0);
            pose.spine = makeBodyQ(u * 18, 0, 0);
            pose.head = makeBodyQ(-u * 12, 0, 0);
            pose.leftUpperArm = makeUpperArmQ('left', 62, -u * 38, 0);
            pose.leftLowerArm = makeForearmQ('left', 32, 0);
            pose.rightUpperArm = makeUpperArmQ('right', 62, -u * 38, 0);
            pose.rightLowerArm = makeForearmQ('right', 32, 0);
            applyHandPreset(pose, 'left', 'fist');
            applyHandPreset(pose, 'right', 'fist');
          } else if (lt < 0.92) {
            const u = (lt - 0.38) / 0.54;
            // Exact parabolic jump arc!
            jumpY = 4 * u * (1 - u) * 0.38;
            const apex = Math.sin(u * Math.PI);
            // Airborne playful tucked heels + arms thrown high overhead!
            footL = { thigh: apex * 18, knee: apex * 68, splay: 5, extra: -28 * apex };
            footR = { thigh: apex * 8, knee: apex * 52, splay: -5, extra: -28 * apex };
            pose.hips = makeBodyQ(-8 * apex, 0, 0);
            pose.spine = makeBodyQ(-10 * apex, 0, 0);
            pose.head = makeBodyQ(-8 * apex, 0, 0);
            pose.leftUpperArm = makeUpperArmQ('left', -42 * apex + 20 * (1 - apex), 24, 0);
            pose.leftLowerArm = makeForearmQ('left', 18, 0);
            pose.rightUpperArm = makeUpperArmQ('right', -42 * apex + 20 * (1 - apex), 24, 0);
            pose.rightLowerArm = makeForearmQ('right', 18, 0);
            applyHandPreset(pose, 'left', 'open');
            applyHandPreset(pose, 'right', 'open');
          } else {
            const u = (lt - 0.92) / 0.43;
            const sq = Math.sin(u * Math.PI) * 34;
            footL = { thigh: sq, knee: sq * 1.9, splay: 6, extra: 0 };
            footR = { thigh: sq, knee: sq * 1.9, splay: -6, extra: 0 };
            pose.hips = makeBodyQ(sq * 0.25, 0, 0);
            pose.spine = makeBodyQ(sq * 0.35, 0, 0);
            pose.head = makeBodyQ(-sq * 0.2, 0, 0);
            pose.leftUpperArm = makeUpperArmQ('left', lerp(25, 58, u), 22, 0);
            pose.leftLowerArm = makeForearmQ('left', lerp(22, 42, u), 0);
            pose.rightUpperArm = makeUpperArmQ('right', lerp(25, 42, u), 32, 0);
            pose.rightLowerArm = makeForearmQ('right', lerp(22, 85, u), 0);
            applyHandPreset(pose, 'left', 'open');
            applyHandPreset(pose, 'right', 'open');
          }
          emo.happy = 0.95;
          emo.mouthJoy = 0.85;
          emo.mouthA = lt >= 0.38 && lt < 0.92 ? 0.55 : 0;
        } else {
          // Iconic cute diagonal lean + V Peace Sign finale!
          const pl = lt - 1.35;
          const p = evalKeys(pl, [[0.0, 0], [0.42, 1.0, (x) => easeOutBack(x, 2.0)], [2.0, 1.0]]);
          const bounce = Math.sin(pl * 6.5) * 1.5;

          hipsX = 0.04 * p;
          footL = { thigh: 6, knee: 10, splay: 4, extra: 0 };
          footR = { thigh: 16, knee: 32, splay: -10, extra: 0 };

          pose.hips = makeBodyQ(2, 10 * p, -6 * p);
          pose.spine = makeBodyQ(4, -6 * p, 6 * p);
          pose.chest = makeBodyQ(2 + breath * 1.2, -5 * p, 4 * p);
          pose.head = makeBodyQ(3 + bounce * 0.8, -6 * p, -12 * p + bounce);

          // Left hand cheerfully behind/on hip
          pose.leftUpperArm = makeUpperArmQ('left', 58, -10, 0);
          pose.leftLowerArm = makeForearmQ('left', 82, 0);
          applyHandPreset(pose, 'left', 'fist');

          // Right hand holds up a crisp V Peace Sign near eye/cheek!
          pose.rightShoulder = makeBodyQ(0, 0, 10 * p);
          pose.rightUpperArm = makeUpperArmQ('right', lerp(56, 22, p), lerp(20, 48, p), -12 * p);
          pose.rightLowerArm = makeForearmQ('right', lerp(42, 118, p), 35 * p);
          pose.rightHand = makeHandQ('right', -12 * p, 14 * p);
          applyHandPreset(pose, 'right', 'peace');

          emo.happy = 1.0;
          emo.mouthJoy = 0.92;
          lookTarget = [0, 1.4, 3.0];
        }
      }

      // Compute leg quaternions & EXACT grounded hips height so feet sit on Y = 0!
      pose.leftUpperLeg = makeLegQ(footL.thigh, footL.splay);
      pose.leftLowerLeg = makeKneeQ(footL.knee);
      pose.leftFoot = makeFootQ(footL.thigh, footL.knee, footL.extra);

      pose.rightUpperLeg = makeLegQ(footR.thigh, footR.splay);
      pose.rightLowerLeg = makeKneeQ(footR.knee);
      pose.rightFoot = makeFootQ(footR.thigh, footR.knee, footR.extra);

      // Analytical vertical leg reach for BOTH legs, pick the lowest foot to lock on Y = 0!
      const legReach = (f) => {
        const a1 = f.thigh * DEG;
        const a2 = (f.thigh - f.knee) * DEG;
        return thighLen * Math.cos(a1) + shinLen * Math.cos(a2);
      };
      const baseLegLen = thighLen + shinLen;
      const lowestLegDrop = baseLegLen - Math.max(legReach(footL), legReach(footR));
      const hipsY = restHipsY - lowestLegDrop + jumpY;

      return { pose, hipsPos: [hipsX, hipsY, hipsZ], jumpY, emo, lookTarget };
    }

    // ------------------------------------------------------------------
    // 5. Interactive Pure-Code Control HUD
    // ------------------------------------------------------------------
    let activeBeatId = 'full'; // 'full' or beat id
    let camMode = 'cinematic'; // 'cinematic' | 'front' | 'side' | 'cu'
    let playSpeed = 1.0;

    const phoneFrameEl = document.getElementById('phone-frame');
    let hudOpen = false;

    const hudToggleBtn = document.createElement('button');
    hudToggleBtn.type = 'button';
    hudToggleBtn.textContent = '🎛 조작';
    Object.assign(hudToggleBtn.style, {
      position: 'absolute',
      top: '10px',
      right: '10px',
      zIndex: '13',
      padding: '5px 10px',
      borderRadius: '999px',
      border: '1px solid rgba(255,255,255,0.28)',
      background: 'rgba(10, 14, 24, 0.72)',
      backdropFilter: 'blur(6px)',
      color: '#f8fafc',
      fontFamily: '"Pretendard", system-ui, sans-serif',
      fontSize: '11px',
      fontWeight: '700',
      cursor: 'pointer',
      boxShadow: '0 2px 8px rgba(0,0,0,0.32)',
    });

    const hudEl = document.createElement('div');
    Object.assign(hudEl.style, {
      position: 'absolute',
      top: '44px',
      left: '8px',
      right: '8px',
      zIndex: '12',
      display: 'none',
      flexDirection: 'column',
      gap: '5px',
      padding: '8px 9px',
      borderRadius: '10px',
      background: 'rgba(10, 14, 24, 0.84)',
      backdropFilter: 'blur(8px)',
      border: '1px solid rgba(255,255,255,0.18)',
      color: '#f8fafc',
      fontFamily: '"Pretendard", system-ui, sans-serif',
      fontSize: '11px',
    });

    hudToggleBtn.addEventListener('click', () => {
      hudOpen = !hudOpen;
      hudEl.style.display = hudOpen ? 'flex' : 'none';
      hudToggleBtn.textContent = hudOpen ? '✕ 닫기' : '🎛 조작';
      hudToggleBtn.style.background = hudOpen ? 'rgba(6, 182, 212, 0.88)' : 'rgba(10, 14, 24, 0.72)';
    });

    function makeBtn(label, onClick) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      Object.assign(b.style, {
        padding: '3px 6px',
        borderRadius: '6px',
        border: '1px solid rgba(255,255,255,0.22)',
        background: 'rgba(255,255,255,0.08)',
        color: '#f8fafc',
        fontSize: '10.5px',
        fontWeight: '600',
        cursor: 'pointer',
      });
      b.addEventListener('click', onClick);
      return b;
    }

    const beatRow = document.createElement('div');
    Object.assign(beatRow.style, { display: 'flex', gap: '3px', flexWrap: 'wrap' });
    const camRow = document.createElement('div');
    Object.assign(camRow.style, { display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' });
    const infoLine = document.createElement('div');
    Object.assign(infoLine.style, { fontSize: '10px', color: '#67e8f9', lineHeight: '1.3' });

    const beatBtns = [];
    const camBtns = [];

    function refreshHud() {
      beatBtns.forEach(({ id, btn }) => {
        const on = activeBeatId === id;
        btn.style.background = on ? '#06b6d4' : 'rgba(255,255,255,0.08)';
        btn.style.borderColor = on ? '#67e8f9' : 'rgba(255,255,255,0.22)';
      });
      camBtns.forEach(({ id, btn }) => {
        const on = camMode === id;
        btn.style.background = on ? '#ec4899' : 'rgba(255,255,255,0.08)';
        btn.style.borderColor = on ? '#f472b6' : 'rgba(255,255,255,0.22)';
      });
    }

    const fullBtn = makeBtn('▶ 풀연기', () => { activeBeatId = 'full'; refreshHud(); });
    beatBtns.push({ id: 'full', btn: fullBtn });
    beatRow.appendChild(fullBtn);
    for (const b of ACTING_BEATS) {
      const btn = makeBtn(b.label, () => { activeBeatId = b.id; refreshHud(); });
      beatBtns.push({ id: b.id, btn });
      beatRow.appendChild(btn);
    }

    for (const c of [
      { id: 'cinematic', label: '연출컷' },
      { id: 'front', label: '정면' },
      { id: 'side', label: '측면(접지)' },
      { id: 'cu', label: '손·표정' },
    ]) {
      const btn = makeBtn(c.label, () => { camMode = c.id; refreshHud(); });
      camBtns.push({ id: c.id, btn });
      camRow.appendChild(btn);
    }

    const speedBtn = makeBtn('1.0x', () => {
      playSpeed = playSpeed > 0.7 ? 0.5 : 1.0;
      speedBtn.textContent = playSpeed === 0.5 ? '0.5x 슬로우' : '1.0x';
    });
    camRow.appendChild(speedBtn);

    hudEl.appendChild(beatRow);
    hudEl.appendChild(camRow);
    hudEl.appendChild(infoLine);
    refreshHud();
    if (phoneFrameEl) {
      phoneFrameEl.appendChild(hudToggleBtn);
      phoneFrameEl.appendChild(hudEl);
    }

    // ------------------------------------------------------------------
    // 6. Update Loop
    // ------------------------------------------------------------------
    let localClock = 0;

    return {
      scene,
      camera,
      loadCustomVrm(blobUrl, filename) {
        loadVrmFromUrl(blobUrl, filename);
      },
      update(t, dt) {
        localClock += dt * playSpeed;
        let actT = playSpeed === 1.0 ? t : (localClock % 14.0);

        if (activeBeatId !== 'full') {
          const b = ACTING_BEATS.find((x) => x.id === activeBeatId);
          if (b) {
            const span = b.end - b.start;
            actT = b.start + (localClock % span);
          }
        }

        const currentBeat = ACTING_BEATS.find((b) => actT >= b.start && actT < b.end) || ACTING_BEATS[ACTING_BEATS.length - 1];
        infoLine.textContent = `순수코드 연기 · ${currentBeat.title}`;

        if (activeVrm?.humanoid) {
          const { pose, hipsPos, jumpY, emo, lookTarget: lt } = evaluateFullActing(actT);

          // Gentle quaternion damping between keyframes so transitions have natural weight
          const damp = 1 - Math.exp(-dt * 24);
          for (const [boneName, targetQ] of Object.entries(pose)) {
            const node = activeVrm.humanoid.getNormalizedBoneNode(boneName);
            if (!node) continue;
            if (!boneQuats.has(boneName)) boneQuats.set(boneName, node.quaternion.clone());
            const cur = boneQuats.get(boneName);
            cur.slerp(targetQ, damp);
            node.quaternion.copy(cur);
          }

          const hipsNode = activeVrm.humanoid.getNormalizedBoneNode('hips');
          if (hipsNode) {
            hipsNode.position.set(hipsPos[0], hipsPos[1], hipsPos[2]);
          }

          // Contact shadow scales & softens dynamically with jump height!
          const sScale = Math.max(0.52, 1.0 - jumpY * 1.15);
          heroShadow.scale.setScalar(sScale);
          heroShadow.position.set(hipsPos[0], FLOOR_Y + 0.006, hipsPos[2]);
          shadowMat.opacity = Math.max(0.25, 1.0 - jumpY * 1.6);

          // Eye tracking target
          lookAtTarget.position.set(lt[0], lt[1], lt[2]);

          // Decoupled Eye / Brow / Wink / Mouth expressions
          const blinkPhase = t % 3.1;
          const autoBlink = blinkPhase > 2.96 ? Math.sin(((blinkPhase - 2.96) / 0.14) * Math.PI) : 0;
          const em = activeVrm.expressionManager;
          if (em) {
            em.setValue('happy', 0);
            em.setValue('angry', 0);
            em.setValue('surprised', 0);
            em.setValue('sad', 0);
            em.setValue('blink', 0);
          }

          activeVrm.update(dt);

          if (vrmFaceSplit) {
            for (const [eName, targets] of Object.entries(vrmFaceSplit)) {
              const val = emo[eName] || 0;
              for (const tg of targets) {
                const mask = tg.isEye ? Math.max(0, 1 - Math.max(autoBlink, emo.winkL, emo.winkR)) : 1;
                tg.mesh.morphTargetInfluences[tg.idx] = val * tg.weight * mask;
              }
            }
          }
          // Independent L/R blink & wink
          for (const b of vrmBlinkL) b.mesh.morphTargetInfluences[b.idx] = Math.max(autoBlink, emo.winkL);
          for (const b of vrmBlinkR) b.mesh.morphTargetInfluences[b.idx] = Math.max(autoBlink, emo.winkR);
          // Direct mouth shapes for pure-code acting (zero conflict since Fcl_ALL_* are zeroed)
          if (vrmMouthMap.Fcl_MTH_Joy) vrmMouthMap.Fcl_MTH_Joy.mesh.morphTargetInfluences[vrmMouthMap.Fcl_MTH_Joy.idx] = emo.mouthJoy;
          if (vrmMouthMap.Fcl_MTH_O) vrmMouthMap.Fcl_MTH_O.mesh.morphTargetInfluences[vrmMouthMap.Fcl_MTH_O.idx] = emo.mouthO;
          if (vrmMouthMap.Fcl_MTH_A) vrmMouthMap.Fcl_MTH_A.mesh.morphTargetInfluences[vrmMouthMap.Fcl_MTH_A.idx] = emo.mouthA;
          if (vrmMouthMap.Fcl_MTH_Sorrow) vrmMouthMap.Fcl_MTH_Sorrow.mesh.morphTargetInfluences[vrmMouthMap.Fcl_MTH_Sorrow.idx] = emo.mouthSorrow;
          if (vrmMouthMap.Fcl_MTH_Angry) vrmMouthMap.Fcl_MTH_Angry.mesh.morphTargetInfluences[vrmMouthMap.Fcl_MTH_Angry.idx] = emo.mouthAngry;
        }

        // Camera framing modes
        if (camMode === 'front') {
          camera.fov = 36;
          camera.position.set(0, 1.15, 3.6);
          camera.lookAt(0, 0.96, 0);
        } else if (camMode === 'side') {
          camera.fov = 36;
          camera.position.set(3.15, 0.98, 0.35);
          camera.lookAt(0, 0.86, 0);
        } else if (camMode === 'cu') {
          camera.fov = 29;
          camera.position.set(0.28, 1.42, 1.85);
          camera.lookAt(0, 1.32, 0);
        } else {
          // Cinematic camera tracking the 5 acting beats!
          if (actT < 2.6) {
            const u = smoothstep(actT / 2.6);
            camera.fov = 36;
            camera.position.set(lerp(-0.55, 0.25, u), 1.24, lerp(3.4, 2.9, u));
            camera.lookAt(0, 1.04, 0);
          } else if (actT < 5.2) {
            const u = smoothstep((actT - 2.6) / 2.6);
            camera.fov = lerp(36, 30, u);
            camera.position.set(lerp(0.25, -0.35, u), 1.26, lerp(2.85, 2.35, u));
            camera.lookAt(0, 1.18, 0);
          } else if (actT < 7.8) {
            const u = smoothstep((actT - 5.2) / 2.6);
            camera.fov = 36;
            camera.position.set(lerp(-0.6, 0.65, u), 0.92, 2.95);
            camera.lookAt(0, 0.82, 0);
          } else if (actT < 10.8) {
            const u = smoothstep((actT - 7.8) / 3.0);
            camera.fov = 34;
            camera.position.set(lerp(0.6, -0.25, u), 1.24, lerp(2.95, 2.65, u));
            camera.lookAt(0, 1.14, 0);
          } else {
            const u = smoothstep((actT - 10.8) / 3.2);
            camera.fov = 39;
            camera.position.set(lerp(-0.35, 0.22, u), lerp(0.85, 1.15, u), lerp(3.45, 3.15, u));
            camera.lookAt(0, 1.06, 0);
          }
        }
        camera.updateProjectionMatrix();

        const dx = camera.position.x - vendingBillboard.position.x;
        const dz = camera.position.z - vendingBillboard.position.z;
        vendingBillboard.rotation.y = Math.atan2(dx, dz);
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      },
      dispose() {
        isDisposed = true;
        hudToggleBtn.remove();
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
