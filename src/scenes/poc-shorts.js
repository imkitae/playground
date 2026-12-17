import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const SKY_HORIZON_URL = './assets/poc/poc-sky-horizon.webp';

// True 3D stage floor at Y = 0 -> 100% locked under actor feet at EVERY camera angle!
const FLOOR_Y = 0;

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
  title: 'POC-2 v4. 원경 하늘 2D + 단순 3D 무대 + 비대칭 5컷',
  subtitle: '아주 먼 원경(하늘·산·시티라인)만 그림 사용 + 중경·바닥은 안개 낀 단순 3D 박스 세트로 100% 카메라 싱크 검증',
  duration: 10,
  tags: ['poc-2', '3d-stage', 'sky-backdrop', 'asymmetric-cuts'],
  accent: '#f59e0b',

  create({ THREE, width, height, onStatus }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#c9886e');
    // Warm golden-hour exponential fog softens distant 3D boxes into a hazy, dreamy background!
    scene.fog = new THREE.FogExp2('#df9c76', 0.044);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    camera.position.set(0, 1.25, 4.4);
    scene.add(camera);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // ------------------------------------------------------------------
    // 1. Golden-Hour Lighting (Balanced Key + Front Fill + Sunset Rim)
    // ------------------------------------------------------------------
    scene.add(new THREE.HemisphereLight('#ffd8b5', '#6e4e5c', 1.15));

    const keyLight = new THREE.DirectionalLight('#ffbe86', 1.15);
    keyLight.position.set(2.2, 3.4, 3.0);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#ffe1c8', 0.68);
    fillLight.position.set(-1.5, 1.6, 4.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#ff8440', 1.55);
    rimLight.position.set(-0.6, 2.6, -3.2);
    scene.add(rimLight);

    // ------------------------------------------------------------------
    // 2. FAR SKY / HORIZON ONLY (Curved Panoramic Backdrop, R = 34m, fog: false)
    //    No painted floor! Camera can orbit/crane freely with zero mismatch!
    // ------------------------------------------------------------------
    const texLoader = new THREE.TextureLoader();
    const skyTex = track(texLoader.load(SKY_HORIZON_URL));
    skyTex.colorSpace = THREE.SRGBColorSpace;

    // Open-ended curved cylinder arc spanning 155 deg behind -Z
    const arcRad = THREE.MathUtils.degToRad(155);
    const skyGeo = track(new THREE.CylinderGeometry(34, 34, 34, 48, 1, true, Math.PI - arcRad / 2, arcRad));
    // Flip U horizontally so inside of cylinder reads cleanly
    skyGeo.scale(-1, 1, 1);
    const skyMesh = new THREE.Mesh(
      skyGeo,
      track(new THREE.MeshBasicMaterial({
        map: skyTex,
        side: THREE.FrontSide,
        toneMapped: false,
        fog: false,
      }))
    );
    skyMesh.position.set(0, 11.5, 0);
    scene.add(skyMesh);

    // ------------------------------------------------------------------
    // 3. TRUE 3D MINIMALIST ROOFTOP STAGE (Simple Stylized Boxes + Soft Fog)
    // ------------------------------------------------------------------
    // Subtle tiled warm concrete floor texture (Y = 0)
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

    // Minimalist rooftop materials (soft, muted warm twilight palette)
    const wallMat = track(new THREE.MeshLambertMaterial({ color: '#97746b' }));
    const wallCapMat = track(new THREE.MeshLambertMaterial({ color: '#b89080' }));
    const propMat = track(new THREE.MeshLambertMaterial({ color: '#7e6061' }));
    const railMat = track(new THREE.MeshLambertMaterial({ color: '#5c454a' }));
    const cityMatNear = track(new THREE.MeshLambertMaterial({ color: '#8a646e' }));
    const cityMatFar = track(new THREE.MeshLambertMaterial({ color: '#a07578' }));

    function addSimpleBox(w, h, d, x, y, z, mat) {
      const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
      mesh.position.set(x, y + h / 2, z);
      scene.add(mesh);
      return mesh;
    }

    // Back rooftop parapet wall (z = -2.3m) + coping cap
    addSimpleBox(11.0, 0.68, 0.34, 0, FLOOR_Y, -2.3, wallMat);
    addSimpleBox(11.1, 0.08, 0.42, 0, FLOOR_Y + 0.68, -2.3, wallCapMat);

    // Side parapet walls framing left/right
    addSimpleBox(0.34, 0.68, 8.0, -5.3, FLOOR_Y, 1.5, wallMat);
    addSimpleBox(0.34, 0.68, 8.0, 5.3, FLOOR_Y, 1.5, wallMat);

    // Simple 3D safety railing bars above back parapet
    addSimpleBox(10.8, 0.035, 0.035, 0, FLOOR_Y + 1.12, -2.3, railMat);
    addSimpleBox(10.8, 0.025, 0.025, 0, FLOOR_Y + 0.92, -2.3, railMat);
    for (let x = -4.8; x <= 4.8; x += 1.2) {
      addSimpleBox(0.035, 0.44, 0.035, x, FLOOR_Y + 0.72, -2.3, railMat);
    }

    // Simple minimalist rooftop structures (door shed right-back, AC box left-back)
    addSimpleBox(1.8, 2.35, 1.5, 2.85, FLOOR_Y, -2.55, wallMat);
    addSimpleBox(1.92, 0.12, 1.62, 2.85, FLOOR_Y + 2.35, -2.55, wallCapMat);
    addSimpleBox(0.85, 0.72, 0.52, -2.25, FLOOR_Y, -1.75, propMat);
    addSimpleBox(0.55, 0.48, 0.48, -1.52, FLOOR_Y, -1.85, wallCapMat);

    // Distant hazy minimalist city blocks (dissolved softly into golden-hour fog!)
    const cityBlocks = [
      [-11.5, 5.8, -13.5, 3.2, 3.0, cityMatNear],
      [-7.2, 4.2, -11.8, 2.8, 2.6, cityMatNear],
      [-3.8, 6.8, -15.5, 2.9, 2.8, cityMatFar],
      [-0.6, 4.9, -13.0, 3.0, 2.5, cityMatNear],
      [3.4, 7.6, -16.8, 3.4, 3.0, cityMatFar],
      [7.4, 5.2, -12.5, 2.8, 2.6, cityMatNear],
      [11.2, 6.4, -14.8, 3.2, 3.0, cityMatFar],
      [-8.8, 8.4, -20.5, 4.0, 3.5, cityMatFar],
      [0.8, 9.2, -22.0, 4.2, 3.6, cityMatFar],
      [8.5, 8.0, -21.0, 3.8, 3.4, cityMatFar],
    ];
    for (const [bx, bh, bz, bw, bd, mat] of cityBlocks) {
      addSimpleBox(bw, bh, bd, bx, FLOOR_Y - 5.2, bz, mat);
    }

    // Subtle unified sunset lens glaze over camera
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

    // Grounded directional contact shadows on the real 3D floor (Y = 0.005)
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
    const shadowMat = track(new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    }));
    const shadowGeo = track(new THREE.PlaneGeometry(0.95, 1.25));

    function makeContactShadow() {
      const m = new THREE.Mesh(shadowGeo, shadowMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = -0.35;
      m.position.y = FLOOR_Y + 0.006;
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
      pPositions[i * 3 + 0] = (Math.random() - 0.5) * 4.0;
      pPositions[i * 3 + 1] = 0.3 + Math.random() * 2.6;
      pPositions[i * 3 + 2] = -2.2 + Math.random() * 4.0;
      pPhases[i] = Math.random() * Math.PI * 2;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const dustPoints = new THREE.Points(
      pGeo,
      track(new THREE.PointsMaterial({
        color: '#ffd6a8',
        size: 0.042,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }))
    );
    scene.add(dustPoints);

    // ------------------------------------------------------------------
    // 4. Top-Center PoC-2 Cut & Rhythm HUD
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
      hctx.fillText(`POC-2 v4  ${cutTitle}`, 26, 36);

      hctx.fillStyle = '#e2e8f0';
      hctx.font = '600 18px "Pretendard", monospace';
      hctx.fillText(clipInfo, 26, 70);

      hudTex.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    // 5. Load 2 Real Mocap/Keyframe GLB Actors + Golden-Hour PBR Fix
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
          onStatus?.('POC-2 v4 준비 완료 (원경 2D 하늘 + 단순 3D 무대)');
        }
      });
    }

    setupActor('xbot', './assets/models/Xbot.glb', 1.56);
    setupActor('robot', './assets/models/RobotExpressive.glb', 1.38);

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
    // 6. 10-Second Asymmetric 5-Cut Cadence WITH TRUE 3D CAMERA MOTION!
    //    Because floor & stage are real 3D geometry, orbit/crane/low-angle sync 100%!
    // ------------------------------------------------------------------
    return {
      scene,
      camera,
      update(t, dt) {
        const { xbot, robot } = actors;

        const pos = pGeo.attributes.position;
        for (let i = 0; i < particleCount; i++) {
          let px = pos.getX(i) + dt * (0.06 + (i % 3) * 0.02);
          let py = pos.getY(i) + Math.sin(t * 1.1 + pPhases[i]) * dt * 0.04;
          if (px > 2.0) px = -2.0;
          if (py > 3.0) py = 0.3;
          pos.setXY(i, px, py);
        }
        pos.needsUpdate = true;

        setRobotFace(robot, {});

        // ============================================================
        // CUT 1 (0.0s – 2.8s | 2.8s): Setup WS — Smooth 3D Arc Push-In (-14° -> +4°)
        // ============================================================
        if (t < 2.8) {
          const lt = t;
          const u = easeInOutCubic(lt / 2.8);

          if (xbot) {
            const walkU = easeInOutCubic(lt / 1.55);
            xbot.container.position.set(lerp(-1.25, -0.46, walkU), FLOOR_Y, lerp(0.15, 0.0, walkU));
            xbot.container.rotation.y = lerp(1.15, 0.55, easeInOutCubic((lt - 1.05) / 0.55));
            blendClips(xbot, 'walk', 'idle', lt, 1.42, 0.3, 1.15);
          }
          if (robot) {
            robot.container.position.set(0.46, FLOOR_Y, -0.05);
            robot.container.rotation.y = -0.45;
            blendClips(robot, 'Wave', 'Idle', lt, 1.75, 0.32, 1.1);
          }

          const yaw = THREE.MathUtils.degToRad(lerp(-14, 4, u));
          const rad = lerp(4.7, 4.1, u);
          setCameraFov(40);
          camera.position.set(Math.sin(yaw) * rad, lerp(1.15, 1.32, u), Math.cos(yaw) * rad);
          camera.lookAt(0, 0.92, 0);
          camera.rotation.z = 0;

          drawHud('CUT 1/5 (2.8s)  3D 오빗 푸시인', '진짜 3D 바닥/난간 + 원경 노을 하늘');
        }

        // ============================================================
        // CUT 2 (2.8s – 4.7s | 1.9s): Escalation MS Two-Shot (+8° -> +18° Low-Angle)
        // ============================================================
        else if (t < 4.7) {
          const lt = t - 2.8;
          const u = easeInOutCubic(lt / 1.9);

          if (xbot) {
            xbot.container.position.set(-0.44, FLOOR_Y, 0.0);
            xbot.container.rotation.y = 0.72;
            blendClips(xbot, 'agree', 'headShake', lt, 0.95, 0.26, 1.25);
          }
          if (robot) {
            robot.container.position.set(0.44, FLOOR_Y, -0.04);
            robot.container.rotation.y = -0.78;
            setRobotFace(robot, { Angry: 1 });
            blendClips(robot, 'No', 'No', lt, 0, 0, 1.2);
          }

          const yaw = THREE.MathUtils.degToRad(lerp(8, 18, u));
          const rad = lerp(3.6, 3.3, u);
          setCameraFov(38);
          camera.position.set(Math.sin(yaw) * rad, 0.92, Math.cos(yaw) * rad);
          camera.lookAt(0.0, 1.02, -0.02);
          camera.rotation.z = 0;

          drawHud('CUT 2/5 (1.9s)  로우앵글 3D 투샷', 'Xbot: agree→headShake  |  Robot: Angry No');
        }

        // ============================================================
        // CUT 3 (4.7s – 5.9s | 1.2s): Fast Impact Beat! Punch + Micro-Shake
        // ============================================================
        else if (t < 5.9) {
          const lt = t - 4.7;

          if (xbot) {
            xbot.container.position.set(-0.45, FLOOR_Y, 0.02);
            xbot.container.rotation.y = 0.65;
            blendClips(xbot, 'headShake', 'sad_pose', lt, 0.42, 0.2, 1.15);
          }
          if (robot) {
            robot.container.position.set(0.38, FLOOR_Y, -0.02);
            robot.container.rotation.y = -0.75;
            setRobotFace(robot, { Angry: 1 });
            blendClips(robot, 'Punch', 'Punch', lt, 0, 0, 1.35);
          }

          const impact = lt > 0.25 && lt < 0.65 ? Math.sin((lt - 0.25) * 65) * (1 - (lt - 0.25) / 0.4) * 0.045 : 0;
          setCameraFov(lerp(35, 31, easeOutBack(lt / 0.28)));
          const yaw = THREE.MathUtils.degToRad(-12);
          camera.position.set(Math.sin(yaw) * 3.15 + impact, 1.1 + impact * 0.6, Math.cos(yaw) * 3.15);
          camera.lookAt(0.04, 1.02, -0.02);
          camera.rotation.z = -0.03 + impact * 0.35;

          drawHud('CUT 3/5 (1.2s!)  임팩트 펀치 컷', '짧은 1.2초 리버스 앵글 + 타격 쉐이크');
        }

        // ============================================================
        // CUT 4 (5.9s – 7.6s | 1.7s): 1-Actor CU Reaction Twist (Zoom-Punch)
        // ============================================================
        else if (t < 7.6) {
          const lt = t - 5.9;
          const u = easeInOutCubic(lt / 1.7);

          if (xbot) {
            xbot.container.position.set(-0.58, FLOOR_Y, 0.05);
            xbot.container.rotation.y = 0.55;
            blendClips(xbot, 'sad_pose', 'agree', lt, 1.0, 0.25, 1.0);
          }
          if (robot) {
            robot.container.position.set(0.34, FLOOR_Y, -0.02);
            robot.container.rotation.y = -0.18;
            setRobotFace(robot, { Surprised: lt < 0.7 ? 1 : 0 });
            blendClips(robot, 'Yes', 'Jump', lt, 0.65, 0.22, 1.15);
          }

          const punch = easeOutBack(lt / 0.28);
          setCameraFov(lerp(37, 29.5, punch));
          const focusX = 0.34;
          const yaw = THREE.MathUtils.degToRad(lerp(12, -8, u));
          const rad = lerp(2.7, 2.5, u);
          camera.position.set(focusX + Math.sin(yaw) * rad, 1.18, Math.cos(yaw) * rad);
          camera.lookAt(focusX, 1.04, -0.02);
          camera.rotation.z = 0;

          drawHud('CUT 4/5 (1.7s)  1인 CU 3D 오빗 반전', 'Robot 단독 줌펀치: Yes→Jump');
        }

        // ============================================================
        // CUT 5 (7.6s – 10.0s | 2.4s): Payoff WS Crane Pull-Back Finale
        // ============================================================
        else {
          const lt = t - 7.6;
          const u = easeInOutCubic(lt / 2.4);

          if (xbot) {
            xbot.container.position.set(-0.46, FLOOR_Y, 0.0);
            xbot.container.rotation.y = 0.22;
            blendClips(xbot, 'agree', 'idle', lt, 1.35, 0.3, 1.25);
          }
          if (robot) {
            robot.container.position.set(0.46, FLOOR_Y, -0.04);
            robot.container.rotation.y = -0.15;
            blendClips(robot, 'Dance', 'ThumbsUp', lt, 1.25, 0.28, 1.15);
          }

          setCameraFov(40);
          const yaw = THREE.MathUtils.degToRad(lerp(-10, 12, u));
          const rad = lerp(3.75, 4.6, u);
          camera.position.set(Math.sin(yaw) * rad, lerp(1.05, 1.65, u), Math.cos(yaw) * rad);
          camera.lookAt(0, 0.94, 0);
          camera.rotation.z = 0;

          drawHud('CUT 5/5 (2.4s)  WS 크레인 풀백 피날레', 'Xbot: agree→idle  |  Robot: Dance→ThumbsUp');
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
