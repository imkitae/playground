import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

export default {
  id: 'vrm-anime-skit',
  title: '06. 새벽 3시 다이어트 (VRM 1.0)',
  subtitle: '실제 리깅 VRM 캐릭터 · 표정 블렌드쉐입 · SpringBone 물리 · 블룸 연출',
  duration: 9,
  tags: ['vrm-1.0', 'rigged', 'bloom', 'commercial'],
  accent: '#a855f7',

  create({ THREE, renderer, width, height, onStatus }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090616');
    scene.fog = new THREE.FogExp2('#0c0720', 0.045);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 1.38, 2.75);
    scene.add(camera);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // ------------------------------------------------------------------
    // 1. Commercial Anime Post-Processing (RenderPass + Subtle Bloom)
    // ------------------------------------------------------------------
    const composer = new EffectComposer(renderer);
    composer.setSize(width, height);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.34, // strength: crisp neon glow without washing out MToon skin
      0.52, // radius
      0.86  // threshold
    );
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    // ------------------------------------------------------------------
    // 2. Studio 3-Point Anime Lighting Rig (Tailored for VRM MToon)
    // ------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight('#c4b5fd', '#1e1b4b', 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 2.2);
    keyLight.position.set(1.8, 2.8, 2.4);
    scene.add(keyLight);

    const rimCyan = new THREE.DirectionalLight('#38bdf8', 1.8);
    rimCyan.position.set(-2.4, 2.2, -2.2);
    scene.add(rimCyan);

    const rimPink = new THREE.DirectionalLight('#f43f5e', 1.5);
    rimPink.position.set(2.2, 1.4, -2.0);
    scene.add(rimPink);

    const propLight = new THREE.PointLight('#fbbf24', 0, 5);
    propLight.position.set(0, 1.15, 0.75);
    scene.add(propLight);

    // ------------------------------------------------------------------
    // 3. Atmospheric Late-Night Neon Alley Backdrop + Wet Street Floor
    // ------------------------------------------------------------------
    const floor = new THREE.Mesh(
      track(new THREE.CircleGeometry(14, 48)),
      track(new THREE.MeshStandardMaterial({
        color: '#0d0b1a',
        roughness: 0.18,
        metalness: 0.72,
      }))
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const grid = new THREE.PolarGridHelper(9, 12, 8, 48, '#312e81', '#1e1b4b');
    grid.position.y = 0.004;
    scene.add(grid);

    // Gradient twilight backdrop dome
    function makeCanvasPlane(drawFn, cw, ch, worldW, worldH, { depthTest = true, renderOrder = 0 } = {}) {
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext('2d');
      drawFn(ctx, cw, ch);
      const tex = track(new THREE.CanvasTexture(c));
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = track(new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthTest,
        depthWrite: depthTest,
      }));
      const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(worldW, worldH)), mat);
      mesh.renderOrder = renderOrder;
      return { mesh, canvas: c, ctx, tex };
    }

    const skyBackdrop = makeCanvasPlane((ctx, cw, ch) => {
      const g = ctx.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0.0, '#070414');
      g.addColorStop(0.45, '#1d1042');
      g.addColorStop(0.8, '#581c5c');
      g.addColorStop(1.0, '#c2415c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
    }, 256, 512, 26, 20, { depthTest: true, renderOrder: -5 });
    skyBackdrop.mesh.position.set(0, 5.5, -11);
    scene.add(skyBackdrop.mesh);

    // Glowing Neon Alley Signs (triggering subtle Bloom!)
    function addNeonSign(label, borderHex, bgHex, x, y, z, ry = 0) {
      const sign = makeCanvasPlane((ctx, cw, ch) => {
        ctx.fillStyle = bgHex;
        ctx.strokeStyle = borderHex;
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.roundRect(12, 12, cw - 24, ch - 24, 24);
        ctx.fill();
        ctx.stroke();

        ctx.shadowColor = borderHex;
        ctx.shadowBlur = 18;
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 64px "Pretendard", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const chars = [...label];
        const step = (ch - 90) / Math.max(1, chars.length);
        chars.forEach((chStr, idx) => {
          ctx.fillText(chStr, cw / 2, 72 + idx * step);
        });
      }, 150, 360, 0.85, 2.05, { depthTest: true });
      sign.mesh.position.set(x, y, z);
      sign.mesh.rotation.y = ry;
      scene.add(sign.mesh);
      return sign.mesh;
    }

    addNeonSign('24시', '#38bdf8', '#0c1538', -2.35, 2.25, -4.4, 0.25);
    addNeonSign('심야식당', '#ff3b7f', '#2b0924', 2.45, 2.45, -4.8, -0.25);
    addNeonSign('라멘', '#facc15', '#2a1608', -1.45, 3.2, -6.2, 0.12);

    // Floating Depth-of-Field Bokeh Orbs (cinematic anime night vibe)
    const bokehGroup = new THREE.Group();
    const bokehPalette = ['#38bdf8', '#f43f5e', '#facc15', '#c084fc'];
    const bokehOrbs = [];
    for (let i = 0; i < 32; i++) {
      const col = bokehPalette[i % bokehPalette.length];
      const orb = new THREE.Mesh(
        track(new THREE.CircleGeometry(0.12 + (i % 4) * 0.08, 16)),
        track(new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.28 + (i % 3) * 0.12,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }))
      );
      const bx = (Math.sin(i * 19.3) * 4.5);
      const by = 0.6 + ((i * 0.67) % 3.6);
      const bz = -2.2 - (i % 6) * 1.1;
      orb.position.set(bx, by, bz);
      bokehGroup.add(orb);
      bokehOrbs.push({ mesh: orb, baseY: by, phase: i * 0.9 });
    }
    scene.add(bokehGroup);

    // ------------------------------------------------------------------
    // 4. Hero Temptation Prop: Steaming Golden Ramen Bowl
    // ------------------------------------------------------------------
    const ramenGroup = new THREE.Group();
    ramenGroup.position.set(0, 0.92, 0.68);
    ramenGroup.visible = false;
    scene.add(ramenGroup);

    const bowlPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.11, 0.0),
      new THREE.Vector2(0.12, 0.03),
      new THREE.Vector2(0.22, 0.12),
      new THREE.Vector2(0.24, 0.21),
      new THREE.Vector2(0.22, 0.21),
      new THREE.Vector2(0.19, 0.12),
      new THREE.Vector2(0.0, 0.11),
    ];
    const bowlMesh = new THREE.Mesh(
      track(new THREE.LatheGeometry(bowlPts, 24)),
      track(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.22, metalness: 0.2 }))
    );
    ramenGroup.add(bowlMesh);

    // Golden broth surface
    const broth = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.21, 24)),
      track(new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#f59e0b',
        emissiveIntensity: 0.55,
        roughness: 0.15,
      }))
    );
    broth.rotation.x = -Math.PI / 2;
    broth.position.y = 0.175;
    ramenGroup.add(broth);

    // Narutomaki + egg + nori toppings
    const egg = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.055, 12, 10)),
      track(new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.3 }))
    );
    egg.scale.set(1.2, 0.45, 0.95);
    egg.position.set(-0.07, 0.19, 0.02);
    ramenGroup.add(egg);

    const yolk = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.03, 10, 10)),
      track(new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#f97316', emissiveIntensity: 0.4 }))
    );
    yolk.scale.set(1, 0.5, 1);
    yolk.position.set(-0.07, 0.21, 0.02);
    ramenGroup.add(yolk);

    const nori = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.11, 0.14, 0.01)),
      track(new THREE.MeshStandardMaterial({ color: '#064e3b', roughness: 0.7 }))
    );
    nori.position.set(0.09, 0.22, -0.07);
    nori.rotation.set(-0.25, -0.35, -0.15);
    ramenGroup.add(nori);

    // Golden radiant halo ring behind the bowl
    const ramenHalo = new THREE.Mesh(
      track(new THREE.RingGeometry(0.24, 0.31, 28)),
      track(new THREE.MeshBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      }))
    );
    ramenHalo.position.set(0, 0.16, -0.08);
    ramenGroup.add(ramenHalo);

    // Rising steam puffs
    const steamPuffs = [];
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.045, 10, 10)),
        track(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }))
      );
      ramenGroup.add(puff);
      steamPuffs.push(puff);
    }

    // ------------------------------------------------------------------
    // 5. Anime Direction Overlays: Speedlines, Letterbox, Flash, Captions
    // ------------------------------------------------------------------
    const speedlines = makeCanvasPlane((ctx, cw, ch) => {
      ctx.clearRect(0, 0, cw, ch);
      ctx.translate(cw / 2, ch / 2);
      for (let i = 0; i < 58; i++) {
        const a = (i / 58) * Math.PI * 2;
        const inner = 230 + (i % 5) * 30;
        const outer = 760;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(inner, 0);
        ctx.lineTo(outer, -8 - (i % 3) * 5);
        ctx.lineTo(outer, 8 + (i % 3) * 5);
        ctx.closePath();
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(10,6,22,0.82)';
        ctx.fill();
        ctx.restore();
      }
    }, 720, 1280, 3.2, 5.7, { depthTest: false, renderOrder: 20 });
    speedlines.mesh.position.set(0, 0, -3.5);
    speedlines.mesh.visible = false;
    camera.add(speedlines.mesh);

    // Letterbox bars
    const barMat = track(new THREE.MeshBasicMaterial({ color: 0x05030b, depthTest: false, depthWrite: false }));
    const barGeo = track(new THREE.PlaneGeometry(4.5, 1.1));
    const topBar = new THREE.Mesh(barGeo, barMat);
    const botBar = new THREE.Mesh(barGeo, barMat);
    topBar.renderOrder = 26;
    botBar.renderOrder = 26;
    camera.add(topBar, botBar);

    // White impact flash
    const flashPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(5, 8)),
      track(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthTest: false }))
    );
    flashPlane.position.set(0, 0, -3.2);
    flashPlane.renderOrder = 30;
    camera.add(flashPlane);

    // Manga SFX Sprites
    function makeSfxSprite(text, fg, bg, w = 320, h = 150, worldW = 0.72) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (bg) {
        ctx.fillStyle = bg;
        ctx.strokeStyle = '#090612';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.roundRect(12, 12, w - 24, h - 24, 24);
        ctx.fill();
        ctx.stroke();
      }
      ctx.font = '900 72px "Impact", "Pretendard", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 11;
      ctx.strokeStyle = '#090612';
      ctx.strokeText(text, w / 2, h / 2 + 2);
      ctx.fillStyle = fg;
      ctx.fillText(text, w / 2, h / 2 + 2);
      const tex = track(new THREE.CanvasTexture(c));
      tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })));
      sp.scale.set(worldW, worldW * (h / w), 1);
      sp.renderOrder = 24;
      return sp;
    }

    const fxMenacing = makeSfxSprite('ゴゴゴ...', '#c084fc', null, 380, 150, 0.85);
    const fxSparkle = makeSfxSprite('✨', '#fef08a', null, 180, 180, 0.45);
    const fxHeart = makeSfxSprite('♥', '#fb7185', null, 180, 180, 0.42);
    scene.add(fxMenacing, fxSparkle, fxHeart);

    // Top Comic Caption Card
    let currentCaption = '';
    const captionCard = makeCanvasPlane(() => {}, 680, 126, 1.98, 0.37, { depthTest: false, renderOrder: 34 });
    captionCard.mesh.position.set(0, 1.44, -3.5);
    camera.add(captionCard.mesh);

    function setCaption(text, bg = '#ffe600', fg = '#090612') {
      if (text === currentCaption) return;
      currentCaption = text;
      const { ctx, canvas: c, tex } = captionCard;
      ctx.clearRect(0, 0, c.width, c.height);
      if (!text) {
        tex.needsUpdate = true;
        return;
      }
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#090612';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.roundRect(14, 14, c.width - 28, c.height - 28, 22);
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 40px "Pretendard", "Apple SD Gothic Neo", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = fg;
      ctx.fillText(text, c.width / 2, c.height / 2 + 2);
      tex.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    // 6. VRM 1.0 Rigged Character Loader (+ Custom .vrm Swap Support)
    // ------------------------------------------------------------------
    let activeVrm = null;
    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0, 1.45, 2.5);
    scene.add(lookAtTarget);

    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    function loadVrmFromUrl(url, label = 'VRM 1.0 기본 캐릭터') {
      onStatus?.(`로딩 중: ${label}...`);
      setCaption('VRM 캐릭터 로딩 중...', '#1e293b', '#f8fafc');

      loader.load(
        url,
        (gltf) => {
          const vrm = gltf.userData.vrm;
          if (!vrm) {
            onStatus?.('유효한 VRM 파일이 아닙니다.');
            return;
          }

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

          if (vrm.lookAt) {
            vrm.lookAt.target = lookAtTarget;
          }

          scene.add(vrm.scene);
          activeVrm = vrm;
          onStatus?.(`로드 완료: ${label} (본 ${Object.keys(vrm.humanoid?.humanBones || {}).length}개)`);
        },
        (evt) => {
          if (evt.total > 0) {
            const pct = Math.round((evt.loaded / evt.total) * 100);
            onStatus?.(`로딩 중: ${label} (${pct}%)`);
          }
        },
        (err) => {
          console.error('VRM load failed:', err);
          onStatus?.(`VRM 로드 실패: ${err.message || err}`);
        }
      );
    }

    // Load bundled commercial-grade VRM 1.0 character immediately
    loadVrmFromUrl('./assets/models/vrm-hero.vrm', 'VRM1_Constraint_Twist_Sample.vrm');

    // Helper: set normalized humanoid bone rotation safely
    function setBone(name, rx = 0, ry = 0, rz = 0) {
      const node = activeVrm?.humanoid?.getNormalizedBoneNode(name);
      if (node) node.rotation.set(rx, ry, rz);
    }

    const ALL_EXPRS = ['happy', 'angry', 'surprised', 'sad', 'relaxed', 'aa', 'oh', 'ee', 'ou', 'blink'];
    function setExpressions(weights) {
      const em = activeVrm?.expressionManager;
      if (!em) return;
      for (const key of ALL_EXPRS) {
        em.setValue(key, weights[key] || 0);
      }
    }

    function clamp01(v) {
      return Math.max(0, Math.min(1, v));
    }
    function easeOutBack(x) {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }

    // ------------------------------------------------------------------
    // 7. 9.0-Second Directed VRM Anime Skit ("새벽 3시, 다이어트 선언")
    // ------------------------------------------------------------------
    return {
      scene,
      camera,
      loadCustomVrm(blobUrl, filename) {
        loadVrmFromUrl(blobUrl, filename);
      },
      update(t, dt) {
        // Animate ambient bokeh orbs
        bokehOrbs.forEach((b) => {
          b.mesh.position.y = b.baseY + Math.sin(t * 1.1 + b.phase) * 0.14;
        });

        // Reset overlays
        speedlines.mesh.visible = false;
        fxMenacing.visible = false;
        fxSparkle.visible = false;
        fxHeart.visible = false;
        flashPlane.material.opacity = 0;
        ramenGroup.visible = false;
        propLight.intensity = 0;

        // Letterbox slams in during Beats 1 & 3 (dramatic resolve + inner battle)
        const inDrama = (t < 2.2) || (t >= 4.2 && t < 6.2);
        const lb = inDrama ? 1.0 : 0.0;
        topBar.position.set(0, 2.35 - lb * 0.44, -3.45);
        botBar.position.set(0, -2.35 + lb * 0.44, -3.45);

        // Steam animation for ramen bowl
        ramenHalo.rotation.z = t * 1.8;
        steamPuffs.forEach((p, i) => {
          const cyc = (t * 0.9 + i * 0.16) % 1;
          p.position.set(Math.sin(cyc * Math.PI * 2 + i) * 0.08, 0.22 + cyc * 0.48, 0);
          p.scale.setScalar(0.5 + cyc * 0.9);
          p.material.opacity = (1 - cyc) * 0.55;
        });

        if (!activeVrm) return;

        // Auto-blink pulse
        const blinkCycle = t % 2.9;
        const autoBlink = blinkCycle > 2.76 ? Math.sin(((blinkCycle - 2.76) / 0.14) * Math.PI) : 0;
        const talkWave = Math.max(0, Math.sin(t * 22)) * 0.72;

        // Baseline relaxed standing posture
        setBone('hips', 0, 0, 0);
        setBone('spine', 0, 0, 0);
        setBone('chest', 0, 0, 0);
        setBone('neck', 0, 0, 0);
        setBone('head', 0, 0, 0);
        setBone('leftUpperArm', 0, 0, -1.18);
        setBone('rightUpperArm', 0, 0, 1.18);
        setBone('leftLowerArm', 0, 0.12, 0);
        setBone('rightLowerArm', 0, -0.12, 0);
        setBone('leftHand', 0, 0, 0);
        setBone('rightHand', 0, 0, 0);

        // ============================================================
        // BEAT 1 (0.0s ~ 2.2s): Heroic Diet Resolution Monologue
        // ============================================================
        if (t < 2.2) {
          const p = clamp01(t / 2.2);
          camera.fov = 33 - p * 3;
          camera.updateProjectionMatrix();
          camera.position.set(0.18 - p * 0.18, 1.32, 2.15 - p * 0.32);
          camera.lookAt(0, 1.38, 0);
          camera.rotation.z = -0.04;

          lookAtTarget.position.copy(camera.position);

          // Heroic confident pose: right fist raised, chest puffed
          setBone('spine', -0.05, -0.12, 0);
          setBone('chest', -0.04, 0.08, 0);
          setBone('head', -0.04 + Math.sin(t * 6) * 0.03, 0.04, 0.04);
          setBone('rightUpperArm', -0.55, 0.25, 0.75);
          setBone('rightLowerArm', 0, -1.45, -0.3);
          setBone('leftUpperArm', -0.15, 0.1, -1.12);
          setBone('leftLowerArm', 0, 0.45, 0);

          setExpressions({
            angry: 0.78,
            aa: t > 0.25 && t < 1.9 ? talkWave : 0,
            blink: autoBlink,
          });

          setCaption('"오늘부터 진짜 야식 끊는다!!"', '#38bdf8', '#090612');
        }

        // ============================================================
        // BEAT 2 (2.2s ~ 4.2s): Golden Ramen Temptation Appears!
        // ============================================================
        else if (t < 4.2) {
          const p = clamp01((t - 2.2) / 2.0);
          const drop = easeOutBack(clamp01((t - 2.2) / 0.55));

          ramenGroup.visible = true;
          ramenGroup.position.set(0, 1.02 + (1 - drop) * 0.5 + Math.sin(t * 4) * 0.025, 0.62);
          ramenGroup.rotation.y = t * 0.8;
          propLight.intensity = 6.5;

          camera.fov = 36;
          camera.updateProjectionMatrix();
          camera.position.set(-0.22 + p * 0.35, 1.32, 2.38 - p * 0.2);
          camera.lookAt(0, 1.24, 0.2);
          camera.rotation.z = 0;

          // Eyes & head snap straight onto the glowing ramen bowl!
          lookAtTarget.position.copy(ramenGroup.position);

          setBone('spine', 0.14 * drop, 0, 0);
          setBone('head', 0.22 * drop, Math.sin(t * 3) * 0.06, 0.08);
          setBone('leftUpperArm', -0.35, 0.2, -0.95);
          setBone('leftLowerArm', 0, 0.9, 0);
          setBone('rightUpperArm', -0.35, -0.2, 0.95);
          setBone('rightLowerArm', 0, -0.9, 0);

          fxSparkle.visible = true;
          fxSparkle.position.set(0.32, 1.32 + Math.sin(t * 8) * 0.04, 0.62);

          setExpressions({
            surprised: 0.85,
            oh: 0.55,
            blink: 0,
          });

          setCaption('(꼬르륵...) "...딱 한 입만?"', '#facc15', '#090612');
        }

        // ============================================================
        // BEAT 3 (4.2s ~ 6.2s): Inner Anime Battle — Speedlines & Cut-In!
        // ============================================================
        else if (t < 6.2) {
          const p = clamp01((t - 4.2) / 2.0);
          const shake = Math.sin(t * 75) * 0.018;

          camera.fov = 28 - p * 3;
          camera.updateProjectionMatrix();
          camera.position.set(shake, 1.46 + shake * 0.5, 1.42 - p * 0.15);
          camera.lookAt(0, 1.44, 0);
          camera.rotation.z = 0.13 + shake * 1.4;

          lookAtTarget.position.copy(camera.position);

          // Hands raised near head in dramatic anime agony!
          const panic = Math.sin(t * 18) * 0.12;
          setBone('spine', -0.06, 0, panic * 0.3);
          setBone('head', -0.08, Math.sin(t * 22) * 0.16, panic);
          setBone('leftUpperArm', -0.95, 0.4, -0.55);
          setBone('leftLowerArm', 0, 1.65, 0);
          setBone('rightUpperArm', -0.95, -0.4, 0.55);
          setBone('rightLowerArm', 0, -1.65, 0);

          speedlines.mesh.visible = true;
          speedlines.mesh.rotation.z = Math.floor(t * 16) * 0.28;

          fxMenacing.visible = true;
          fxMenacing.position.set(-0.42, 1.66, 0.35);

          setExpressions({
            angry: p < 0.5 ? 0.9 : 0.35,
            sad: p >= 0.5 ? 0.8 : 0.0,
            aa: talkWave * 0.9,
            blink: 0,
          });

          setCaption('"안 돼!! 정신 차려!!"', '#ff2a55', '#ffffff');
        }

        // ============================================================
        // BEAT 4 (6.2s ~ 9.0s): Instant Defeat — Happy Sparkle Punchline!
        // ============================================================
        else {
          const p = clamp01((t - 6.2) / 2.8);

          // Bright 2-frame comedic flash transition
          if (t < 6.36) {
            flashPlane.material.opacity = 1 - (t - 6.2) / 0.16;
          }

          ramenGroup.visible = true;
          ramenGroup.position.set(0.26, 1.04 + Math.sin(t * 5) * 0.02, 0.55);
          ramenGroup.rotation.y = t * 1.1;
          propLight.intensity = 7.0;

          camera.fov = 35;
          camera.updateProjectionMatrix();
          camera.position.set(0, 1.36, 2.28);
          camera.lookAt(0, 1.32, 0);
          camera.rotation.z = 0;

          lookAtTarget.position.copy(camera.position);

          // Cheerful bounce + happy wave!
          const bounce = Math.abs(Math.sin(t * 6.5)) * 0.04;
          setBone('hips', 0, 0, Math.sin(t * 4) * 0.04);
          setBone('spine', 0.04, 0.06, Math.sin(t * 4) * 0.05);
          setBone('head', -0.03 + bounce, -0.06, Math.sin(t * 4.5) * 0.12);
          setBone('leftUpperArm', -0.6, 0.15, -0.45);
          setBone('leftLowerArm', 0, 1.15, 0.3 + Math.sin(t * 10) * 0.22);
          setBone('rightUpperArm', -0.45, -0.25, 0.85);
          setBone('rightLowerArm', 0, -1.1, 0);

          fxSparkle.visible = true;
          fxSparkle.position.set(-0.42, 1.65 + bounce, 0.25);
          fxHeart.visible = true;
          fxHeart.position.set(0.42, 1.62 + Math.sin(t * 6) * 0.05, 0.25);

          setExpressions({
            happy: 1.0,
            aa: 0.35 + Math.max(0, Math.sin(t * 14)) * 0.35,
            blink: 0,
          });

          setCaption('"내일부터 1일차 ♥ (존맛)"', '#ffedd5', '#ea580c');
        }

        // Critical: update VRM humanoid, expressions, lookAt & SpringBone hair/cloth physics!
        activeVrm.update(dt);
      },
      render() {
        composer.render();
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        composer.setSize(w, h);
        bloomPass.setSize(w, h);
      },
      dispose() {
        if (activeVrm) {
          scene.remove(activeVrm.scene);
          VRMUtils.deepDispose(activeVrm.scene);
          activeVrm = null;
        }
        composer.dispose();
        disposables.forEach((d) => d.dispose?.());
      },
    };
  },
};
