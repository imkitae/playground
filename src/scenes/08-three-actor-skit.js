import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export default {
  id: 'three-actor-skit',
  title: '08. 출입금지 구역의 삼바 (3인 상호작용)',
  subtitle: '공개 모캡/키프레임 3종(RobotExpressive · Xbot · Michelle)이 서로 반응하는 9.5초 프리비즈 꽁트',
  duration: 9.5,
  tags: ['mocap', 'multi-actor', 'previs', 'comedy'],
  accent: '#10b981',

  create({ THREE, width, height }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#d8dde5');

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    scene.add(camera);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // ------------------------------------------------------------------
    // 1. Flat Neutral Previs Lighting (Pure Motion & Framing Focus)
    // ------------------------------------------------------------------
    scene.add(new THREE.HemisphereLight('#ffffff', '#b4becd', 1.4));
    const keyLight = new THREE.DirectionalLight('#ffffff', 0.9);
    keyLight.position.set(4, 8, 5);
    scene.add(keyLight);

    // ------------------------------------------------------------------
    // 2. Minimalist Gray-Box Previs Stage (VIP Gate, Cover Crate, Pillars)
    // ------------------------------------------------------------------
    const floorMat = track(new THREE.MeshLambertMaterial({ color: '#cfd6e0' }));
    const boxLight = track(new THREE.MeshLambertMaterial({ color: '#bcc4d0' }));
    const boxMid = track(new THREE.MeshLambertMaterial({ color: '#9aa5b5' }));
    const boxDark = track(new THREE.MeshLambertMaterial({ color: '#7a8699' }));
    const edgeMat = track(new THREE.LineBasicMaterial({ color: '#475569' }));

    const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(36, 36)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const grid = new THREE.GridHelper(24, 24, '#64748b', '#a8b2c2');
    grid.position.y = 0.003;
    scene.add(grid);

    function addBox(w, h, d, x, y, z, mat = boxLight) {
      const geo = track(new THREE.BoxGeometry(w, h, d));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y + h / 2, z);
      mesh.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), edgeMat));
      scene.add(mesh);
      return mesh;
    }

    // VIP Restricted Doorway Frame (background center-back, z = -1.8)
    addBox(0.42, 2.7, 0.42, -1.15, 0, -1.8, boxMid);
    addBox(0.42, 2.7, 0.42, 1.15, 0, -1.8, boxMid);
    addBox(2.72, 0.44, 0.46, 0, 2.7, -1.8, boxDark);

    // Left cover crate (where Xbot sneaks behind!)
    addBox(0.95, 0.9, 0.85, -1.85, 0, 0.45, boxLight);
    // Right pillar (where Michelle bursts out dancing!)
    addBox(0.65, 2.5, 0.65, 2.25, 0, -0.35, boxMid);
    // Distant massing blocks for depth & lens parallax
    addBox(3.0, 4.2, 1.4, -4.5, 0, -7.5, boxLight);
    addBox(3.4, 5.4, 1.5, 0.4, 0, -9.0, boxMid);
    addBox(2.6, 3.6, 1.4, 4.8, 0, -7.2, boxLight);

    // Simple "VIP / NO ENTRY" Previs Sign on top of doorway arch
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 480;
    signCanvas.height = 100;
    const sctx = signCanvas.getContext('2d');
    sctx.fillStyle = '#1e293b';
    sctx.fillRect(0, 0, 480, 100);
    sctx.strokeStyle = '#f59e0b';
    sctx.lineWidth = 8;
    sctx.strokeRect(4, 4, 472, 92);
    sctx.fillStyle = '#f8fafc';
    sctx.font = '900 44px sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('VIP · 출입금지', 240, 52);
    const signTex = track(new THREE.CanvasTexture(signCanvas));
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.7, 0.36)),
      track(new THREE.MeshBasicMaterial({ map: signTex }))
    );
    signMesh.position.set(0, 2.92, -1.55);
    scene.add(signMesh);

    // ------------------------------------------------------------------
    // 3. Previs Director Slate HUD (Cut / Focal Length / Scenario Line)
    // ------------------------------------------------------------------
    const slateCanvas = document.createElement('canvas');
    slateCanvas.width = 740;
    slateCanvas.height = 114;
    const slateCtx = slateCanvas.getContext('2d');
    const slateTex = track(new THREE.CanvasTexture(slateCanvas));
    slateTex.colorSpace = THREE.SRGBColorSpace;

    const slatePlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.8, 0.28)),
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
    function updateSlate(cut, mm, move, line) {
      const key = `${cut}|${mm}|${move}|${line}`;
      if (key === lastSlateKey) return;
      lastSlateKey = key;

      const w = slateCanvas.width;
      const h = slateCanvas.height;
      slateCtx.clearRect(0, 0, w, h);

      slateCtx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      slateCtx.beginPath();
      slateCtx.roundRect(8, 8, w - 16, h - 16, 16);
      slateCtx.fill();

      slateCtx.fillStyle = '#34d399';
      slateCtx.font = '800 26px monospace';
      slateCtx.textAlign = 'left';
      slateCtx.textBaseline = 'middle';
      slateCtx.fillText(`${cut}  ·  ${mm}mm  ·  ${move}`, 28, 38);

      slateCtx.fillStyle = '#f8fafc';
      slateCtx.font = '700 27px "Pretendard", sans-serif';
      slateCtx.fillText(line, 28, 78);

      slateTex.needsUpdate = true;
    }

    function setFocalMm(mm) {
      const fov = THREE.MathUtils.radToDeg(2 * Math.atan(36 / (2 * mm)));
      camera.fov = fov;
      camera.updateProjectionMatrix();
      const dist = 3.0;
      const halfH = Math.tan(THREE.MathUtils.degToRad(fov * 0.5)) * dist;
      const halfW = halfH * camera.aspect;
      slatePlane.scale.setScalar((halfW * 1.88) / 1.8);
      slatePlane.position.set(0, halfH * 0.84, -dist);
    }

    // ------------------------------------------------------------------
    // 4. Load 3 Real Public Animated GLB Actors (AnimationMixer!)
    // ------------------------------------------------------------------
    const loader = new GLTFLoader();
    let isDisposed = false;

    const actors = {
      robot: null,    // Guard Bot (RobotExpressive.glb)
      xbot: null,     // Sneaky Infiltrator (Xbot.glb)
      michelle: null, // Samba Party Crasher (Michelle.glb)
    };

    function setupActor(key, url, targetHeight) {
      loader.load(url, (gltf) => {
        if (isDisposed) return;
        const root = gltf.scene;
        root.traverse((obj) => {
          obj.frustumCulled = false;
        });

        // Normalize height cleanly so feet sit flush on y = 0
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = size.y > 0.001 ? targetHeight / size.y : 1;
        root.scale.setScalar(scale);

        const container = new THREE.Group();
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

        // Find morph-target head mesh if present (RobotExpressive)
        let faceMesh = null;
        root.traverse((obj) => {
          if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
            if ('Angry' in obj.morphTargetDictionary) {
              faceMesh = obj;
            }
          }
        });

        actors[key] = { container, root, mixer, actions, faceMesh };
      });
    }

    setupActor('robot', './assets/models/RobotExpressive.glb', 1.52);
    setupActor('xbot', './assets/models/Xbot.glb', 1.76);
    setupActor('michelle', './assets/models/Michelle.glb', 1.70);

    // Helper: deterministically drive an actor's embedded AnimationClips
    function playClip(actor, clipWeights, evalTime) {
      if (!actor) return;
      for (const [name, act] of Object.entries(actor.actions)) {
        const w = clipWeights[name] || 0;
        act.setEffectiveWeight(w);
      }
      actor.mixer.setTime(evalTime);
    }

    function setRobotFace(actor, exprs) {
      if (!actor?.faceMesh) return;
      const dict = actor.faceMesh.morphTargetDictionary;
      const infl = actor.faceMesh.morphTargetInfluences;
      for (const key of Object.keys(dict)) {
        infl[dict[key]] = exprs[key] || 0;
      }
    }

    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const smoothstep = (x) => x * x * (3 - 2 * x);

    // ------------------------------------------------------------------
    // 5. 9.5-Second Directed 3-Actor Interaction Scenario
    // ------------------------------------------------------------------
    return {
      scene,
      camera,
      update(t) {
        const { robot, xbot, michelle } = actors;

        // Default positions & visibility
        if (michelle) michelle.container.visible = true;
        setRobotFace(robot, {});

        // ============================================================
        // CUT 01 (0.0s ~ 2.2s): Stealth Mission Begins
        // ============================================================
        if (t < 2.2) {
          const p = clamp01(t / 2.2);

          // Guard Bot stands watch in front of VIP gate
          if (robot) {
            robot.container.position.set(0.0, 0, -1.05);
            robot.container.rotation.y = Math.sin(t * 1.4) * 0.25;
            playClip(robot, { Idle: 1 }, t);
          }

          // Xbot sneaks in from left behind the cover crate!
          if (xbot) {
            xbot.container.position.set(lerp(-2.55, -1.05, smoothstep(p)), 0, lerp(0.55, -0.25, smoothstep(p)));
            xbot.container.rotation.y = 1.1;
            playClip(xbot, { walk: 0.75, sneak_pose: 0.45 }, t * 1.15);
          }

          // Michelle waits hidden behind right pillar
          if (michelle) {
            michelle.container.position.set(2.85, 0, -0.5);
            michelle.container.rotation.y = -1.2;
            playClip(michelle, { SambaDance: 1 }, t);
          }

          setFocalMm(28);
          camera.position.set(lerp(-2.1, -0.9, p), 1.38, 3.15);
          camera.lookAt(-0.45, 0.95, -0.4);
          camera.rotation.z = 0;

          updateSlate('CUT 01/05', 28, 'PARALLAX TRACK', '잠입요원(Xbot), 경비봇 몰래 VIP 구역 접근 중...');
        }

        // ============================================================
        // CUT 02 (2.2s ~ 4.2s): Caught Red-Handed! Confrontation Two-Shot
        // ============================================================
        else if (t < 4.2) {
          const lt = t - 2.2;
          const p = clamp01(lt / 2.0);

          // Guard Bot snaps toward Xbot -> Angry No + Punch warning!
          if (robot) {
            robot.container.position.set(-0.15, 0, -0.85);
            robot.container.rotation.y = -0.88;
            setRobotFace(robot, { Angry: 1 });
            if (lt < 1.15) {
              playClip(robot, { No: 1 }, lt * 1.1);
            } else {
              playClip(robot, { Punch: 1 }, (lt - 1.15) * 1.15);
            }
          }

          // Xbot stops, shakes head frantically -> slumps in sad_pose!
          if (xbot) {
            xbot.container.position.set(-1.05, 0, -0.25);
            xbot.container.rotation.y = 2.25;
            if (lt < 1.1) {
              playClip(xbot, { headShake: 1 }, lt * 1.2);
            } else {
              playClip(xbot, { sad_pose: 1 }, (lt - 1.1));
            }
          }

          if (michelle) {
            michelle.container.position.set(2.5, 0, -0.45);
            michelle.container.rotation.y = -1.2;
            playClip(michelle, { SambaDance: 1 }, t);
          }

          // 50mm OTS Confrontation shot pushing in
          setFocalMm(50);
          camera.position.set(lerp(-2.15, -1.85, p), 1.32, lerp(1.55, 1.25, p));
          camera.lookAt(-0.48, 1.05, -0.62);
          camera.rotation.z = 0;

          updateSlate('CUT 02/05', 50, 'OTS TWO-SHOT', '경비봇: "거기 서!!" / 요원: "아닙니다..."');
        }

        // ============================================================
        // CUT 03 (4.2s ~ 6.2s): Wildcard Michelle Bursts In Dancing Samba!
        // ============================================================
        else if (t < 6.2) {
          const lt = t - 4.2;
          const p = clamp01(lt / 2.0);

          // Michelle slides/dances right into the center spotlight!
          if (michelle) {
            michelle.container.position.set(lerp(1.95, 0.72, smoothstep(clamp01(p * 1.25))), 0, lerp(-0.35, -0.15, p));
            michelle.container.rotation.y = -0.38;
            playClip(michelle, { SambaDance: 1 }, t);
          }

          // Guard Bot whips around in shock (Surprised + Jump!)
          if (robot) {
            robot.container.position.set(-0.25, 0, -0.85);
            robot.container.rotation.y = lerp(-0.88, 0.85, smoothstep(clamp01(lt / 0.35)));
            setRobotFace(robot, { Surprised: 1 });
            playClip(robot, { Jump: 1 }, lt * 0.95);
          }

          // Xbot watches in utter confusion
          if (xbot) {
            xbot.container.position.set(-1.15, 0, -0.25);
            xbot.container.rotation.y = 1.45;
            playClip(xbot, { idle: 1 }, t);
          }

          // 35mm Dynamic Whip-Pan to Michelle + Guard Bot
          setFocalMm(35);
          const whip = smoothstep(clamp01(lt / 0.45));
          camera.position.set(lerp(-0.6, 0.45, whip), 1.15, 2.75 - p * 0.35);
          camera.lookAt(lerp(-0.2, 0.45, whip), 0.98, -0.35);
          camera.rotation.z = -0.05 * whip;

          updateSlate('CUT 03/05', 35, 'WHIP-PAN REVEAL', '갑자기 삼바 댄서(Michelle) 난입!! 경비봇 충격');
        }

        // ============================================================
        // CUT 04 (6.2s ~ 7.8s): Guard Bot Caves & Joins the Dance; Xbot Slips Past!
        // ============================================================
        else if (t < 7.8) {
          const lt = t - 6.2;
          const p = clamp01(lt / 1.6);

          // Michelle keeps grooving SambaDance
          if (michelle) {
            michelle.container.position.set(0.68, 0, -0.15);
            michelle.container.rotation.y = -0.25;
            playClip(michelle, { SambaDance: 1 }, t);
          }

          // Guard Bot nods YES -> breaks into full Dance!!
          if (robot) {
            robot.container.position.set(-0.35, 0, -0.55);
            robot.container.rotation.y = 0.25;
            if (lt < 0.45) {
              playClip(robot, { Yes: 1 }, lt * 1.6);
            } else {
              playClip(robot, { Dance: 1 }, (lt - 0.45) * 1.1);
            }
          }

          // Xbot casually walks right past the unguarded VIP doorway!!
          if (xbot) {
            xbot.container.position.set(lerp(-1.15, 0.05, smoothstep(p)), 0, lerp(-0.25, -2.05, smoothstep(p)));
            xbot.container.rotation.y = 2.55;
            playClip(xbot, { walk: 1 }, t * 1.25);
          }

          // 24mm Low-Angle Dynamic Orbit celebrating the dance distraction
          setFocalMm(24);
          const ang = lerp(-0.35, 0.45, smoothstep(p));
          camera.position.set(Math.sin(ang) * 2.7, 0.92, Math.cos(ang) * 2.7);
          camera.lookAt(0.1, 0.95, -0.65);
          camera.rotation.z = 0.04;

          updateSlate('CUT 04/05', 24, 'LOW-ANGLE ORBIT', '경비봇: "오 신나는데?" (그 사이 요원 VIP 돌파!)');
        }

        // ============================================================
        // CUT 05 (7.8s ~ 9.5s): Mission Accomplished + ThumbsUp Finale!
        // ============================================================
        else {
          const lt = t - 7.8;
          const p = clamp01(lt / 1.7);

          // Michelle dances triumphantly
          if (michelle) {
            michelle.container.position.set(0.72, 0, -0.15);
            michelle.container.rotation.y = -0.15;
            playClip(michelle, { SambaDance: 1 }, t);
          }

          // Guard Bot happily gives ThumbsUp -> Wave to camera, completely oblivious!
          if (robot) {
            robot.container.position.set(-0.38, 0, -0.45);
            robot.container.rotation.y = 0.1;
            if (lt < 0.85) {
              playClip(robot, { ThumbsUp: 1 }, lt * 1.2);
            } else {
              playClip(robot, { Wave: 1 }, (lt - 0.85) * 1.3);
            }
          }

          // Xbot inside VIP zone behind the gate, nodding in victory!
          if (xbot) {
            xbot.container.position.set(0.05, 0, -2.45);
            xbot.container.rotation.y = 0.05;
            playClip(xbot, { agree: 1 }, lt * 1.2);
          }

          // 40mm Pull-Back Finale showing all 3 actors & VIP gate
          setFocalMm(40);
          camera.position.set(lerp(0.2, 0.0, p), lerp(1.2, 1.55, p), lerp(2.85, 4.1, smoothstep(p)));
          camera.lookAt(0.1, 1.05, -0.8);
          camera.rotation.z = 0;

          updateSlate('CUT 05/05', 40, 'PULL-BACK FINALE', '결국 잠입 대성공 · 경비봇은 따봉(👍) 중');
        }
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        setFocalMm(40);
      },
      dispose() {
        isDisposed = true;
        disposables.forEach((d) => d.dispose?.());
      },
    };
  },
};
