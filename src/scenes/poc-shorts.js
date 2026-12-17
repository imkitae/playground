import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const BG_LAYER_URL = './assets/poc/poc-bg-rooftop.webp';
const FG_LAYER_URL = './assets/poc/poc-fg-railing.webp';

// Grounding offset so VRM feet visually sit on the concrete tiles of poc-bg-rooftop.webp
const VRM_BASE_Y = -0.28;

function easeInOutCubic(x) {
  const t = Math.max(0, Math.min(1, x));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export default {
  id: 'poc-shorts',
  title: 'POC-1 v2. 2.5D 노을 옥상 + VRM 융합 튜닝',
  subtitle: '캐릭터 채도/노을 색감 보정 · 옥상 바닥 접지(-0.28m) + 방향성 그림자 · 10° 이내 단방향 시네마틱 카메라 동선',
  duration: 10,
  tags: ['poc-1', 'color-grade', 'grounding', 'vrm-1.0'],
  accent: '#fb923c',

  create({ THREE, width, height, onStatus }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#2c1d2c');
    // Subtle warm sunset atmospheric haze shared across 3D depth
    scene.fog = new THREE.FogExp2('#c9876b', 0.032);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 1.08, 2.75);
    camera.lookAt(0, 0.96, 0);
    scene.add(camera);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // ------------------------------------------------------------------
    // 1. Muted Golden-Hour Lighting (Matched to Sunset Rooftop Exposure)
    // ------------------------------------------------------------------
    // Lower overall intensity & warmer hue so VRM doesn't look over-lit or neon-saturated
    const hemiLight = new THREE.HemisphereLight('#f0b990', '#5a414d', 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#f7ad77', 0.88);
    keyLight.position.set(1.5, 2.2, 2.0);
    scene.add(keyLight);

    // Sunset back-left rim light matching the sun's exact position in poc-bg-rooftop.webp
    const rimLight = new THREE.DirectionalLight('#ff8440', 1.25);
    rimLight.position.set(-0.6, 2.1, -2.5);
    scene.add(rimLight);

    // ------------------------------------------------------------------
    // 2. 2.5D Background (Shifted Up so Concrete Floor Meets VRM Feet) & FG Railing
    // ------------------------------------------------------------------
    const texLoader = new THREE.TextureLoader();

    const bgTex = track(texLoader.load(BG_LAYER_URL));
    bgTex.colorSpace = THREE.SRGBColorSpace;
    const bgPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(5.9, 10.48)),
      track(new THREE.MeshBasicMaterial({
        map: bgTex,
        toneMapped: false,
        fog: false,
      }))
    );
    // Raising bgPlane slightly aligns rooftop concrete tiles with VRM_BASE_Y (-0.28)
    bgPlane.position.set(0, 2.18, -5.6);
    scene.add(bgPlane);

    const fgTex = track(texLoader.load(FG_LAYER_URL));
    fgTex.colorSpace = THREE.SRGBColorSpace;
    const fgPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(2.15, 3.82)),
      track(new THREE.MeshBasicMaterial({
        map: fgTex,
        color: '#e8c4b0', // slightly dimmed warm foreground silhouette
        transparent: true,
        alphaTest: 0.01,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }))
    );
    // Lower foreground railing so it frames bottom edge cleanly without blocking torso
    fgPlane.position.set(0, 0.72, 1.32);
    fgPlane.renderOrder = 10;
    scene.add(fgPlane);

    // Unified subtle warm sunset lens glaze over camera (ties BG + VRM + FG into one color grade)
    const glazeCanvas = document.createElement('canvas');
    glazeCanvas.width = 256;
    glazeCanvas.height = 512;
    const gctx = glazeCanvas.getContext('2d');
    const glazeGrad = gctx.createRadialGradient(128, 170, 20, 128, 220, 260);
    glazeGrad.addColorStop(0, 'rgba(255, 194, 130, 0.14)');
    glazeGrad.addColorStop(0.55, 'rgba(225, 132, 95, 0.06)');
    glazeGrad.addColorStop(1, 'rgba(54, 28, 48, 0.16)');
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

    // Directional grounded shadow cast toward front-right (matching wall shadow in BG)
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sctx = shadowCanvas.getContext('2d');
    const sGrad = sctx.createRadialGradient(110, 120, 12, 135, 132, 112);
    sGrad.addColorStop(0, 'rgba(42, 22, 24, 0.68)');
    sGrad.addColorStop(0.45, 'rgba(48, 26, 28, 0.36)');
    sGrad.addColorStop(1, 'rgba(48, 26, 28, 0.0)');
    sctx.fillStyle = sGrad;
    sctx.fillRect(0, 0, 256, 256);
    const shadowTex = track(new THREE.CanvasTexture(shadowCanvas));
    const contactShadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.15, 1.45)),
      track(new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      }))
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.rotation.z = -0.35;
    contactShadow.position.set(0.14, VRM_BASE_Y + 0.005, 0.18);
    scene.add(contactShadow);

    // ------------------------------------------------------------------
    // 3. Shared 3D Atmospheric Sunset Dust
    // ------------------------------------------------------------------
    const particleCount = 36;
    const pPositions = new Float32Array(particleCount * 3);
    const pPhases = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3 + 0] = (Math.random() - 0.5) * 3.0;
      pPositions[i * 3 + 1] = VRM_BASE_Y + 0.3 + Math.random() * 2.4;
      pPositions[i * 3 + 2] = -2.2 + Math.random() * 3.6;
      pPhases[i] = Math.random() * Math.PI * 2;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = track(new THREE.PointsMaterial({
      color: '#ffd0a0',
      size: 0.036,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    const dustPoints = new THREE.Points(pGeo, pMat);
    scene.add(dustPoints);

    // ------------------------------------------------------------------
    // 4. Compact Top-Center HUD (Shot & Camera Angle Readout)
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

    function layoutCameraAttachments() {
      const dist = 1.2;
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * dist;
      const halfW = halfH * camera.aspect;

      glazeMesh.scale.set(halfW * 1.05, halfH * 1.05, 1);
      glazeMesh.position.set(0, 0, -dist + 0.02);

      const scale = (halfW * 1.88) / 1.0;
      hudMesh.scale.setScalar(scale);
      hudMesh.position.set(0, halfH * 0.84, -dist);
    }
    layoutCameraAttachments();

    let lastHudTick = -1;
    function drawHud(phaseLabel, yawDeg, distZ) {
      const w = hudCanvas.width;
      const h = hudCanvas.height;
      hctx.clearRect(0, 0, w, h);

      hctx.fillStyle = 'rgba(15, 18, 28, 0.72)';
      hctx.beginPath();
      hctx.roundRect(10, 8, w - 20, h - 16, 16);
      hctx.fill();

      hctx.fillStyle = '#fb923c';
      hctx.font = '800 21px "Pretendard", sans-serif';
      hctx.textAlign = 'left';
      hctx.textBaseline = 'middle';
      hctx.fillText(`POC-1 v2  ${phaseLabel}`, 28, 36);

      hctx.fillStyle = '#e2e8f0';
      hctx.font = '600 18px "Pretendard", monospace';
      const sign = yawDeg >= 0 ? '+' : '';
      hctx.fillText(`Yaw ${sign}${yawDeg.toFixed(1)}°  |  Cam Z ${distZ.toFixed(2)}m  |  VRM Y ${VRM_BASE_Y}m`, 28, 66);

      hudTex.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    // 5. VRM 1.0 Loader + Golden-Hour Material Color-Grading Pass
    // ------------------------------------------------------------------
    let activeVrm = null;
    let isDisposed = false;
    // Fixed natural sunset gaze target (character does NOT follow camera left/right)
    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0.35, VRM_BASE_Y + 1.48, 2.6);
    scene.add(lookAtTarget);

    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    function applyGoldenHourGrade(root) {
      const warmTint = new THREE.Color('#e6c2aa'); // desaturates cool whites & warms into sunset
      const warmShade = new THREE.Color('#7f5661'); // dusty twilight plum shadow matching rooftop wall
      const warmRim = new THREE.Color('#ff9d5c');

      root.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat) => {
          if (mat.color) {
            // Pull high saturation slightly toward neutral warm gray-peach
            const hsl = {};
            mat.color.getHSL(hsl);
            mat.color.setHSL(hsl.h, hsl.s * 0.78, hsl.l * 0.92);
            mat.color.multiply(warmTint);
          }
          // MToon-specific shade & rim color matching
          if (mat.shadeColorFactor && mat.shadeColorFactor.isColor) {
            mat.shadeColorFactor.lerp(warmShade, 0.58);
          }
          if (mat.parametricRimColorFactor && mat.parametricRimColorFactor.isColor) {
            mat.parametricRimColorFactor.lerp(warmRim, 0.65);
            if (typeof mat.parametricRimFresnelPowerFactor === 'number') {
              mat.parametricRimFresnelPowerFactor = 3.2;
            }
          }
          if (mat.emissive && mat.emissive.isColor) {
            mat.emissive.multiplyScalar(0.35);
          }
          mat.needsUpdate = true;
        });
      });
    }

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

          vrm.scene.position.set(0, VRM_BASE_Y, 0);
          // Planted slight 3/4 stance facing warm sunset light (never twists with camera!)
          vrm.scene.rotation.y = 0.14;

          applyGoldenHourGrade(vrm.scene);

          vrm.scene.traverse((obj) => {
            obj.frustumCulled = false;
          });
          if (vrm.lookAt) vrm.lookAt.target = lookAtTarget;

          scene.add(vrm.scene);
          activeVrm = vrm;
          onStatus?.(`POC-1 v2 준비 완료: ${label}`);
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

    drawHud('Cut 1/3 돌리 푸시인 (-6° → +2°)', -6, 2.85);

    return {
      scene,
      camera,
      loadCustomVrm(blobUrl, filename) {
        loadVrmFromUrl(blobUrl, filename);
      },
      update(t, dt) {
        // 3 realistic ONE-WAY cinematic camera moves (capped <= 10 deg, NO pendulum wiper!)
        let yawDeg = 0;
        let radius = 2.75;
        let camY = 1.06;
        let targetY = VRM_BASE_Y + 1.22; // ~0.94m chest/head framing
        let targetFov = 34;
        let phaseLabel = '';

        if (t < 3.5) {
          // Cut 1: Smooth establishing dolly push-in + gentle arc (-6° -> +2°)
          const u = easeInOutCubic(t / 3.5);
          yawDeg = -6.0 + u * 8.0;
          radius = 2.95 - u * 0.42;
          camY = 1.02 + u * 0.08;
          targetY = VRM_BASE_Y + 1.18 + u * 0.08;
          targetFov = 35;
          phaseLabel = 'Cut 1/3 돌리 푸시인 (-6° → +2°)';
        } else if (t < 7.0) {
          // Cut 2: Subtle low-to-eye crane arc (+2° -> +9.5°)
          const u = easeInOutCubic((t - 3.5) / 3.5);
          yawDeg = 2.0 + u * 7.5;
          radius = 2.52;
          camY = 0.92 + u * 0.24;
          targetY = VRM_BASE_Y + 1.24;
          targetFov = 34;
          phaseLabel = 'Cut 2/3 로우 크레인 아크 (+2° → +9.5°)';
        } else {
          // Cut 3: Intimate upper-body anime hero close-up slow drift (+6° -> -2°)
          const u = easeInOutCubic((t - 7.0) / 3.0);
          yawDeg = 6.0 - u * 8.0;
          radius = 1.88 - u * 0.14;
          camY = VRM_BASE_Y + 1.44;
          targetY = VRM_BASE_Y + 1.38;
          targetFov = 30;
          phaseLabel = 'Cut 3/3 클로즈업 슬로우 드리프트';
        }

        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = targetFov;
          camera.updateProjectionMatrix();
          layoutCameraAttachments();
        }

        const yawRad = THREE.MathUtils.degToRad(yawDeg);
        camera.position.set(Math.sin(yawRad) * radius, camY, Math.cos(yawRad) * radius);
        camera.lookAt(0, targetY, 0);

        const tick = Math.floor(t * 15);
        if (tick !== lastHudTick) {
          lastHudTick = tick;
          drawHud(phaseLabel, yawDeg, camera.position.z);
        }

        // Gentle sunset dust drift
        const pos = pGeo.attributes.position;
        for (let i = 0; i < particleCount; i++) {
          let px = pos.getX(i) + dt * (0.07 + (i % 3) * 0.025);
          let py = pos.getY(i) + Math.sin(t * 1.1 + pPhases[i]) * dt * 0.045;
          if (px > 1.6) px = -1.6;
          if (py > VRM_BASE_Y + 2.7) py = VRM_BASE_Y + 0.3;
          pos.setXY(i, px, py);
        }
        pos.needsUpdate = true;

        if (!activeVrm) return;

        // Solidly planted natural idle breathing (NO left-right body twisting!)
        setBone('spine', 0.02 + Math.sin(t * 1.3) * 0.014, 0, 0);
        setBone('chest', Math.sin(t * 1.3) * 0.012, 0, 0);
        setBone('head', -0.02 + Math.sin(t * 0.9) * 0.015, 0.04, Math.sin(t * 0.7) * 0.018);
        setBone('leftUpperArm', -0.05, 0, -1.22 + Math.sin(t * 1.3) * 0.015);
        setBone('rightUpperArm', -0.05, 0, 1.22 - Math.sin(t * 1.3) * 0.015);
        setBone('leftLowerArm', 0, 0.2, 0);
        setBone('rightLowerArm', 0, -0.2, 0);

        const em = activeVrm.expressionManager;
        if (em) {
          const blinkPhase = t % 3.6;
          const blink = blinkPhase > 3.46 ? Math.sin(((blinkPhase - 3.46) / 0.14) * Math.PI) : 0;
          em.setValue('blink', blink);
          em.setValue('happy', 0.22);
        }

        activeVrm.update(dt);
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        layoutCameraAttachments();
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
