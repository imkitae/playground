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
  title: 'POC-2 v3. 비대칭 5컷 리듬 + 배경 고정 패럴랙스',
  subtitle: '바닥 미끄러짐 제거(횡이동 ≤2° · 광축 돌리 중심) + 비대칭 편집 템포(2.8s→1.9s→1.2s→1.7s→2.4s) 검증',
  duration: 10,
  tags: ['poc-2', 'asymmetric-cuts', 'dolly-lock', 'mocap-blend'],
  accent: '#f59e0b',

  create({ THREE, width, height, onStatus }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#2c1d2c');
    scene.fog = new THREE.FogExp2('#c9876b', 0.018);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 1.0, 4.4);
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

    const fillLight = new THREE.DirectionalLight('#ffdfc4', 0.72);
    fillLight.position.set(-1.2, 1.5, 4.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#ff8440', 1.45);
    rimLight.position.set(-0.6, 2.4, -2.8);
    scene.add(rimLight);

    // ------------------------------------------------------------------
    // 2. 2.5D Rooftop Background (Pushed Deeper to Z=-9.5 so Floor Never Skates!)
    // ------------------------------------------------------------------
    const texLoader = new THREE.TextureLoader();

    const bgTex = track(texLoader.load(BG_LAYER_URL));
    bgTex.colorSpace = THREE.SRGBColorSpace;
    const bgPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(10.8, 19.2)),
      track(new THREE.MeshBasicMaterial({ map: bgTex, toneMapped: false, fog: false }))
    );
    // Deeper Z = -9.5m minimizes lateral floor-sliding while keeping clean dolly depth
    bgPlane.position.set(0, 3.65, -9.5);
    scene.add(bgPlane);

    const fgTex = track(texLoader.load(FG_LAYER_URL));
    fgTex.colorSpace = THREE.SRGBColorSpace;
    const fgPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(3.2, 5.68)),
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
    fgPlane.position.set(0, 0.78, 1.55);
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
    // 3. Top-Center PoC-2 Cut & Rhythm HUD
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
      hctx.fillText(`POC-2 v3  ${cutTitle}`, 26, 36);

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
          if (typeof mat.metalness === 'number') mat.metalness = Math.min(mat.metalness, 0.18);
          if (typeof mat.roughness === 'number') mat.roughness = Math.max(mat.roughness, 0.55);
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
          onStatus?.('POC-2 v3 준비 완료 (비대칭 5컷 + 광축 돌리 고정)');
        }
      });
    }

    setupActor('xbot', './assets/models/Xbot.glb', 1.48);
    setupActor('robot', './assets/models/RobotExpressive.glb', 1.32);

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
    // 5. 10-Second ASYMMETRIC 5-Cut Cadence (2.8s -> 1.9s -> 1.2s -> 1.7s -> 2.4s)
    //    Optical-axis dolly moves (<= 2 deg yaw) so 2.5D floor stays 100% planted!
    // ------------------------------------------------------------------
    return {
      scene,
      camera,
      update(t, dt) {
        const { xbot, robot } = actors;

        // Drift sunset dust
        const pos = pGeo.attributes.position;
        for (let i = 0; i < particleCount; i++) {
          let px = pos.getX(i) + dt * (0.06 + (i % 3) * 0.02);
          let py = pos.getY(i) + Math.sin(t * 1.1 + pPhases[i]) * dt * 0.04;
          if (px > 1.7) px = -1.7;
          if (py > FLOOR_Y + 2.8) py = FLOOR_Y + 0.3;
          pos.setXY(i, px, py);
        }
        pos.needsUpdate = true;

        setRobotFace(robot, {});

        // ============================================================
        // CUT 1 (0.0s – 2.8s | 2.8s): Setup WS — Smooth Straight Dolly Push-In
        // ============================================================
        if (t < 2.8) {
          const lt = t;
          const u = easeInOutCubic(lt / 2.8);

          if (xbot) {
            const walkU = easeInOutCubic(lt / 1.55);
            xbot.container.position.set(lerp(-1.12, -0.42, walkU), FLOOR_Y, lerp(0.08, 0.0, walkU));
            xbot.container.rotation.y = lerp(1.15, 0.55, easeInOutCubic((lt - 1.05) / 0.55));
            blendClips(xbot, 'walk', 'idle', lt, 1.42, 0.3, 1.15);
          }
          if (robot) {
            robot.container.position.set(0.42, FLOOR_Y, -0.04);
            robot.container.rotation.y = -0.45;
            blendClips(robot, 'Wave', 'Idle', lt, 1.75, 0.32, 1.1);
          }

          // Optical-axis dolly only (tiny 1.2° drift) -> zero floor sliding!
          const yaw = THREE.MathUtils.degToRad(lerp(-0.8, 0.8, u));
          const rad = lerp(4.65, 4.05, u);
          setCameraFov(40);
          camera.position.set(Math.sin(yaw) * rad, lerp(0.92, 0.98, u), Math.cos(yaw) * rad);
          camera.lookAt(0, FLOOR_Y + 0.88, 0);
          camera.rotation.z = 0;

          drawHud('CUT 1/5 (2.8s)  WS 정면 돌리', 'Xbot: walk→idle  |  Robot: Wave→Idle');
        }

        // ============================================================
        // CUT 2 (2.8s – 4.7s | 1.9s): Escalation MS Two-Shot — Tight Static/Push
        // ============================================================
        else if (t < 4.7) {
          const lt = t - 2.8;
          const u = easeInOutCubic(lt / 1.9);

          if (xbot) {
            xbot.container.position.set(-0.4, FLOOR_Y, 0.0);
            xbot.container.rotation.y = 0.72;
            blendClips(xbot, 'agree', 'headShake', lt, 0.95, 0.26, 1.25);
          }
          if (robot) {
            robot.container.position.set(0.4, FLOOR_Y, -0.04);
            robot.container.rotation.y = -0.78;
            setRobotFace(robot, { Angry: 1 });
            blendClips(robot, 'No', 'No', lt, 0, 0, 1.2);
          }

          setCameraFov(37);
          const rad = lerp(3.65, 3.42, u);
          camera.position.set(0.04, 1.0, rad);
          camera.lookAt(0.0, FLOOR_Y + 0.95, -0.02);
          camera.rotation.z = 0;

          drawHud('CUT 2/5 (1.9s)  MS 갈등 투샷', 'Xbot: agree→headShake  |  Robot: Angry No');
        }

        // ============================================================
        // CUT 3 (4.7s – 5.9s | 1.2s): Fast Impact Beat! Punch + Micro-Shake
        // Short 1.2s punch cut breaks any mechanical rhythm!
        // ============================================================
        else if (t < 5.9) {
          const lt = t - 4.7;

          if (xbot) {
            xbot.container.position.set(-0.42, FLOOR_Y, 0.02);
            xbot.container.rotation.y = 0.65;
            blendClips(xbot, 'headShake', 'sad_pose', lt, 0.42, 0.2, 1.15);
          }
          if (robot) {
            robot.container.position.set(0.36, FLOOR_Y, -0.02);
            robot.container.rotation.y = -0.75;
            setRobotFace(robot, { Angry: 1 });
            blendClips(robot, 'Punch', 'Punch', lt, 0, 0, 1.35);
          }

          // Quick zoom-in + crisp impact shake on the punch apex (lt ~ 0.35s)
          const impact = lt > 0.25 && lt < 0.65 ? Math.sin((lt - 0.25) * 65) * (1 - (lt - 0.25) / 0.4) * 0.045 : 0;
          setCameraFov(lerp(34, 30.5, easeOutBack(lt / 0.28)));
          camera.position.set(0.08 + impact, 1.02 + impact * 0.6, 3.1);
          camera.lookAt(0.05, FLOOR_Y + 0.96, -0.02);
          camera.rotation.z = -0.025 + impact * 0.35;

          drawHud('CUT 3/5 (1.2s!)  임팩트 펀치 컷', '짧은 1.2초 펀치 컷 + 타격 쉐이크');
        }

        // ============================================================
        // CUT 4 (5.9s – 7.6s | 1.7s): 1-Actor CU Reaction Twist (Zoom-Punch)
        // ============================================================
        else if (t < 7.6) {
          const lt = t - 5.9;
          const u = easeInOutCubic(lt / 1.7);

          if (xbot) {
            xbot.container.position.set(-0.55, FLOOR_Y, 0.05);
            xbot.container.rotation.y = 0.55;
            blendClips(xbot, 'sad_pose', 'agree', lt, 1.0, 0.25, 1.0);
          }
          if (robot) {
            robot.container.position.set(0.32, FLOOR_Y, -0.02);
            robot.container.rotation.y = -0.18;
            setRobotFace(robot, { Surprised: lt < 0.7 ? 1 : 0 });
            blendClips(robot, 'Yes', 'Jump', lt, 0.65, 0.22, 1.15);
          }

          const punch = easeOutBack(lt / 0.28);
          setCameraFov(lerp(37, 29.5, punch));
          const focusX = 0.32;
          camera.position.set(focusX + lerp(0.06, -0.04, u), 1.04, lerp(2.72, 2.55, u));
          camera.lookAt(focusX, FLOOR_Y + 0.98, -0.02);
          camera.rotation.z = 0;

          drawHud('CUT 4/5 (1.7s)  1인 CU 반전 리액션', 'Robot 단독 줌펀치: Yes→Jump');
        }

        // ============================================================
        // CUT 5 (7.6s – 10.0s | 2.4s): Payoff WS Pull-Back Finale
        // ============================================================
        else {
          const lt = t - 7.6;
          const u = easeInOutCubic(lt / 2.4);

          if (xbot) {
            xbot.container.position.set(-0.42, FLOOR_Y, 0.0);
            xbot.container.rotation.y = 0.22;
            blendClips(xbot, 'agree', 'idle', lt, 1.35, 0.3, 1.25);
          }
          if (robot) {
            robot.container.position.set(0.42, FLOOR_Y, -0.04);
            robot.container.rotation.y = -0.15;
            blendClips(robot, 'Dance', 'ThumbsUp', lt, 1.25, 0.28, 1.15);
          }

          setCameraFov(40);
          const rad = lerp(3.8, 4.55, u);
          camera.position.set(0, lerp(0.95, 1.06, u), rad);
          camera.lookAt(0, FLOOR_Y + 0.9, 0);
          camera.rotation.z = 0;

          drawHud('CUT 5/5 (2.4s)  WS 풀백 피날레', 'Xbot: agree→idle  |  Robot: Dance→ThumbsUp');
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
