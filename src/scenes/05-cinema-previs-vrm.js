import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

export default {
  id: 'cinema-previs-vrm',
  title: '05. 프리비즈 연출 & 연기 6컷 (VRM)',
  subtitle: '단순 박스 프리비즈 세트에서 걷기·점프·액션·클로즈업·앉기·인사 6종 애니메이션과 영화/애니 카메라 워킹 시험',
  duration: 12,
  tags: ['previs', 'camera-work', 'acting', 'vrm-1.0'],
  accent: '#f59e0b',

  create({ THREE, width, height, onStatus }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#d8dce3'); // Clean neutral clay/previs backdrop

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    scene.add(camera);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // ------------------------------------------------------------------
    // 1. Flat Neutral Studio Lighting (No dramatic light effects)
    // ------------------------------------------------------------------
    scene.add(new THREE.HemisphereLight('#ffffff', '#b8c0cc', 1.35));
    const flatKey = new THREE.DirectionalLight('#ffffff', 0.85);
    flatKey.position.set(3, 6, 4);
    scene.add(flatKey);

    // ------------------------------------------------------------------
    // 2. Minimalist Gray-Box Previs Set (Pure Spatial Blocking)
    // ------------------------------------------------------------------
    const floorMat = track(new THREE.MeshLambertMaterial({ color: '#cfd5de' }));
    const boxMatLight = track(new THREE.MeshLambertMaterial({ color: '#bcc4d0' }));
    const boxMatMid = track(new THREE.MeshLambertMaterial({ color: '#9aa4b4' }));
    const boxMatDark = track(new THREE.MeshLambertMaterial({ color: '#7c8799' }));
    const edgeMat = track(new THREE.LineBasicMaterial({ color: '#475569' }));

    const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(36, 36)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // 1-meter blocking reference grid
    const grid = new THREE.GridHelper(24, 24, '#64748b', '#a8b2c1');
    grid.position.y = 0.003;
    scene.add(grid);

    function addPrevisBox(w, h, d, x, y, z, mat = boxMatLight) {
      const geo = track(new THREE.BoxGeometry(w, h, d));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y + h / 2, z);
      const edges = new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), edgeMat);
      mesh.add(edges);
      scene.add(mesh);
      return mesh;
    }

    // Spatial blocking props:
    // 1) Foreground Cover Pillar (Cut 1 peek & parallax)
    addPrevisBox(0.65, 2.6, 0.65, -1.55, 0, 0.45, boxMatMid);

    // 2) Action Crate / Platform Box (Cut 2 jump target & Cut 3 strike stage)
    // Top surface is exactly y = 0.56
    addPrevisBox(1.15, 0.56, 1.15, 0.0, 0, 0.0, boxMatLight);

    // 3) Bench Box (Cut 5 seated rest; seat height y = 0.48)
    addPrevisBox(1.35, 0.48, 0.56, 1.45, 0, -0.35, boxMatLight);

    // 4) Background Architectural Massing (stairs, wall, doorway arch for depth & lens compression)
    addPrevisBox(1.6, 0.25, 0.5, -2.2, 0, -3.2, boxMatLight);
    addPrevisBox(1.6, 0.50, 0.5, -2.2, 0, -3.7, boxMatLight);
    addPrevisBox(1.6, 0.75, 0.5, -2.2, 0, -4.2, boxMatMid);
    addPrevisBox(3.4, 3.2, 0.4, -3.4, 0, -4.6, boxMatDark);

    // Doorway / Archway frame in background
    addPrevisBox(0.45, 2.8, 0.45, 1.0, 0, -3.8, boxMatMid);
    addPrevisBox(0.45, 2.8, 0.45, 2.6, 0, -3.8, boxMatMid);
    addPrevisBox(2.05, 0.42, 0.45, 1.8, 2.8, -3.8, boxMatDark);

    // Distant horizon silhouette blocks (makes telephoto 105mm compression super visible!)
    addPrevisBox(2.2, 4.5, 1.4, -4.5, 0, -9.5, boxMatMid);
    addPrevisBox(2.8, 6.2, 1.6, 0.2, 0, -11.0, boxMatLight);
    addPrevisBox(2.4, 3.8, 1.4, 4.6, 0, -9.0, boxMatMid);

    // ------------------------------------------------------------------
    // 3. Previs Director's Slate HUD (Shot / Focal Length / Camera Move)
    // ------------------------------------------------------------------
    const slateCanvas = document.createElement('canvas');
    slateCanvas.width = 720;
    slateCanvas.height = 110;
    const slateCtx = slateCanvas.getContext('2d');
    const slateTex = track(new THREE.CanvasTexture(slateCanvas));
    slateTex.colorSpace = THREE.SRGBColorSpace;

    const slatePlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.75, 0.27)),
      track(new THREE.MeshBasicMaterial({
        map: slateTex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }))
    );
    slatePlane.renderOrder = 30;
    camera.add(slatePlane);

    let lastSlateKey = '';
    function updateSlate(cutLabel, lensMm, moveLabel, actingLabel) {
      const key = `${cutLabel}|${lensMm}|${moveLabel}|${actingLabel}`;
      if (key === lastSlateKey) return;
      lastSlateKey = key;

      const w = slateCanvas.width;
      const h = slateCanvas.height;
      slateCtx.clearRect(0, 0, w, h);

      slateCtx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      slateCtx.beginPath();
      slateCtx.roundRect(8, 8, w - 16, h - 16, 16);
      slateCtx.fill();

      slateCtx.fillStyle = '#f59e0b';
      slateCtx.font = '800 28px monospace';
      slateCtx.textAlign = 'left';
      slateCtx.textBaseline = 'middle';
      slateCtx.fillText(`${cutLabel}  ·  ${lensMm}mm  ·  ${moveLabel}`, 28, 38);

      slateCtx.fillStyle = '#f8fafc';
      slateCtx.font = '700 26px "Pretendard", sans-serif';
      slateCtx.fillText(actingLabel, 28, 76);

      slateTex.needsUpdate = true;
    }

    // Keep slate anchored cleanly to top of camera frustum regardless of FOV zoom!
    function positionSlateForFov(fovDeg) {
      const dist = 3.0;
      const halfH = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5)) * dist;
      const halfW = halfH * camera.aspect;
      const scale = (halfW * 1.88) / 1.75;
      slatePlane.scale.setScalar(scale);
      slatePlane.position.set(0, halfH * 0.84, -dist);
    }

    // Convert 35mm film focal length (full-frame vertical sensor 24mm or 36mm portrait) to vertical FOV
    function setFocalLengthMm(mm) {
      // For 9:16 vertical framing, 36mm vertical sensor height matches 35mm cinema vertical framing feel
      const fov = THREE.MathUtils.radToDeg(2 * Math.atan(36 / (2 * mm)));
      camera.fov = fov;
      camera.updateProjectionMatrix();
      positionSlateForFov(fov);
    }

    // ------------------------------------------------------------------
    // 4. VRM 1.0 Character Loader (+ Custom .vrm Swap)
    // ------------------------------------------------------------------
    let activeVrm = null;
    let isDisposed = false;
    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0, 1.4, 3);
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
          onStatus?.(`프리비즈 액터 준비 완료: ${label}`);
        },
        undefined,
        (err) => {
          console.error(err);
          onStatus?.(`VRM 로드 실패: ${err.message || err}`);
        }
      );
    }

    loadVrmFromUrl('./assets/models/vrm-hero.vrm', 'VRM1_Constraint_Twist_Sample.vrm');

    // ------------------------------------------------------------------
    // 5. Bone & Expression Rigging Helpers
    // ------------------------------------------------------------------
    const ALL_BONES = [
      'hips', 'spine', 'chest', 'neck', 'head',
      'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand',
      'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
      'leftUpperLeg', 'leftLowerLeg', 'leftFoot',
      'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
    ];
    const ALL_EXPRS = ['happy', 'angry', 'surprised', 'sad', 'relaxed', 'aa', 'oh', 'ee', 'blink'];

    function resetPose() {
      for (const name of ALL_BONES) {
        const b = activeVrm?.humanoid?.getNormalizedBoneNode(name);
        if (b) b.rotation.set(0, 0, 0);
      }
      // Natural resting arm drop
      setBone('leftUpperArm', 0, 0, -1.18);
      setBone('rightUpperArm', 0, 0, 1.18);
      setBone('leftLowerArm', 0, 0.14, 0);
      setBone('rightLowerArm', 0, -0.14, 0);
    }

    function setBone(name, rx = 0, ry = 0, rz = 0) {
      const b = activeVrm?.humanoid?.getNormalizedBoneNode(name);
      if (b) b.rotation.set(rx, ry, rz);
    }

    function setExpr(weights) {
      const em = activeVrm?.expressionManager;
      if (!em) return;
      for (const k of ALL_EXPRS) em.setValue(k, weights[k] || 0);
    }

    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const smoothstep = (x) => x * x * (3 - 2 * x);
    const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
    const easeOutBack = (x) => {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    };

    // ------------------------------------------------------------------
    // 6. 12.0s 6-Cut Film & Anime Previs Director
    // ------------------------------------------------------------------
    return {
      scene,
      camera,
      loadCustomVrm(blobUrl, filename) {
        loadVrmFromUrl(blobUrl, filename);
      },
      update(t, dt) {
        if (!activeVrm) return;

        resetPose();
        const root = activeVrm.scene;
        root.position.set(0, 0, 0);
        root.rotation.set(0, 0, 0);

        const blinkCycle = t % 3.1;
        const autoBlink = blinkCycle > 2.96 ? Math.sin(((blinkCycle - 2.96) / 0.14) * Math.PI) : 0;

        // ============================================================
        // CUT 01 (0.0s ~ 2.0s): Walk-In & Corner Peek | 28mm Foreground Parallax
        // ============================================================
        if (t < 2.0) {
          const walkP = clamp01(t / 1.35);
          const peekP = smoothstep(clamp01((t - 1.35) / 0.65));

          // Walk from (-1.45, 0, -0.8) toward (-0.78, 0, 0.15)
          const walkCycle = walkP * Math.PI * 3.0;
          const stride = (1 - peekP) * Math.sin(walkCycle);
          const liftL = (1 - peekP) * Math.max(0, Math.sin(walkCycle));
          const liftR = (1 - peekP) * Math.max(0, -Math.sin(walkCycle));

          root.position.set(
            lerp(-1.45, -0.88, smoothstep(walkP)),
            Math.abs(stride) * 0.045,
            lerp(-0.95, 0.12, smoothstep(walkP))
          );
          root.rotation.y = lerp(0.52, 0.95, peekP);

          // Full walk mechanics: opposite arm/leg swing + hip counter-twist
          setBone('hips', 0, stride * 0.14, stride * 0.05);
          setBone('spine', 0.06 + peekP * 0.16, -stride * 0.12, -peekP * 0.14);
          setBone('head', -0.05, lerp(0, -0.45, peekP), peekP * 0.1);

          setBone('leftUpperLeg', -stride * 0.52, 0, 0);
          setBone('leftLowerLeg', liftL * 0.68, 0, 0);
          setBone('rightUpperLeg', stride * 0.52, 0, 0);
          setBone('rightLowerLeg', liftR * 0.68, 0, 0);

          setBone('leftUpperArm', stride * 0.45, 0, -1.16);
          setBone('leftLowerArm', 0, 0.25 + Math.max(0, -stride) * 0.4, 0);
          setBone('rightUpperArm', -stride * 0.45 - peekP * 0.55, 0, 1.16 - peekP * 0.35);
          setBone('rightLowerArm', 0, -0.25 - Math.max(0, stride) * 0.4 - peekP * 0.65, 0);

          // Camera: 28mm wide tracking right-to-left using cover pillar for foreground parallax
          setFocalLengthMm(28);
          camera.position.set(lerp(-2.3, -1.15, t / 2.0), 1.15, 2.55);
          camera.lookAt(root.position.x + 0.25, 1.05, root.position.z);
          camera.rotation.z = 0;
          lookAtTarget.position.set(1.5, 1.1, 0.5);

          setExpr({ blink: autoBlink });
          updateSlate('CUT 01/06', 28, 'PARALLAX TRACK', '걷기 사이클 + 기둥 뒤 정찰 피킹');
        }

        // ============================================================
        // CUT 02 (2.0s ~ 4.0s): Crouch Anticipation → Jump onto Crate → Landing Squash
        // ============================================================
        else if (t < 4.0) {
          const lt = t - 2.0;
          let x = -0.82;
          let y = 0;
          let z = 0.05;

          if (lt < 0.55) {
            // Anticipation crouch
            const c = smoothstep(lt / 0.55);
            y = -0.24 * c;
            setBone('spine', 0.48 * c, 0, 0);
            setBone('head', -0.32 * c, 0, 0);
            setBone('leftUpperLeg', -0.95 * c, 0, 0);
            setBone('leftLowerLeg', 1.55 * c, 0, 0);
            setBone('rightUpperLeg', -0.95 * c, 0, 0);
            setBone('rightLowerLeg', 1.55 * c, 0, 0);
            setBone('leftUpperArm', 0.85 * c, 0, -1.05);
            setBone('rightUpperArm', 0.85 * c, 0, 1.05);
          } else if (lt < 1.35) {
            // Parabolic air arc from floor (-0.82, 0) to crate top (0, 0.56)
            const air = (lt - 0.55) / 0.8;
            x = lerp(-0.82, 0.0, air);
            z = lerp(0.05, 0.0, air);
            const arc = 4 * air * (1 - air);
            y = lerp(0.0, 0.56, air) + arc * 0.78;

            // Tuck legs near apex, extend on launch/descent
            const tuck = Math.sin(air * Math.PI);
            setBone('spine', lerp(-0.18, 0.22, air), 0, 0);
            setBone('head', -0.15, 0, 0);
            setBone('leftUpperLeg', -0.85 * tuck, 0, 0);
            setBone('leftLowerLeg', 1.35 * tuck, 0, 0);
            setBone('rightUpperLeg', -0.45 * tuck, 0, 0);
            setBone('rightLowerLeg', 0.95 * tuck, 0, 0);
            // Arms swing high upward
            setBone('leftUpperArm', -1.2 * tuck, 0, -0.45);
            setBone('leftLowerArm', 0, 0.6, 0);
            setBone('rightUpperArm', -1.2 * tuck, 0, 0.45);
            setBone('rightLowerArm', 0, -0.6, 0);
          } else {
            // Landing squash & smooth recovery on crate (y = 0.56)
            const rec = clamp01((lt - 1.35) / 0.65);
            const squash = Math.sin((1 - rec) * Math.PI * 0.5);
            x = 0;
            z = 0;
            y = 0.56 - 0.2 * squash;
            setBone('spine', 0.42 * squash, 0, 0);
            setBone('head', -0.25 * squash, 0, 0);
            setBone('leftUpperLeg', -0.85 * squash, 0, 0);
            setBone('leftLowerLeg', 1.45 * squash, 0, 0);
            setBone('rightUpperLeg', -0.85 * squash, 0, 0);
            setBone('rightLowerLeg', 1.45 * squash, 0, 0);
            setBone('leftUpperArm', 0.3 * squash, 0, -0.85);
            setBone('rightUpperArm', 0.3 * squash, 0, 0.85);
          }

          root.position.set(x, y, z);
          root.rotation.y = lerp(1.15, 0.35, clamp01(lt / 1.5));

          // Camera: 24mm Low-Angle Vertical Tilt-Up Follow
          setFocalLengthMm(24);
          camera.position.set(0.35, 0.55 + Math.max(0, y) * 0.25, 2.75);
          camera.lookAt(x * 0.6, 0.85 + y * 0.72, 0);
          camera.rotation.z = 0;
          lookAtTarget.position.set(0.6, 1.3, 1.5);

          setExpr({ surprised: lt > 0.55 && lt < 1.35 ? 0.6 : 0, blink: autoBlink });
          updateSlate('CUT 02/06', 24, 'LOW-ANGLE TILT', '웅크림 예비동작 → 박스 점프 → 착지 스쿼시');
        }

        // ============================================================
        // CUT 03 (4.0s ~ 6.0s): Torso-Torque Action Strike + Hit-Stop | 35→20mm Orbit
        // ============================================================
        else if (t < 6.0) {
          const lt = t - 4.0;
          root.position.set(0, 0.56, 0);

          // Wind-up (0~0.7s) → Snap Strike (0.7~1.05s) → Hit-Stop Hold (1.05~2.0s)
          const wind = smoothstep(clamp01(lt / 0.7));
          const strike = easeOutBack(clamp01((lt - 0.7) / 0.35));
          const follow = clamp01((lt - 1.05) / 0.95);

          // Body twist: coil back to right (-0.85), then whip forward (+0.65)
          const twist = lerp(0, -0.85, wind) + lerp(0, 1.45, strike);
          root.rotation.y = twist * 0.42;

          // Wide hero stance
          setBone('hips', 0.08, twist * 0.3, 0);
          setBone('spine', 0.14 * strike, twist * 0.45, -0.1 * strike);
          setBone('head', -0.08, -twist * 0.55, 0.08 * strike);
          setBone('leftUpperLeg', -0.25, 0, 0.18);
          setBone('leftLowerLeg', 0.38, 0, 0);
          setBone('rightUpperLeg', 0.22, 0, -0.18);
          setBone('rightLowerLeg', 0.28, 0, 0);

          // Dynamic right-arm slash / punch extension + left guard
          setBone('rightUpperArm', lerp(-0.3, -1.35, strike), lerp(-0.8, 0.55, strike), lerp(0.9, 0.15, strike));
          setBone('rightLowerArm', 0, lerp(-1.3, -0.18, strike), 0);
          setBone('leftUpperArm', -0.55, 0.5, -0.65);
          setBone('leftLowerArm', 0, 1.35, 0);

          // Camera: 110° fast orbit + crash zoom (35mm -> 22mm) + Dutch tilt on strike!
          const orbitAngle = lerp(-0.95, 0.62, easeOutCubic(clamp01(lt / 1.15))) + follow * 0.12;
          const dist = lerp(2.55, 1.82, strike);
          const focal = lerp(35, 22, strike);
          setFocalLengthMm(focal);
          camera.position.set(
            Math.sin(orbitAngle) * dist,
            lerp(1.45, 1.18, strike),
            Math.cos(orbitAngle) * dist
          );
          camera.lookAt(0, 1.55, 0);
          camera.rotation.z = strike * 0.14; // Dramatic Dutch angle!
          lookAtTarget.position.copy(camera.position);

          setExpr({ angry: 0.9, aa: lt > 0.7 && lt < 1.25 ? 0.65 : 0 });
          updateSlate('CUT 03/06', Math.round(focal), 'ORBIT + DUTCH ZOOM', '상체 토크 액션 스트라이크 + 히트스톱 홀드');
        }

        // ============================================================
        // CUT 04 (6.0s ~ 8.0s): Telephoto 105mm Close-Up & Micro-Acting
        // ============================================================
        else if (t < 8.0) {
          const p = clamp01((t - 6.0) / 2.0);
          root.position.set(0, 0.56, 0);
          root.rotation.y = 0.08;

          // Deep breathing chest heave + slow calm head turn
          const breath = Math.sin(p * Math.PI * 3.2);
          setBone('chest', breath * 0.045, 0, 0);
          setBone('leftShoulder', 0, 0, breath * 0.04);
          setBone('rightShoulder', 0, 0, -breath * 0.04);
          setBone('head', lerp(0.12, -0.03, smoothstep(p)), lerp(-0.28, 0.04, smoothstep(p)), lerp(-0.08, 0.05, smoothstep(p)));

          // Camera: 105mm Telephoto Compression Push-In (background blocks compress tightly!)
          setFocalLengthMm(105);
          camera.position.set(0.08, 1.98, lerp(3.45, 2.95, p));
          camera.lookAt(0, 1.96, 0);
          camera.rotation.z = 0;

          // Eye dart -> direct camera lock
          lookAtTarget.position.set(lerp(-1.2, 0.08, smoothstep(clamp01(p * 1.4))), 1.96, 3.0);

          // Facial micro-acting progression: tense -> blink -> soft relaxed breath
          const midBlink = p > 0.36 && p < 0.48 ? Math.sin(((p - 0.36) / 0.12) * Math.PI) : 0;
          setExpr({
            angry: (1 - smoothstep(clamp01(p * 2.0))) * 0.65,
            relaxed: smoothstep(clamp01((p - 0.45) / 0.55)) * 0.75,
            oh: breath > 0.3 ? 0.18 : 0,
            blink: midBlink,
          });
          updateSlate('CUT 04/06', 105, 'TELEPHOTO PUSH-IN', '망원 압축 클로즈업 · 호흡 & 표정 미세 연기');
        }

        // ============================================================
        // CUT 05 (8.0s ~ 10.0s): Seated on Bench + Relaxed Leg Swing | 50mm Crane Drift
        // ============================================================
        else if (t < 10.0) {
          const p = clamp01((t - 8.0) / 2.0);
          // Seated cleanly on bench (x = 1.45, seat y = 0.48, z = -0.35)
          root.position.set(1.45, 0.06, -0.22);
          root.rotation.y = -0.22;

          // Seated hip/leg bend + alternating cheerful leg swing
          const swing = Math.sin(t * 5.2);
          setBone('spine', -0.14, 0, Math.sin(t * 2.6) * 0.04);
          setBone('head', -0.12 + Math.sin(t * 2.6) * 0.05, Math.sin(t * 1.8) * 0.18, 0.08);

          // Thighs forward 90deg, shins bent down + swinging
          setBone('leftUpperLeg', -1.42, 0.06, 0.05);
          setBone('leftLowerLeg', 1.25 + swing * 0.32, 0, 0);
          setBone('rightUpperLeg', -1.42, -0.06, -0.05);
          setBone('rightLowerLeg', 1.25 - swing * 0.32, 0, 0);

          // Hands propped behind on bench surface
          setBone('leftUpperArm', 0.48, 0, -0.95);
          setBone('leftLowerArm', 0, -0.12, 0);
          setBone('rightUpperArm', 0.48, 0, 0.95);
          setBone('rightLowerArm', 0, 0.12, 0);

          // Camera: 50mm Medium Side-to-3/4 Crane Drift
          setFocalLengthMm(50);
          const ang = lerp(-0.85, 0.25, smoothstep(p));
          camera.position.set(1.45 + Math.sin(ang) * 2.6, lerp(1.1, 1.45, p), -0.22 + Math.cos(ang) * 2.6);
          camera.lookAt(1.45, 0.85, -0.22);
          camera.rotation.z = 0;
          lookAtTarget.position.set(0.5, 1.7, 2.0);

          setExpr({ happy: 0.65, relaxed: 0.4, blink: autoBlink });
          updateSlate('CUT 05/06', 50, 'MEDIUM CRANE ARC', '벤치 착석 포즈 + 다리 흔들기 (여유 비트)');
        }

        // ============================================================
        // CUT 06 (10.0s ~ 12.0s): Stand-Up Contrapposto & Wave | 35mm Crane Pull-Back
        // ============================================================
        else {
          const p = clamp01((t - 10.0) / 2.0);
          const stand = easeOutCubic(clamp01(p / 0.45));

          // Stand up in front of bench -> contrapposto weight shift
          root.position.set(1.45, lerp(0.06, 0.0, stand), lerp(-0.22, 0.22, stand));
          root.rotation.y = lerp(-0.22, -0.1, stand);

          // Contrapposto hip tilt + cheerful double wave
          const wave = Math.sin(t * 14) * 0.28;
          setBone('hips', 0, 0.08 * stand, 0.07 * stand);
          setBone('spine', lerp(-0.14, 0.02, stand), -0.06 * stand, -0.06 * stand);
          setBone('head', -0.04, 0.04, -0.08 * stand);

          setBone('leftUpperLeg', lerp(-1.42, 0.04, stand), 0, 0.06 * stand);
          setBone('leftLowerLeg', lerp(1.25, 0.06, stand), 0, 0);
          setBone('rightUpperLeg', lerp(-1.42, -0.06, stand), 0, -0.08 * stand);
          setBone('rightLowerLeg', lerp(1.25, 0.14, stand), 0, 0);

          // Left hand on hip, right hand waving high!
          setBone('leftUpperArm', -0.15 * stand, 0, -0.78 * stand - (1 - stand) * 0.95);
          setBone('leftLowerArm', 0, 1.15 * stand, 0);
          setBone('rightUpperArm', -0.25 * stand, 0, lerp(0.95, -0.52, stand));
          setBone('rightLowerArm', 0, -0.35 * stand, wave * stand);

          // Camera: 35mm Smooth Crane Pull-Back revealing entire gray-box previs stage
          setFocalLengthMm(35);
          camera.position.set(
            lerp(1.35, 0.65, smoothstep(p)),
            lerp(1.25, 1.95, smoothstep(p)),
            lerp(2.45, 4.45, smoothstep(p))
          );
          camera.lookAt(lerp(1.45, 0.75, smoothstep(p)), 1.05, 0.0);
          camera.rotation.z = 0;
          lookAtTarget.position.copy(camera.position);

          setExpr({ happy: 0.95, aa: 0.45 * stand, blink: autoBlink });
          updateSlate('CUT 06/06', 35, 'CRANE PULL-BACK', '기립 · 콘트라포스토 손인사 + 세트 풀샷 아웃');
        }

        activeVrm.update(dt);
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        positionSlateForFov(camera.fov);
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
