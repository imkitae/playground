import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const BG_LAYER_URL = './assets/poc/poc-bg-rooftop.webp';
const FG_LAYER_URL = './assets/poc/poc-fg-railing.webp';

export default {
  id: 'poc-shorts',
  title: 'POC-1. 2.5D 노을 옥상 + VRM 융합 검증',
  subtitle: '나노바나나3 9:16 배경/전경 투명 레이어 + VRM 1.0 캐릭터 색온도·림라이트·카메라 패럴랙스 한계각(±5°/±11°/±18°) 실측',
  duration: 10,
  tags: ['poc-1', '2.5d-layers', 'vrm-1.0', 'parallax'],
  accent: '#fb923c',

  create({ THREE, width, height, onStatus }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#2a1c2e');

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 1.38, 2.85);
    camera.lookAt(0, 1.26, 0);
    scene.add(camera);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // ------------------------------------------------------------------
    // 1. Golden-Hour Matched Lighting (Key + Sunset Back Rim + Bounce)
    // ------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight('#ffd5ae', '#6f5568', 1.2);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#ffbe85', 1.35);
    keyLight.position.set(1.6, 2.5, 2.4);
    scene.add(keyLight);

    // Warm sunset backlight rim to blend VRM silhouette into the sunset sky
    const rimLight = new THREE.DirectionalLight('#ff863b', 1.85);
    rimLight.position.set(-0.5, 2.4, -2.6);
    scene.add(rimLight);

    // ------------------------------------------------------------------
    // 2. 2.5D Layered Background (Z = -5.5) & Transparent Foreground (Z = +1.35)
    // ------------------------------------------------------------------
    const texLoader = new THREE.TextureLoader();

    const bgTex = track(texLoader.load(BG_LAYER_URL));
    bgTex.colorSpace = THREE.SRGBColorSpace;
    const bgPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(6.0, 10.66)),
      track(new THREE.MeshBasicMaterial({
        map: bgTex,
        toneMapped: false,
      }))
    );
    bgPlane.position.set(0, 1.65, -5.5);
    scene.add(bgPlane);

    const fgTex = track(texLoader.load(FG_LAYER_URL));
    fgTex.colorSpace = THREE.SRGBColorSpace;
    const fgPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.95, 3.47)),
      track(new THREE.MeshBasicMaterial({
        map: fgTex,
        transparent: true,
        alphaTest: 0.01,
        depthWrite: false,
        toneMapped: false,
      }))
    );
    fgPlane.position.set(0, 1.24, 1.35);
    fgPlane.renderOrder = 10;
    scene.add(fgPlane);

    // Subtle soft contact shadow disc under character's feet (Y = 0)
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    const grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(38, 20, 18, 0.55)');
    grad.addColorStop(0.55, 'rgba(38, 20, 18, 0.22)');
    grad.addColorStop(1, 'rgba(38, 20, 18, 0.0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = track(new THREE.CanvasTexture(shadowCanvas));
    const contactShadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.95, 0.95)),
      track(new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      }))
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.005, 0);
    scene.add(contactShadow);

    // ------------------------------------------------------------------
    // 3. Shared 3D Atmospheric Dust / Sunset Petals (Bridges BG <-> VRM <-> FG)
    // ------------------------------------------------------------------
    const particleCount = 42;
    const pPositions = new Float32Array(particleCount * 3);
    const pPhases = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3 + 0] = (Math.random() - 0.5) * 3.2;
      pPositions[i * 3 + 1] = 0.2 + Math.random() * 2.6;
      pPositions[i * 3 + 2] = -2.2 + Math.random() * 3.8;
      pPhases[i] = Math.random() * Math.PI * 2;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = track(new THREE.PointsMaterial({
      color: '#ffd7a8',
      size: 0.042,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    const dustPoints = new THREE.Points(pGeo, pMat);
    scene.add(dustPoints);

    // ------------------------------------------------------------------
    // 4. Compact Top-Center PoC Diagnostic HUD (Angle & Phase Readout)
    // ------------------------------------------------------------------
    const hudCanvas = document.createElement('canvas');
    hudCanvas.width = 640;
    hudCanvas.height = 96;
    const hctx = hudCanvas.getContext('2d');
    const hudTex = track(new THREE.CanvasTexture(hudCanvas));
    hudTex.colorSpace = THREE.SRGBColorSpace;

    const hudMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.0, 0.15)),
      track(new THREE.MeshBasicMaterial({
        map: hudTex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }))
    );
    hudMesh.renderOrder = 30;
    camera.add(hudMesh);

    function layoutHud() {
      const dist = 1.2;
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * dist;
      const halfW = halfH * camera.aspect;
      const scale = (halfW * 1.88) / 1.0;
      hudMesh.scale.setScalar(scale);
      hudMesh.position.set(0, halfH * 0.84, -dist);
    }
    layoutHud();

    let lastHudTick = -1;
    function drawHud(phaseLabel, yawDeg, distZ) {
      const w = hudCanvas.width;
      const h = hudCanvas.height;
      hctx.clearRect(0, 0, w, h);

      hctx.fillStyle = 'rgba(15, 18, 28, 0.74)';
      hctx.beginPath();
      hctx.roundRect(10, 8, w - 20, h - 16, 16);
      hctx.fill();

      hctx.fillStyle = '#fb923c';
      hctx.font = '800 22px "Pretendard", sans-serif';
      hctx.textAlign = 'left';
      hctx.textBaseline = 'middle';
      hctx.fillText(`POC-1  ${phaseLabel}`, 28, 36);

      hctx.fillStyle = '#e2e8f0';
      hctx.font = '600 18px "Pretendard", monospace';
      const sign = yawDeg >= 0 ? '+' : '';
      hctx.fillText(`Yaw ${sign}${yawDeg.toFixed(1)}°  |  Cam Z ${distZ.toFixed(2)}m  |  BG -5.5m / FG +1.35m`, 28, 66);

      hudTex.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    // 5. VRM 1.0 Character Loader
    // ------------------------------------------------------------------
    let activeVrm = null;
    let isDisposed = false;
    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0, 1.38, 2.8);
    scene.add(lookAtTarget);

    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    function loadVrmFromUrl(url, label = 'VRM 1.0 기본 캐릭터') {
      onStatus?.(`VRM 로딩 중: ${label}...`);
      loader.load(
        url,
        (gltf) => {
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

          vrm.scene.traverse((obj) => {
            obj.frustumCulled = false;
          });
          if (vrm.lookAt) vrm.lookAt.target = lookAtTarget;

          scene.add(vrm.scene);
          activeVrm = vrm;
          onStatus?.(`POC-1 준비 완료: ${label}`);
        },
        undefined,
        (err) => {
          console.error(err);
          onStatus?.(`VRM 로드 실패: ${err.message || err}`);
        }
      );
    }

    loadVrmFromUrl('./assets/models/vrm-hero.vrm', 'VRM1_Constraint_Twist_Sample.vrm');

    function setBone(name, rx = 0, ry = 0, rz = 0) {
      const b = activeVrm?.humanoid?.getNormalizedBoneNode(name);
      if (b) b.rotation.set(rx, ry, rz);
    }

    drawHud('1/3 안전각 패럴랙스 (±5°)', 0, 2.85);

    return {
      scene,
      camera,
      loadCustomVrm(blobUrl, filename) {
        loadVrmFromUrl(blobUrl, filename);
      },
      update(t, dt) {
        // 3-phase 10s camera parallax evaluation loop
        let yawDeg = 0;
        let radius = 2.85;
        let camY = 1.36;
        let phaseLabel = '';

        if (t < 3.5) {
          const u = t / 3.5;
          yawDeg = Math.sin(u * Math.PI * 2) * 5.0;
          radius = 2.95 - u * 0.35; // gentle push-in
          camY = 1.36 + Math.sin(u * Math.PI) * 0.03;
          phaseLabel = '1/3 안전각 패럴랙스 (±5°)';
        } else if (t < 7.0) {
          const u = (t - 3.5) / 3.5;
          yawDeg = Math.sin(u * Math.PI * 2) * 11.0;
          radius = 2.60;
          camY = 1.38 + Math.cos(u * Math.PI * 2) * 0.04;
          phaseLabel = '2/3 중강도 오빗 (±11°)';
        } else {
          const u = (t - 7.0) / 3.0;
          yawDeg = Math.sin(u * Math.PI * 2) * 18.0;
          radius = 2.75;
          camY = 1.35;
          phaseLabel = '3/3 한계각 스트레스 (±18°)';
        }

        const yawRad = THREE.MathUtils.degToRad(yawDeg);
        camera.position.set(Math.sin(yawRad) * radius, camY, Math.cos(yawRad) * radius);
        camera.lookAt(0, 1.24, 0);
        lookAtTarget.position.copy(camera.position);

        // Update HUD at ~15Hz
        const tick = Math.floor(t * 15);
        if (tick !== lastHudTick) {
          lastHudTick = tick;
          drawHud(phaseLabel, yawDeg, camera.position.z);
        }

        // Drift sunset dust particles gently across the scene
        const pos = pGeo.attributes.position;
        for (let i = 0; i < particleCount; i++) {
          let px = pos.getX(i) + dt * (0.09 + (i % 3) * 0.03);
          let py = pos.getY(i) + Math.sin(t * 1.3 + pPhases[i]) * dt * 0.06;
          if (px > 1.7) px = -1.7;
          if (py > 2.8) py = 0.25;
          pos.setXY(i, px, py);
        }
        pos.needsUpdate = true;

        if (!activeVrm) return;

        // Gentle rooftop breeze idle posture
        setBone('spine', Math.sin(t * 1.2) * 0.025, Math.sin(t * 0.7) * 0.04, Math.sin(t * 0.9) * 0.015);
        setBone('head', -0.03 + Math.sin(t * 1.1) * 0.025, Math.sin(t * 0.85) * 0.08, Math.sin(t * 1.4) * 0.04);
        setBone('leftUpperArm', -0.06, 0, -1.18 + Math.sin(t * 1.3) * 0.03);
        setBone('rightUpperArm', -0.06, 0, 1.18 - Math.sin(t * 1.3 + 0.5) * 0.03);
        setBone('leftLowerArm', 0, 0.22, 0);
        setBone('rightLowerArm', 0, -0.22, 0);

        const em = activeVrm.expressionManager;
        if (em) {
          const blinkPhase = t % 3.4;
          const blink = blinkPhase > 3.26 ? Math.sin(((blinkPhase - 3.26) / 0.14) * Math.PI) : 0;
          em.setValue('blink', blink);
          em.setValue('happy', 0.26);
        }

        activeVrm.update(dt);
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        layoutHud();
      },
      dispose() {
        isDisposed = true;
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
