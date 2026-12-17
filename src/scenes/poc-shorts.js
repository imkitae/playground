import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BG_LAYER_URL = './assets/poc/poc-bg-rooftop.webp';
const FG_LAYER_URL = './assets/poc/poc-fg-railing.webp';

// Grounding offset so actor feet sit cleanly on the rooftop concrete tiles
const FLOOR_Y = -0.28;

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
  id: 'poc-shorts',
  title: 'POC-2 v2. 모캡 클립 크로스페이드 + 9:16 4컷 리듬',
  subtitle: '9:16 세로 화각(4.2m 투샷 · 1인 CU 줌펀치) 및 PBR 메탈릭 보정 적용 · 수동 키프레임 0% 모션 클립 블렌딩 검증',
  duration: 10,
  tags: ['poc-2', 'mocap-blend', '9:16-framing', 'zoom-punch'],
  accent: '#f59e0b',

  create({ THREE, width, height, onStatus }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#2c1d2c');
    scene.fog = new THREE.FogExp2('#c9876b', 0.022);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 45);
    camera.position.set(0, 1.05, 4.4);
    scene.add(camera);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // ------------------------------------------------------------------
    // 1. Golden-Hour Lighting (Balanced Key + Front Fill + Sunset Rim)
    // ------------------------------------------------------------------
    scene.add(new THREE.HemisphereLight('#ffd4b0', '#735362', 1.15));

    const keyLight = new THREE.DirectionalLight('#ffbe88', 1.15);
    keyLight.position.set(1.8, 2.8, 3.0);
    scene.add(keyLight);

    // Gentle front fill so PBR characters (RobotExpressive) never silhouette black
    const fillLight = new THREE.DirectionalLight('#ffdfc4', 0.72);
    fillLight.position.set(-1.2, 1.5, 4.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#ff8440', 1.45);
    rimLight.position.set(-0.6, 2.4, -2.8);
    scene.add(rimLight);

    // ------------------------------------------------------------------
    // 2. 2.5D Rooftop Background & Foreground Railing (Sized for 4.5m 9:16 Framing)
    // ------------------------------------------------------------------
    const texLoader = new THREE.TextureLoader();

    const bgTex = track(texLoader.load(BG_LAYER_URL));
    bgTex.colorSpace = THREE.SRGBColorSpace;
    const bgPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(8.2, 14.58)),
      track(new THREE.MeshBasicMaterial({ map: bgTex, toneMapped: false, fog: false }))
    );
    bgPlane.position.set(0, 2.85, -6.2);
    scene.add(bgPlane);

    const fgTex = track(texLoader.load(FG_LAYER_URL));
    fgTex.colorSpace = THREE.SRGBColorSpace;
    const fgPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(3.35, 5.95)),
      track(new THREE.MeshBasicMaterial({
        map: fgTex,
        color: '#e8c4b0',
        transparent: true,
        alphaTest: 0.01,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }))
    );
    fgPlane.position.set(0, 0.95, 1.45);
    fgPlane.renderOrder = 10;
    scene.add(fgPlane);

    // Unified sunset lens glaze
    const glazeCanvas = document.createElement('canvas');
    glazeCanvas.width = 256;
    glazeCanvas.height = 512;
    const gctx = glazeCanvas.getContext('2d');
    const glazeGrad = gctx.createRadialGradient(128, 170, 20, 128, 220, 260);
    glazeGrad.addColorStop(0, 'rgba(255, 194, 130, 0.11)');
    glazeGrad.addColorStop(0.55, 'rgba(225, 132, 95, 0.04)');
    glazeGrad.addColorStop(1, 'rgba(54, 28, 48, 0.14)');
    gctx.fillStyle = glazeGrad;
    gctx.fillRect(0, 0, 256, 512);
    const glazeTex = track(new THREE.CanvasTexture(glazeCanvas));
    glazeTex.colorSpace = THREE.SRGBColorSpace;
    const glazeMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(2.0, 2.0)),
      track(new THREE.MeshBasicMaterial({
        map: glazeTex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }))
    );
    glazeMesh.renderOrder = 20;
    camera.add(glazeMesh);

    // Grounded directional contact shadows under each actor
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    const sGrad = sctx.createRadialGradient(56, 62, 6, 66, 66, 56);
    sGrad.addColorStop(0, 'rgba(42, 22, 24, 0.62)');
    sGrad.addColorStop(0.5, 'rgba(48, 26, 28, 0.28)');
    sGrad.addColorStop(1, 'rgba(48, 26, 28, 0.0)');
    sctx.fillStyle = sGrad;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = track(new THREE.CanvasTexture(shadowCanvas));
    const shadowMat = track(new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    }));
    const shadowGeo = track(new THREE.PlaneGeometry(0.95, 1.2));

    function makeContactShadow() {
      const m = new THREE.Mesh(shadowGeo, shadowMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = -0.35;
      m.position.y = FLOOR_Y + 0.005;
      scene.add(m);
      return m;
    }

    const xbotShadow = makeContactShadow();
    const robotShadow = makeContactShadow();

    // Shared 3D golden dust motes
    const particleCount = 34;
    const pPositions = new Float32Array(particleCount * 3);
    const pPhases = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3 + 0] = (Math.random() - 0.5) * 3.4;
      pPositions[i * 3 + 1] = FLOOR_Y + 0.3 + Math.random() * 2.5;
      pPositions[i * 3 + 2] = -2.2 + Math.random() * 3.6;
      pPhases[i] = Math.random() * Math.PI * 2;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const dustPoints = new THREE.Points(
      pGeo,
      track(new THREE.PointsMaterial({
        color: '#ffd0a0',
        size: 0.04,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }))
    );
    scene.add(dustPoints);

    // ------------------------------------------------------------------
    // 3. Top-Center PoC-2 Cut & Clip HUD
    // ------------------------------------------------------------------
    const hudCanvas = document.createElement('canvas');
    hudCanvas.width = 660;
    hudCanvas.height = 104;
    const hctx = hudCanvas.getContext('2d');
    const hudTex = track(new THREE.CanvasTexture(hudCanvas));
    hudTex.colorSpace = THREE.SRGBColorSpace;

    const hudMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.0, 0.158)),
      track(new THREE.MeshBasicMaterial({
        map: hudTex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }))
    );
    hudMesh.renderOrder = 30;
    camera.add(hudMesh);

    function layoutCameraAttachments() {
      const dist = 1.2;
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * dist;
      const halfW = halfH * camera.aspect;

      glazeMesh.scale.set(halfW * 1.05, halfH * 1.05, 1);
      glazeMesh.position.set(0, 0, -dist + 0.02);

      const scale = (halfW * 1.88) / 1.0;
      hudMesh.scale.setScalar(scale);
      hudMesh.position.set(0, halfH * 0.83, -dist);
    }
    layoutCameraAttachments();

    let lastHudKey = '';
    function drawHud(cutTitle, clipInfo) {
      const key = `${cutTitle}|${clipInfo}`;
      if (key === lastHudKey) return;
      lastHudKey = key;

      const w = hudCanvas.width;
      const h = hudCanvas.height;
      hctx.clearRect(0, 0, w, h);

      hctx.fillStyle = 'rgba(15, 18, 28, 0.76)';
      hctx.beginPath();
      hctx.roundRect(10, 8, w - 20, h - 16, 16);
      hctx.fill();

      hctx.fillStyle = '#fbbf24';
      hctx.font = '800 22px "Pretendard", sans-serif';
      hctx.textAlign = 'left';
      hctx.textBaseline = 'middle';
      hctx.fillText(`POC-2 v2  ${cutTitle}`, 26, 36);

      hctx.fillStyle = '#e2e8f0';
      hctx.font = '600 18px "Pretendard", monospace';
      hctx.fillText(clipInfo, 26, 70);

      hudTex.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    // 4. Load 2 Real Mocap/Keyframe GLB Actors + PBR Metalness Fix
    // ------------------------------------------------------------------
    const loader = new GLTFLoader();
    let isDisposed = false;
    const actors = { xbot: null, robot: null };

    function applyGoldenHourPbrFix(root) {
      const warmTint = new THREE.Color('#f2d6c0');
      root.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat) => {
          // Clamp high PBR metalness so models without an envMap never render pitch black!
          if (typeof mat.metalness === 'number') {
            mat.metalness = Math.min(mat.metalness, 0.18);
          }
          if (typeof mat.roughness === 'number') {
            mat.roughness = Math.max(mat.roughness, 0.55);
          }
          if (mat.color) {
            const hsl = {};
            mat.color.getHSL(hsl);
            mat.color.setHSL(hsl.h, hsl.s * 0.82, Math.max(hsl.l, 0.14));
            mat.color.multiply(warmTint);
          }
          mat.needsUpdate = true;
        });
      });
    }

    function setupActor(key, url, targetHeight) {
      loader.load(url, (gltf) => {
        if (isDisposed) return;
        const root = gltf.scene;
        root.traverse((obj) => {
          obj.frustumCulled = false;
        });

        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = size.y > 0.001 ? targetHeight / size.y : 1;
        root.scale.setScalar(scale);

        applyGoldenHourPbrFix(root);

        const container = new THREE.Group();
        container.position.y = FLOOR_Y;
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
          if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
            if ('Angry' in obj.morphTargetDictionary) faceMesh = obj;
          }
        });

        actors[key] = { container, root, mixer, actions, faceMesh };
        if (actors.xbot && actors.robot) {
          onStatus?.('POC-2 v2 준비 완료 (9:16 화각 + PBR 조명 보정)');
        }
      });
    }

    setupActor('xbot', './assets/models/Xbot.glb', 1.48);
    setupActor('robot', './assets/models/RobotExpressive.glb', 1.32);

    // Deterministic crossfade helper: smoothly blends clip A -> clip B over fadeSec
    function blendClips(actor, clipA, clipB, localT, switchAt, fadeSec = 0.28, timeScale = 1.0) {
      if (!actor) return;
      const wB = fadeSec > 0 ? clamp01((localT - switchAt) / fadeSec) : (localT >= switchAt ? 1 : 0);
      const wA = 1 - wB;
      for (const [name, act] of Object.entries(actor.actions)) {
        if (name === clipA && name === clipB) {
          act.setEffectiveWeight(1);
        } else if (name === clipA) {
          act.setEffectiveWeight(wA);
        } else if (name === clipB) {
          act.setEffectiveWeight(wB);
        } else {
          act.setEffectiveWeight(0);
        }
      }
      actor.mixer.setTime(localT * timeScale);
    }

    function setRobotFace(actor, exprs) {
      if (!actor?.faceMesh) return;
      const dict = actor.faceMesh.morphTargetDictionary;
      const infl = actor.faceMesh.morphTargetInfluences;
      for (const k of Object.keys(dict)) infl[dict[k]] = exprs[k] || 0;
    }

    function setCameraFov(fov) {
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
        layoutCameraAttachments();
      }
    }

    // ------------------------------------------------------------------
    // 5. 10-Second 4-Cut Rooftop Comedy Beat (Proper 9:16 Portrait Framing!)
    // ------------------------------------------------------------------
    return {
      scene,
      camera,
      update(t, dt) {
        const { xbot, robot } = actors;

        // Drift sunset dust
        const pos = pGeo.attributes.position;
        for (let i = 0; i < particleCount; i++) {
          let px = pos.getX(i) + dt * (0.07 + (i % 3) * 0.025);
          let py = pos.getY(i) + Math.sin(t * 1.1 + pPhases[i]) * dt * 0.045;
          if (px > 1.7) px = -1.7;
          if (py > FLOOR_Y + 2.8) py = FLOOR_Y + 0.3;
          pos.setXY(i, px, py);
        }
        pos.needsUpdate = true;

        setRobotFace(robot, {});

        // ============================================================
        // CUT 1 (0.0s – 2.5s): WS 2-Shot Establishing Push-In (4.6m -> 4.1m)
        // Both actors comfortably inside 9:16 horizontal frame!
        // ============================================================
        if (t < 2.5) {
          const lt = t;
          const u = easeInOutCubic(lt / 2.5);

          if (xbot) {
            const walkU = easeInOutCubic(lt / 1.4);
            xbot.container.position.set(lerp(-1.15, -0.42, walkU), FLOOR_Y, lerp(0.1, 0.0, walkU));
            xbot.container.rotation.y = lerp(1.15, 0.55, easeInOutCubic((lt - 0.95) / 0.55));
            blendClips(xbot, 'walk', 'idle', lt, 1.28, 0.3, 1.15);
          }
          if (robot) {
            robot.container.position.set(0.42, FLOOR_Y, -0.04);
            robot.container.rotation.y = -0.45;
            blendClips(robot, 'Wave', 'Idle', lt, 1.55, 0.3, 1.1);
          }

          const yaw = THREE.MathUtils.degToRad(lerp(-5.0, 1.0, u));
          const rad = lerp(4.6, 4.05, u);
          setCameraFov(40);
          camera.position.set(Math.sin(yaw) * rad, 0.95, Math.cos(yaw) * rad);
          camera.lookAt(0, FLOOR_Y + 0.88, 0);
          camera.rotation.z = 0;

          drawHud('CUT 1/4  WS 투샷 푸시인', 'Xbot: walk→idle (0.3s)  |  Robot: Wave→Idle');
        }

        // ============================================================
        // CUT 2 (2.5s – 5.0s): MS Two-Shot Confrontation (3.65m -> 3.35m)
        // ============================================================
        else if (t < 5.0) {
          const lt = t - 2.5;
          const u = easeInOutCubic(lt / 2.5);

          if (xbot) {
            xbot.container.position.set(-0.4, FLOOR_Y, 0.0);
            xbot.container.rotation.y = 0.72;
            blendClips(xbot, 'agree', 'headShake', lt, 1.15, 0.28, 1.2);
          }
          if (robot) {
            robot.container.position.set(0.4, FLOOR_Y, -0.04);
            robot.container.rotation.y = -0.78;
            setRobotFace(robot, { Angry: 1 });
            blendClips(robot, 'No', 'Punch', lt, 1.25, 0.22, 1.15);
          }

          const impact = lt > 1.48 && lt < 1.88 ? Math.sin((lt - 1.48) * 58) * (1 - (lt - 1.48) / 0.4) * 0.045 : 0;

          const yaw = THREE.MathUtils.degToRad(lerp(2.0, 7.5, u));
          const rad = lerp(3.65, 3.35, u);
          setCameraFov(38);
          camera.position.set(Math.sin(yaw) * rad + impact, 1.02 + impact * 0.6, Math.cos(yaw) * rad);
          camera.lookAt(0.0, FLOOR_Y + 0.96, -0.02);
          camera.rotation.z = impact * 0.35;

          drawHud('CUT 2/4  MS 투샷 + 임팩트 쉐이크', 'Xbot: agree→headShake  |  Robot: No→Punch');
        }

        // ============================================================
        // CUT 3 (5.0s – 7.5s): 1-Actor Hero CU Zoom-Punch!
        // In 9:16 portrait, CU centers cleanly on Robot's reaction (Yes -> Jump)
        // ============================================================
        else if (t < 7.5) {
          const lt = t - 5.0;
          const u = easeInOutCubic(lt / 2.5);

          if (xbot) {
            xbot.container.position.set(-0.55, FLOOR_Y, 0.05);
            xbot.container.rotation.y = 0.55;
            blendClips(xbot, 'sad_pose', 'agree', lt, 1.5, 0.3, 1.0);
          }
          if (robot) {
            robot.container.position.set(0.32, FLOOR_Y, -0.02);
            robot.container.rotation.y = -0.22;
            setRobotFace(robot, { Surprised: lt < 1.1 ? 1 : 0 });
            blendClips(robot, 'Yes', 'Jump', lt, 1.05, 0.25, 1.1);
          }

          // Crisp Zoom-Punch centered directly on Robot (x = 0.32)!
          const punch = easeOutBack(lt / 0.32);
          const fov = lerp(38, 30, punch);
          setCameraFov(fov);

          const entryShake = lt < 0.24 ? Math.sin(lt * 70) * (1 - lt / 0.24) * 0.025 : 0;

          const yaw = THREE.MathUtils.degToRad(lerp(4.0, -3.0, u));
          const rad = 2.65;
          const focusX = 0.32;
          camera.position.set(focusX + Math.sin(yaw) * rad + entryShake, 1.04 + entryShake * 0.5, Math.cos(yaw) * rad);
          camera.lookAt(focusX, FLOOR_Y + 0.98, -0.02);
          camera.rotation.z = -0.02 + entryShake * 0.25;

          drawHud('CUT 3/4  1인 CU 줌펀치 리액션', 'Robot 단독 포커스: Yes→Jump (FOV 38°→30°)');
        }

        // ============================================================
        // CUT 4 (7.5s – 10.0s): WS Pull-Back Celebration (3.7m -> 4.4m)
        // ============================================================
        else {
          const lt = t - 7.5;
          const u = easeInOutCubic(lt / 2.5);

          if (xbot) {
            xbot.container.position.set(-0.42, FLOOR_Y, 0.0);
            xbot.container.rotation.y = 0.25;
            blendClips(xbot, 'agree', 'idle', lt, 1.4, 0.3, 1.25);
          }
          if (robot) {
            robot.container.position.set(0.42, FLOOR_Y, -0.04);
            robot.container.rotation.y = -0.18;
            blendClips(robot, 'Dance', 'ThumbsUp', lt, 1.35, 0.28, 1.15);
          }

          const yaw = THREE.MathUtils.degToRad(lerp(-4.0, 4.0, u));
          const rad = lerp(3.7, 4.45, u);
          setCameraFov(40);
          camera.position.set(Math.sin(yaw) * rad, lerp(0.95, 1.08, u), Math.cos(yaw) * rad);
          camera.lookAt(0, FLOOR_Y + 0.9, 0);
          camera.rotation.z = 0;

          drawHud('CUT 4/4  WS 풀백 피날레', 'Xbot: agree→idle  |  Robot: Dance→ThumbsUp');
        }

        // Keep grounded shadows locked under each actor
        if (xbot) {
          xbotShadow.position.x = xbot.container.position.x + 0.1;
          xbotShadow.position.z = xbot.container.position.z + 0.14;
        }
        if (robot) {
          robotShadow.position.x = robot.container.position.x + 0.1;
          robotShadow.position.z = robot.container.position.z + 0.14;
        }
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        layoutCameraAttachments();
      },
      dispose() {
        isDisposed = true;
        disposables.forEach((d) => d.dispose?.());
      },
    };
  },
};
