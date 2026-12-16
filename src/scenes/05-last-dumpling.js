export default {
  id: 'last-dumpling',
  title: '05. 마지막 만두 (CN × Anime 꽁트)',
  subtitle: '커스텀 툰/하프톤 셰이더 · 법선 잉크 아웃라인 · 스미어/임팩트프레임 9초 단편',
  duration: 9,
  tags: ['toon-shader', 'modeling', 'anime-fx', 'comedy'],
  accent: '#ff4d6d',

  create({ THREE, width, height }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0f0820');

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 160);
    scene.add(camera);

    const disposables = [];
    function track(res) {
      disposables.push(res);
      return res;
    }

    // ------------------------------------------------------------------
    // 1. Custom GLSL Anime Cel-Shader (Warm/Cool Shadow + Rim + Halftone)
    //    & Normal-Extruded Uniform Comic Ink Outline Shader
    // ------------------------------------------------------------------
    const LIGHT_DIR = new THREE.Vector3(0.42, 0.72, 0.56).normalize();

    function createAnimeMat(hex, {
      shadowTint = '#2b1647',
      rimColor = '#ff7ab6',
      rimPower = 3.2,
      rimStrength = 0.58,
      specStrength = 0.18,
      specSize = 0.92,
      halftone = 0.18,
      emissive = '#000000',
      emissiveStrength = 0.0,
    } = {}) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uBaseColor: { value: new THREE.Color(hex) },
          uShadowTint: { value: new THREE.Color(shadowTint) },
          uRimColor: { value: new THREE.Color(rimColor) },
          uLightDir: { value: LIGHT_DIR },
          uRimPower: { value: rimPower },
          uRimStrength: { value: rimStrength },
          uSpecStrength: { value: specStrength },
          uSpecSize: { value: specSize },
          uHalftone: { value: halftone },
          uEmissive: { value: new THREE.Color(emissive) },
          uEmissiveStrength: { value: emissiveStrength },
          uImpactMode: { value: 0.0 },
        },
        vertexShader: `
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vViewDir = normalize(cameraPosition - worldPos.xyz);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uBaseColor;
          uniform vec3 uShadowTint;
          uniform vec3 uRimColor;
          uniform vec3 uLightDir;
          uniform float uRimPower;
          uniform float uRimStrength;
          uniform float uSpecStrength;
          uniform float uSpecSize;
          uniform float uHalftone;
          uniform vec3 uEmissive;
          uniform float uEmissiveStrength;
          uniform float uImpactMode;

          varying vec3 vNormalW;
          varying vec3 vViewDir;

          void main() {
            vec3 N = normalize(vNormalW);
            vec3 V = normalize(vViewDir);
            vec3 L = normalize(uLightDir);

            float ndl = dot(N, L);

            // Hard 3-band anime cel ramp (lit / mid / cool shadow)
            float litBand = smoothstep(0.08, 0.12, ndl);
            float deepShadow = 1.0 - smoothstep(-0.32, -0.26, ndl);

            vec3 shadowCol = mix(uBaseColor * 0.62, uShadowTint, 0.36);
            vec3 deepCol = mix(uBaseColor * 0.42, uShadowTint, 0.55);
            vec3 col = mix(shadowCol, uBaseColor, litBand);
            col = mix(col, deepCol, deepShadow * 0.65);

            // Subtle comic Ben-Day halftone dots inside shadow zone
            if (uHalftone > 0.0 && litBand < 0.5) {
              vec2 cell = fract(gl_FragCoord.xy / 7.5) - 0.5;
              float dotMask = 1.0 - smoothstep(0.18, 0.24, length(cell));
              col = mix(col, deepCol * 0.72, dotMask * uHalftone * (1.0 - litBand));
            }

            // Crisp anime specular band
            vec3 H = normalize(L + V);
            float ndh = max(dot(N, H), 0.0);
            float spec = smoothstep(uSpecSize, uSpecSize + 0.025, ndh);
            col += vec3(1.0, 0.98, 0.92) * spec * uSpecStrength;

            // Backlit anime rim light
            float fresnel = pow(1.0 - max(dot(N, V), 0.0), uRimPower);
            float rimMask = smoothstep(0.45, 0.58, fresnel) * (0.4 + 0.6 * litBand);
            col += uRimColor * rimMask * uRimStrength;

            // Emissive boost
            col += uEmissive * uEmissiveStrength;

            // Impact-frame stark Trigger/Gainax B&W / Crimson override
            if (uImpactMode > 0.5) {
              float bw = step(0.12, ndl);
              col = uImpactMode > 1.5
                ? mix(vec3(0.05, 0.02, 0.08), vec3(1.0, 0.22, 0.36), bw)
                : mix(vec3(0.04, 0.03, 0.07), vec3(1.0, 0.98, 0.92), bw);
            }

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      return track(mat);
    }

    const animeMats = [];
    function regAnimeMat(hex, opts) {
      const m = createAnimeMat(hex, opts);
      animeMats.push(m);
      return m;
    }

    function createOutlineMat(thickness = 0.028, colorHex = '#090612') {
      const mat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uThickness: { value: thickness },
          uColor: { value: new THREE.Color(colorHex) },
        },
        vertexShader: `
          uniform float uThickness;
          void main() {
            vec3 displaced = position + normalize(normal) * uThickness;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          void main() {
            gl_FragColor = vec4(uColor, 1.0);
          }
        `,
      });
      return track(mat);
    }

    const inkThin = createOutlineMat(0.018);
    const inkMed = createOutlineMat(0.032);
    const inkBold = createOutlineMat(0.045);

    function addPart(parent, geo, mat, {
      pos = [0, 0, 0],
      rot = [0, 0, 0],
      scale = [1, 1, 1],
      ink = inkMed,
    } = {}) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      mesh.rotation.set(...rot);
      mesh.scale.set(...scale);
      if (ink) {
        const outline = new THREE.Mesh(geo, ink);
        mesh.add(outline);
      }
      parent.add(mesh);
      return mesh;
    }

    // Helper: Canvas plane / sprite for crisp 2D manga graphics & HUD
    function makeCanvasPlane(drawFn, cw, ch, worldW, worldH, { depthTest = false, renderOrder = 20 } = {}) {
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

    function makeComicSprite(text, {
      bg = '#ffe600',
      fg = '#090612',
      stroke = '#090612',
      font = '900 76px "Impact", "Arial Black", sans-serif',
      w = 380,
      h = 180,
      worldW = 1.9,
      burst = false,
      tilt = 0,
    } = {}) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');

      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(tilt);

      if (burst) {
        ctx.beginPath();
        const spikes = 16;
        for (let i = 0; i < spikes * 2; i++) {
          const r = i % 2 === 0 ? Math.min(w, h) * 0.48 : Math.min(w, h) * 0.27;
          const a = (i / (spikes * 2)) * Math.PI * 2;
          const px = Math.cos(a) * r * (w / h) * 0.7;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.lineWidth = 10;
        ctx.strokeStyle = stroke;
        ctx.stroke();
      } else if (bg) {
        ctx.fillStyle = bg;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.roundRect(-w * 0.44, -h * 0.38, w * 0.88, h * 0.76, 26);
        ctx.fill();
        ctx.stroke();
      }

      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 12;
      ctx.strokeStyle = stroke;
      ctx.strokeText(text, 0, 2);
      ctx.fillStyle = fg;
      ctx.fillText(text, 0, 2);
      ctx.restore();

      const tex = track(new THREE.CanvasTexture(c));
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = track(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(worldW, worldW * (h / w), 1);
      sprite.renderOrder = 22;
      return sprite;
    }

    // ------------------------------------------------------------------
    // 2. Stylized Late-Night Alley & Ramen Stall Background
    // ------------------------------------------------------------------
    // Twilight-to-sunset anime sky backdrop
    const sky = makeCanvasPlane((ctx, cw, ch) => {
      const g = ctx.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0.0, '#0a051c');
      g.addColorStop(0.35, '#25104a');
      g.addColorStop(0.68, '#7c2564');
      g.addColorStop(0.92, '#f97316');
      g.addColorStop(1.0, '#fde047');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);

      // Stylized stars
      ctx.fillStyle = '#fffbeb';
      for (let i = 0; i < 42; i++) {
        const sx = (Math.sin(i * 91.7) * 0.5 + 0.5) * cw;
        const sy = (Math.cos(i * 47.3) * 0.5 + 0.5) * ch * 0.45;
        const r = i % 5 === 0 ? 3.5 : 1.8;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 512, 768, 44, 38, { depthTest: true, renderOrder: -10 });
    sky.mesh.position.set(0, 4.5, -20);
    scene.add(sky.mesh);

    // Giant stylized moon + flat graphic CN clouds
    const moon = new THREE.Mesh(
      track(new THREE.CircleGeometry(3.5, 36)),
      track(new THREE.MeshBasicMaterial({ color: '#fef08a' }))
    );
    moon.position.set(-3.0, 6.4, -18.5);
    scene.add(moon);

    const cloudGroup = new THREE.Group();
    const cloudMat = track(new THREE.MeshBasicMaterial({ color: '#4c1d6e', transparent: true, opacity: 0.72 }));
    [[-4.5, 5.4, 3.8, 0.55], [3.6, 7.1, 4.4, 0.5], [-0.4, 4.4, 3.2, 0.42]].forEach(([cx, cy, cw, ch]) => {
      const cl = new THREE.Mesh(track(new THREE.CapsuleGeometry(ch, cw, 6, 12)), cloudMat);
      cl.rotation.z = Math.PI / 2;
      cl.position.set(cx, cy, -17.5);
      cloudGroup.add(cl);
    });
    scene.add(cloudGroup);

    // Layered City Skyline + Glowing Neon Alley Signs
    const cityGroup = new THREE.Group();
    const bldgMatFar = track(new THREE.MeshBasicMaterial({ color: '#1b0f36' }));
    const bldgMatNear = track(new THREE.MeshBasicMaterial({ color: '#110824' }));
    const winGold = track(new THREE.MeshBasicMaterial({ color: '#fde047' }));
    const winCyan = track(new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
    const winPink = track(new THREE.MeshBasicMaterial({ color: '#fb7185' }));

    const bldgs = [
      [-9.2, 6.4, 2.5, -16.2, bldgMatFar],
      [-6.5, 8.2, 2.3, -15.4, bldgMatNear],
      [-3.9, 5.8, 2.4, -16.0, bldgMatFar],
      [-1.3, 9.0, 2.4, -15.2, bldgMatNear],
      [1.4, 6.5, 2.6, -15.8, bldgMatFar],
      [4.2, 8.6, 2.3, -15.2, bldgMatNear],
      [6.9, 5.6, 2.5, -16.0, bldgMatFar],
      [9.4, 7.4, 2.4, -15.4, bldgMatNear],
    ];
    bldgs.forEach(([bx, bh, bw, bz, mat], idx) => {
      const b = new THREE.Mesh(track(new THREE.BoxGeometry(bw, bh, 1)), mat);
      b.position.set(bx, bh / 2 - 2.6, bz);
      cityGroup.add(b);
      for (let wy = 0; wy < Math.floor(bh) - 1; wy++) {
        for (let wx = -1; wx <= 1; wx += 2) {
          if ((idx * 3 + wy + wx) % 2 === 0) {
            const wm = (idx + wy) % 4 === 0 ? winCyan : (idx + wy) % 5 === 0 ? winPink : winGold;
            const w = new THREE.Mesh(track(new THREE.PlaneGeometry(0.32, 0.44)), wm);
            w.position.set(bx + wx * 0.48, -1.7 + wy * 0.88, bz + 0.52);
            cityGroup.add(w);
          }
        }
      }
    });

    // Vertical Neon Alley Signs in background
    function makeNeonSign(label, bg, glow, x, y, z) {
      const s = makeCanvasPlane((ctx, cw, ch) => {
        ctx.fillStyle = bg;
        ctx.strokeStyle = glow;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.roundRect(10, 10, cw - 20, ch - 20, 18);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 56px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        [...label].forEach((chStr, idx) => {
          ctx.fillText(chStr, cw / 2, 72 + idx * 72);
        });
      }, 120, 290, 0.95, 2.3, { depthTest: true, renderOrder: -2 });
      s.mesh.position.set(x, y, z);
      cityGroup.add(s.mesh);
    }
    makeNeonSign('야식', '#1e1b4b', '#38bdf8', -4.8, 2.8, -11.5);
    makeNeonSign('만두', '#3b0764', '#f43f5e', 4.9, 3.1, -11.5);
    scene.add(cityGroup);

    // Wooden Stall Structure & Counter Props
    const stallGroup = new THREE.Group();
    scene.add(stallGroup);

    const woodMain = regAnimeMat('#854d27', { shadowTint: '#2b1224', rimColor: '#fdba74', rimStrength: 0.35 });
    const woodDark = regAnimeMat('#451f14', { shadowTint: '#140814', rimColor: '#fb7185', rimStrength: 0.25 });
    const counterTopMat = regAnimeMat('#b45309', { shadowTint: '#3b1518', rimColor: '#fde047', specStrength: 0.25 });

    // Counter body & thick lip
    addPart(stallGroup, track(new THREE.BoxGeometry(9.4, 1.4, 2.7)), woodMain, {
      pos: [0, -1.58, 0.22],
      ink: inkBold,
    });
    addPart(stallGroup, track(new THREE.BoxGeometry(9.7, 0.24, 2.95)), counterTopMat, {
      pos: [0, -0.82, 0.24],
      ink: inkMed,
    });

    // Side pillars + top roof beam + tiled awning eave
    [-4.0, 4.0].forEach((px) => {
      addPart(stallGroup, track(new THREE.BoxGeometry(0.36, 8.6, 0.36)), woodDark, {
        pos: [px, 2.2, -0.65],
        ink: inkMed,
      });
    });
    addPart(stallGroup, track(new THREE.BoxGeometry(9.6, 0.42, 0.62)), woodDark, {
      pos: [0, 5.15, -0.65],
      ink: inkMed,
    });

    // Countertop Set Dressing: Soy Sauce Bottle, Chopstick Cup, Teacup
    const soyBottlePoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.16, 0.0),
      new THREE.Vector2(0.18, 0.26),
      new THREE.Vector2(0.08, 0.44),
      new THREE.Vector2(0.08, 0.56),
      new THREE.Vector2(0.1, 0.58),
      new THREE.Vector2(0.0, 0.58),
    ];
    const soyGeo = track(new THREE.LatheGeometry(soyBottlePoints, 16));
    addPart(stallGroup, soyGeo, regAnimeMat('#1e1b2e', { rimColor: '#fb7185', specStrength: 0.45 }), {
      pos: [-2.65, -0.7, 0.85],
      ink: inkThin,
    });
    addPart(stallGroup, track(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 12)), regAnimeMat('#ef4444'), {
      pos: [-2.65, -0.1, 0.85],
      ink: inkThin,
    });

    // Ceramic teacup on right side
    const cupPoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.14, 0.0),
      new THREE.Vector2(0.18, 0.28),
      new THREE.Vector2(0.16, 0.30),
      new THREE.Vector2(0.12, 0.05),
      new THREE.Vector2(0.0, 0.05),
    ];
    addPart(stallGroup, track(new THREE.LatheGeometry(cupPoints, 16)), regAnimeMat('#e2e8f0', { rimColor: '#38bdf8' }), {
      pos: [2.55, -0.7, 0.88],
      ink: inkThin,
    });

    // Noren Curtains (심 · 야 · 만 · 두)
    const norenFlaps = [];
    ['심', '야', '만', '두'].forEach((ch, i) => {
      const noren = makeCanvasPlane((ctx, cw, chH) => {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(0, 0, cw, chH);
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(0, chH - 26, cw, 26);
        ctx.strokeStyle = '#090612';
        ctx.lineWidth = 14;
        ctx.strokeRect(7, 7, cw - 14, chH - 14);
        ctx.fillStyle = '#fef3c7';
        ctx.font = '900 98px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ch, cw / 2, chH / 2 + 2);
      }, 180, 220, 1.22, 1.48, { depthTest: true, renderOrder: 0 });
      const pivot = new THREE.Group();
      pivot.position.set(-2.1 + i * 1.4, 4.95, -0.52);
      noren.mesh.position.set(0, -0.74, 0);
      pivot.add(noren.mesh);
      stallGroup.add(pivot);
      norenFlaps.push(pivot);
    });

    // Ribbed Paper Lanterns modeled with LatheGeometry
    const lanternPoints = [];
    for (let i = 0; i <= 16; i++) {
      const v = i / 16;
      const a = v * Math.PI;
      const rib = 1 + Math.sin(v * Math.PI * 7) * 0.05;
      lanternPoints.push(new THREE.Vector2(Math.sin(a) * 0.44 * rib, -Math.cos(a) * 0.56));
    }
    const lanternGeo = track(new THREE.LatheGeometry(lanternPoints, 18));
    const lanternMat = regAnimeMat('#ff3b30', {
      emissive: '#ff6b35',
      emissiveStrength: 0.42,
      rimColor: '#fde047',
      rimStrength: 0.75,
    });
    const capMat = regAnimeMat('#111827');
    const lanterns = [];
    [-3.25, 3.25].forEach((lx) => {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 4.92, 0.2);
      addPart(pivot, lanternGeo, lanternMat, { pos: [0, -0.78, 0], ink: inkMed });
      addPart(pivot, track(new THREE.CylinderGeometry(0.22, 0.24, 0.14, 14)), capMat, { pos: [0, -0.22, 0], ink: inkThin });
      addPart(pivot, track(new THREE.CylinderGeometry(0.22, 0.18, 0.14, 14)), capMat, { pos: [0, -1.34, 0], ink: inkThin });
      stallGroup.add(pivot);
      lanterns.push(pivot);
    });

    // ------------------------------------------------------------------
    // 3. Hero Prop: Ceramic Plate + Sculpted Pleated Golden Dumpling
    // ------------------------------------------------------------------
    const plateGroup = new THREE.Group();
    plateGroup.position.set(0, -0.68, 0.48);
    scene.add(plateGroup);

    const platePoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.56, 0.0),
      new THREE.Vector2(0.88, 0.14),
      new THREE.Vector2(0.84, 0.17),
      new THREE.Vector2(0.54, 0.06),
      new THREE.Vector2(0.0, 0.06),
    ];
    addPart(plateGroup, track(new THREE.LatheGeometry(platePoints, 28)), regAnimeMat('#f8fafc', {
      shadowTint: '#475569',
      rimColor: '#38bdf8',
      specStrength: 0.45,
    }), { ink: inkMed });

    const plateRimRing = new THREE.Mesh(
      track(new THREE.RingGeometry(0.62, 0.72, 28)),
      track(new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide }))
    );
    plateRimRing.rotation.x = -Math.PI / 2;
    plateRimRing.position.y = 0.12;
    plateGroup.add(plateRimRing);

    // Sculpted Golden Dumpling (crescent body + golden seared base + 7 pleats)
    const dumplingGroup = new THREE.Group();
    dumplingGroup.position.set(0, 0.26, 0);
    plateGroup.add(dumplingGroup);

    const dumpGoldMat = regAnimeMat('#facc15', {
      shadowTint: '#9a3412',
      rimColor: '#fef9c3',
      rimStrength: 0.85,
      specStrength: 0.62,
      specSize: 0.86,
      emissive: '#f59e0b',
      emissiveStrength: 0.18,
    });
    const dumpSearMat = regAnimeMat('#c2410c', { shadowTint: '#431407', rimColor: '#fb923c' });

    // Plump crescent dumpling body
    addPart(dumplingGroup, track(new THREE.SphereGeometry(0.36, 20, 14)), dumpGoldMat, {
      scale: [1.42, 0.8, 0.72],
      ink: inkMed,
    });
    // Crispy pan-fried bottom crust
    addPart(dumplingGroup, track(new THREE.CylinderGeometry(0.42, 0.36, 0.1, 18)), dumpSearMat, {
      pos: [0, -0.18, 0],
      scale: [1.12, 1, 0.65],
      ink: inkThin,
    });
    // 7 sculpted curved pleats along the ridge
    const pleatGeo = track(new THREE.CapsuleGeometry(0.068, 0.11, 6, 8));
    for (let i = -3; i <= 3; i++) {
      const ratio = i / 3;
      addPart(dumplingGroup, pleatGeo, dumpGoldMat, {
        pos: [ratio * 0.42, 0.23 - ratio * ratio * 0.11, 0.04],
        rot: [0.15, 0, -ratio * 0.55],
        scale: [0.95, 1.0, 0.65],
        ink: inkThin,
      });
    }

    // Divine Anime Food Sparkle Halo
    const haloMat = track(new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    }));
    const dumplingHalo = new THREE.Mesh(track(new THREE.RingGeometry(0.5, 0.72, 24)), haloMat);
    dumplingHalo.position.set(0, 0.12, -0.14);
    dumplingGroup.add(dumplingHalo);

    // Lone leftover crumb revealed at the punchline
    const crumb = addPart(plateGroup, track(new THREE.DodecahedronGeometry(0.065, 0)), dumpGoldMat, {
      pos: [0.1, 0.1, 0.05],
      ink: inkThin,
    });
    crumb.visible = false;

    // Stylized rising steam curls
    const steamPuffs = [];
    for (let i = 0; i < 5; i++) {
      const puff = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.1, 10, 10)),
        track(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72 }))
      );
      plateGroup.add(puff);
      steamPuffs.push(puff);
    }

    // ------------------------------------------------------------------
    // 4. Sculpted Characters (CN Silhouettes + Anime Hair/Eyes + Smear Ghosts)
    // ------------------------------------------------------------------
    // Sculpted CN Head LatheGeometry (wider forehead, tapered cute/sharp chin)
    const headProfile = [
      new THREE.Vector2(0.0, -0.58),
      new THREE.Vector2(0.26, -0.54),
      new THREE.Vector2(0.54, -0.34),
      new THREE.Vector2(0.68, -0.02),
      new THREE.Vector2(0.69, 0.28),
      new THREE.Vector2(0.56, 0.56),
      new THREE.Vector2(0.28, 0.68),
      new THREE.Vector2(0.0, 0.70),
    ];
    const sculptedHeadGeo = track(new THREE.LatheGeometry(headProfile, 22));

    function makeHairLock(points, radiusStart, radiusEnd, mat) {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
      const geo = track(new THREE.TubeGeometry(curve, 12, radiusStart, 8, false));
      // Taper tube toward tip for sharp anime hair spikes!
      const posAttr = geo.attributes.position;
      const v = new THREE.Vector3();
      const center = new THREE.Vector3();
      for (let i = 0; i < posAttr.count; i++) {
        const ringIdx = Math.floor(i / 9);
        const u = Math.min(1, ringIdx / 12);
        curve.getPointAt(u, center);
        v.fromBufferAttribute(posAttr, i);
        const taper = 1 - u * (1 - radiusEnd / radiusStart);
        v.sub(center).multiplyScalar(taper).add(center);
        posAttr.setXYZ(i, v.x, v.y, v.z);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.add(new THREE.Mesh(geo, inkThin));
      return m;
    }

    function buildCharacter({
      skinHex,
      outfitHex,
      accentHex,
      hairHex,
      rimHex,
      hairStyle,
      side, // -1 Kita (left), +1 Momo (right)
    }) {
      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      root.add(bodyPivot);

      const skinMat = regAnimeMat(skinHex, { shadowTint: '#6b3459', rimColor: rimHex, rimStrength: 0.55 });
      const outfitMat = regAnimeMat(outfitHex, { shadowTint: '#1f1238', rimColor: rimHex, rimStrength: 0.72 });
      const accentMat = regAnimeMat(accentHex, { shadowTint: '#120b24', rimColor: '#fef08a', rimStrength: 0.5 });
      const hairMat = regAnimeMat(hairHex, {
        shadowTint: '#1e1042',
        rimColor: '#ffffff',
        rimStrength: 0.78,
        specStrength: 0.55,
        specSize: 0.88,
      });

      // Stylized CN Tapered Torso + Collar + Pocket/Lapels
      const torsoProfile = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.64, 0.0),
        new THREE.Vector2(0.58, 0.55),
        new THREE.Vector2(0.46, 1.25),
        new THREE.Vector2(0.24, 1.36),
        new THREE.Vector2(0.0, 1.36),
      ];
      addPart(bodyPivot, track(new THREE.LatheGeometry(torsoProfile, 12)), outfitMat, { ink: inkBold });
      // Hoodie collar / Jacket collar
      addPart(bodyPivot, track(new THREE.TorusGeometry(0.4, 0.13, 10, 18)), accentMat, {
        pos: [0, 1.28, -0.02],
        rot: [Math.PI / 2 + 0.14, 0, 0],
        ink: inkMed,
      });
      // Front stripe / zipper detail
      addPart(bodyPivot, track(new THREE.BoxGeometry(0.12, 1.15, 0.08)), accentMat, {
        pos: [0, 0.64, 0.54],
        ink: inkThin,
      });

      // Head Group
      const headPivot = new THREE.Group();
      headPivot.position.set(0, 1.94, 0);
      bodyPivot.add(headPivot);

      addPart(headPivot, sculptedHeadGeo, skinMat, { scale: [1.04, 1.0, 0.96], ink: inkBold });

      // Ears
      [-0.68, 0.68].forEach((ex) => {
        addPart(headPivot, track(new THREE.SphereGeometry(0.14, 10, 10)), skinMat, {
          pos: [ex, -0.02, -0.05],
          scale: [0.65, 1.0, 0.6],
          ink: inkThin,
        });
      });

      // Sculpted Anime Hair
      addPart(headPivot, track(new THREE.SphereGeometry(0.72, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)), hairMat, {
        pos: [0, 0.08, -0.04],
        ink: inkBold,
      });

      if (hairStyle === 'spiky') {
        // Sweeping tapered anime spikes & bangs (Kita)
        const locks = [
          [[0, 0.55, 0.35], [-0.12, 0.32, 0.72], [-0.28, 0.04, 0.74]],
          [[0.12, 0.58, 0.35], [0.22, 0.34, 0.72], [0.36, 0.06, 0.70]],
          [[-0.25, 0.58, 0.1], [-0.62, 0.88, 0.02], [-0.95, 1.02, -0.1]],
          [[0.0, 0.66, 0.02], [0.08, 1.08, -0.05], [0.22, 1.32, -0.18]],
          [[0.28, 0.58, 0.08], [0.68, 0.86, -0.02], [0.98, 0.95, -0.14]],
          [[-0.52, 0.28, 0.05], [-0.88, 0.34, 0.0], [-1.06, 0.16, -0.1]],
          [[0.52, 0.28, 0.05], [0.88, 0.34, 0.0], [1.06, 0.16, -0.1]],
        ];
        locks.forEach((pts) => headPivot.add(makeHairLock(pts, 0.19, 0.02, hairMat)));
      } else {
        // Twin high buns + sweeping ribbon tails + curved bangs (Momo)
        [-0.66, 0.66].forEach((bx) => {
          addPart(headPivot, track(new THREE.SphereGeometry(0.36, 16, 14)), hairMat, {
            pos: [bx, 0.56, -0.08],
            ink: inkBold,
          });
          addPart(headPivot, track(new THREE.TorusGeometry(0.25, 0.07, 8, 14)), accentMat, {
            pos: [bx * 0.78, 0.44, -0.05],
            rot: [0, bx < 0 ? 0.5 : -0.5, bx < 0 ? 0.75 : -0.75],
            ink: inkThin,
          });
        });
        const bangs = [
          [[-0.38, 0.56, 0.25], [-0.46, 0.24, 0.64], [-0.56, -0.18, 0.58]],
          [[0.38, 0.56, 0.25], [0.46, 0.24, 0.64], [0.56, -0.18, 0.58]],
          [[-0.14, 0.60, 0.35], [-0.08, 0.34, 0.72], [0.02, 0.16, 0.74]],
          [[0.16, 0.60, 0.35], [0.22, 0.34, 0.71], [0.14, 0.16, 0.74]],
        ];
        bangs.forEach((pts) => headPivot.add(makeHairLock(pts, 0.16, 0.025, hairMat)));
      }

      // Expressive Faces ('normal' | 'glare' | 'shock')
      const faceNormal = new THREE.Group();
      const faceGlare = new THREE.Group();
      const faceShock = new THREE.Group();
      headPivot.add(faceNormal, faceGlare, faceShock);

      const blackMat = track(new THREE.MeshBasicMaterial({ color: 0x090612 }));
      const whiteMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const blushMat = track(new THREE.MeshBasicMaterial({ color: '#fb7185' }));
      const irisMat = track(new THREE.MeshBasicMaterial({ color: hairHex }));
      const glareIrisMat = track(new THREE.MeshBasicMaterial({ color: '#ff2a55' }));

      // Normal CN×Anime Eyes (layered sclera, colored iris, pupil, specular catchlight)
      [-0.25, 0.25].forEach((ex) => {
        const sclera = new THREE.Mesh(track(new THREE.SphereGeometry(0.155, 14, 12)), whiteMat);
        sclera.position.set(ex, 0.0, 0.59);
        sclera.scale.set(0.95, 1.28, 0.32);
        sclera.add(new THREE.Mesh(sclera.geometry, inkThin));
        faceNormal.add(sclera);

        const iris = new THREE.Mesh(track(new THREE.SphereGeometry(0.095, 12, 12)), irisMat);
        iris.position.set(ex - side * 0.02, -0.01, 0.635);
        iris.scale.set(0.95, 1.15, 0.3);
        faceNormal.add(iris);

        const pupil = new THREE.Mesh(track(new THREE.SphereGeometry(0.052, 10, 10)), blackMat);
        pupil.position.set(ex - side * 0.02, -0.01, 0.655);
        pupil.scale.set(1, 1.1, 0.3);
        faceNormal.add(pupil);

        const catchlight = new THREE.Mesh(track(new THREE.CircleGeometry(0.032, 10)), whiteMat);
        catchlight.position.set(ex + 0.045, 0.055, 0.675);
        faceNormal.add(catchlight);

        const brow = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.048, 0.04)), blackMat);
        brow.position.set(ex, 0.22, 0.63);
        brow.rotation.z = ex < 0 ? 0.1 : -0.1;
        faceNormal.add(brow);

        const blush = new THREE.Mesh(track(new THREE.CircleGeometry(0.075, 12)), blushMat);
        blush.position.set(ex * 1.52, -0.18, 0.61);
        faceNormal.add(blush);
      });
      const mouthNormal = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.038, 0.04)), blackMat);
      mouthNormal.position.set(0, -0.26, 0.63);
      faceNormal.add(mouthNormal);

      // Glare Face (fiery anime cut-in eyes + angled thick brows + grit teeth + glint star)
      [-0.25, 0.25].forEach((ex) => {
        const lid = new THREE.Mesh(track(new THREE.BoxGeometry(0.27, 0.095, 0.05)), whiteMat);
        lid.position.set(ex, 0.02, 0.63);
        lid.add(new THREE.Mesh(lid.geometry, inkThin));
        faceGlare.add(lid);

        const iris = new THREE.Mesh(track(new THREE.BoxGeometry(0.095, 0.09, 0.06)), glareIrisMat);
        iris.position.set(ex, 0.02, 0.64);
        faceGlare.add(iris);

        const brow = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, 0.085, 0.06)), blackMat);
        brow.position.set(ex, 0.16, 0.65);
        brow.rotation.z = ex < 0 ? -0.42 : 0.42;
        faceGlare.add(brow);
      });
      const gritTeeth = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.13, 0.05)), whiteMat);
      gritTeeth.position.set(0, -0.25, 0.63);
      gritTeeth.add(new THREE.Mesh(gritTeeth.geometry, inkThin));
      faceGlare.add(gritTeeth);
      const gritLine = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.028, 0.06)), blackMat);
      gritLine.position.set(0, -0.25, 0.65);
      faceGlare.add(gritLine);
      faceGlare.visible = false;

      // Shock Face (giant popping white CN O_O eyes + tiny trembling pupils + huge open mouth)
      [-0.26, 0.26].forEach((ex) => {
        const bigEye = new THREE.Mesh(track(new THREE.SphereGeometry(0.21, 16, 14)), whiteMat);
        bigEye.position.set(ex, 0.05, 0.61);
        bigEye.scale.set(1.02, 1.24, 0.35);
        bigEye.add(new THREE.Mesh(bigEye.geometry, inkMed));
        faceShock.add(bigEye);

        const tinyDot = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 8, 8)), blackMat);
        tinyDot.position.set(ex, 0.05, 0.69);
        faceShock.add(tinyDot);
      });
      const shockMouth = new THREE.Mesh(track(new THREE.SphereGeometry(0.2, 14, 12)), blackMat);
      shockMouth.position.set(0, -0.28, 0.62);
      shockMouth.scale.set(1.2, 1.45, 0.28);
      faceShock.add(shockMouth);
      const tongue = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 10, 10)), blushMat);
      tongue.position.set(0, -0.37, 0.66);
      tongue.scale.set(1.1, 0.65, 0.3);
      faceShock.add(tongue);
      faceShock.visible = false;

      // Articulated 2-Part Action Arm + Chopsticks
      const armPivot = new THREE.Group();
      armPivot.position.set(-side * 0.52, 1.08, 0.14);
      bodyPivot.add(armPivot);

      addPart(armPivot, track(new THREE.CapsuleGeometry(0.14, 0.42, 6, 10)), outfitMat, {
        pos: [0, -0.18, 0.14],
        rot: [Math.PI / 3, 0, 0],
        ink: inkMed,
      });
      // Cuff band
      addPart(armPivot, track(new THREE.TorusGeometry(0.14, 0.045, 8, 12)), accentMat, {
        pos: [0, -0.35, 0.4],
        rot: [Math.PI / 3, 0, 0],
        ink: inkThin,
      });
      // Stylized mitten hand
      addPart(armPivot, track(new THREE.SphereGeometry(0.16, 12, 10)), skinMat, {
        pos: [0, -0.42, 0.54],
        ink: inkMed,
      });

      // Tapered Chopsticks with red grip stripes
      const stickMat = regAnimeMat('#fde68a', { rimColor: '#ffffff', specStrength: 0.4 });
      const stickGeo = track(new THREE.CylinderGeometry(0.013, 0.032, 1.55, 8));
      addPart(armPivot, stickGeo, stickMat, {
        pos: [0, -0.39, 1.18],
        rot: [Math.PI / 2 + 0.055, 0, 0],
        ink: inkThin,
      });
      addPart(armPivot, stickGeo, stickMat, {
        pos: [0, -0.47, 1.18],
        rot: [Math.PI / 2 - 0.055, 0, 0],
        ink: inkThin,
      });

      // Resting off-arm
      addPart(bodyPivot, track(new THREE.CapsuleGeometry(0.13, 0.46, 6, 10)), outfitMat, {
        pos: [side * 0.54, 0.72, 0.05],
        rot: [0.15, 0, side * 0.25],
        ink: inkMed,
      });

      // Motion-Smear Ghost Trail (shown briefly during hyper-lunge!)
      const smearGhost = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.55, 1.4, 8, 12)),
        track(new THREE.MeshBasicMaterial({
          color: hairHex,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        }))
      );
      smearGhost.position.set(side * 0.55, 1.25, -0.2);
      smearGhost.scale.set(1.55, 0.9, 0.5);
      smearGhost.visible = false;
      root.add(smearGhost);

      return {
        root,
        bodyPivot,
        headPivot,
        armPivot,
        smearGhost,
        setExpression(mode) {
          faceNormal.visible = mode === 'normal';
          faceGlare.visible = mode === 'glare';
          faceShock.visible = mode === 'shock';
        },
      };
    }

    const kita = buildCharacter({
      skinHex: '#ffdfc4',
      outfitHex: '#facc15',
      accentHex: '#1e293b',
      hairHex: '#38bdf8',
      rimHex: '#7dd3fc',
      hairStyle: 'spiky',
      side: -1,
    });
    scene.add(kita.root);

    const momo = buildCharacter({
      skinHex: '#ffe4d6',
      outfitHex: '#14b8a6',
      accentHex: '#f43f5e',
      hairHex: '#f472b6',
      rimHex: '#fbcfe8',
      hairStyle: 'buns',
      side: 1,
    });
    scene.add(momo.root);

    // ------------------------------------------------------------------
    // 5. Character 3: Sculpted Deadpan Cheese Cat ("치즈")
    // ------------------------------------------------------------------
    const catGroup = new THREE.Group();
    scene.add(catGroup);

    const catOrange = regAnimeMat('#fb923c', { shadowTint: '#7c2d12', rimColor: '#fef08a', rimStrength: 0.65 });
    const catStripe = regAnimeMat('#c2410c', { shadowTint: '#431407' });
    const catCream = regAnimeMat('#ffedd5', { shadowTint: '#9a3412' });
    const catPink = regAnimeMat('#fb7185');
    const catBlackMat = track(new THREE.MeshBasicMaterial({ color: 0x090612 }));

    // Chunky sculpted torso
    addPart(catGroup, track(new THREE.SphereGeometry(0.56, 18, 16)), catOrange, {
      pos: [0, 0.45, 0],
      scale: [1.08, 0.92, 0.95],
      ink: inkBold,
    });
    addPart(catGroup, track(new THREE.SphereGeometry(0.36, 14, 12)), catCream, {
      pos: [0, 0.38, 0.3],
      scale: [0.92, 0.85, 0.55],
      ink: null,
    });

    // Swishing curved tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.25, -0.45);
    catGroup.add(tailPivot);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.25, 0.35, -0.35),
      new THREE.Vector3(0.45, 0.85, -0.2),
    ]);
    addPart(tailPivot, track(new THREE.TubeGeometry(tailCurve, 12, 0.095, 8, false)), catOrange, { ink: inkThin });

    // Cat Head + Forehead Tabby Stripes + Inner Pink Ears + Whiskers
    const catHead = new THREE.Group();
    catHead.position.set(0, 1.06, 0.08);
    catGroup.add(catHead);

    addPart(catHead, track(new THREE.SphereGeometry(0.48, 18, 16)), catOrange, {
      scale: [1.14, 0.92, 0.96],
      ink: inkBold,
    });
    // Forehead stripes
    [-0.1, 0, 0.1].forEach((sx, idx) => {
      addPart(catHead, track(new THREE.BoxGeometry(0.055, idx === 1 ? 0.2 : 0.15, 0.04)), catStripe, {
        pos: [sx, 0.3, 0.36],
        rot: [-0.45, 0, 0],
        ink: null,
      });
    });
    // Ears + pink inner ear triangles
    [-0.34, 0.34].forEach((ex) => {
      const ear = addPart(catHead, track(new THREE.ConeGeometry(0.18, 0.38, 4)), catOrange, {
        pos: [ex, 0.38, 0],
        rot: [0, 0, ex < 0 ? 0.3 : -0.3],
        ink: inkMed,
      });
      const inner = new THREE.Mesh(track(new THREE.ConeGeometry(0.09, 0.22, 4)), catPink);
      inner.position.set(0, -0.02, 0.07);
      ear.add(inner);
    });
    // Half-lidded smug CN eyes + `:3` mouth + whiskers
    [-0.18, 0.18].forEach((ex) => {
      const eye = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.048, 0.04)), catBlackMat);
      eye.position.set(ex, 0.05, 0.46);
      catHead.add(eye);
      // Whiskers
      [0.02, -0.06].forEach((wy, wi) => {
        const w = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.018, 0.018)), catBlackMat);
        w.position.set(ex * 2.55, wy - 0.04, 0.34);
        w.rotation.z = (ex < 0 ? 1 : -1) * (wi === 0 ? -0.1 : 0.12);
        catHead.add(w);
      });
    });
    const catNose = new THREE.Mesh(track(new THREE.ConeGeometry(0.055, 0.065, 3)), catPink);
    catNose.position.set(0, -0.04, 0.47);
    catNose.rotation.z = Math.PI;
    catHead.add(catNose);

    // Sneaky grabbing paw with pink pad
    const catPaw = new THREE.Group();
    catPaw.position.set(0.34, 0.65, 0.32);
    catGroup.add(catPaw);
    addPart(catPaw, track(new THREE.CapsuleGeometry(0.115, 0.44, 6, 10)), catCream, {
      pos: [0, 0, 0.22],
      rot: [Math.PI / 2, 0, 0],
      ink: inkThin,
    });
    addPart(catPaw, track(new THREE.SphereGeometry(0.06, 8, 8)), catPink, {
      pos: [0, -0.05, 0.46],
      ink: null,
    });

    // Dumpling stuffed in cat's mouth when stolen
    const stolenDumpling = new THREE.Mesh(track(new THREE.SphereGeometry(0.27, 14, 12)), dumpGoldMat);
    stolenDumpling.scale.set(1.35, 0.82, 0.78);
    stolenDumpling.position.set(0, -0.1, 0.56);
    stolenDumpling.add(new THREE.Mesh(stolenDumpling.geometry, inkThin));
    stolenDumpling.visible = false;
    catHead.add(stolenDumpling);

    // ------------------------------------------------------------------
    // 6. Japanimation Direction FX:
    //    Speedlines, Cinema Letterbox Bars, Clash Sparks, Eye Glint, Manga SFX
    // ------------------------------------------------------------------
    // Radial Anime Speedlines (camera-attached)
    const speedlines = makeCanvasPlane((ctx, cw, ch) => {
      ctx.clearRect(0, 0, cw, ch);
      ctx.translate(cw / 2, ch / 2);
      const numLines = 60;
      for (let i = 0; i < numLines; i++) {
        const a = (i / numLines) * Math.PI * 2;
        const inner = 215 + (i % 5) * 32;
        const outer = 760;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(inner, 0);
        ctx.lineTo(outer, -9 - (i % 3) * 5);
        ctx.lineTo(outer, 9 + (i % 3) * 5);
        ctx.closePath();
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.94)' : 'rgba(9,6,18,0.86)';
        ctx.fill();
        ctx.restore();
      }
    }, 720, 1280, 4.5, 8.0, { renderOrder: 18 });
    speedlines.mesh.position.set(0, 0, -4.6);
    speedlines.mesh.visible = false;
    camera.add(speedlines.mesh);

    // Cinematic Letterbox Bars (top & bottom black bars that slam in on standoff!)
    const barMat = track(new THREE.MeshBasicMaterial({ color: 0x05030a, depthTest: false, depthWrite: false }));
    const barGeo = track(new THREE.PlaneGeometry(5.5, 1.4));
    const topBar = new THREE.Mesh(barGeo, barMat);
    const botBar = new THREE.Mesh(barGeo, barMat);
    topBar.renderOrder = 28;
    botBar.renderOrder = 28;
    camera.add(topBar, botBar);

    // Clash Shockwave Ring + 16 Flying Anime Sparks
    const shockwave = new THREE.Mesh(
      track(new THREE.RingGeometry(0.18, 0.36, 24)),
      track(new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 1, side: THREE.DoubleSide }))
    );
    shockwave.position.set(0, 0.15, 0.65);
    shockwave.visible = false;
    scene.add(shockwave);

    const SPARK_COUNT = 16;
    const sparks = [];
    const sparkGeo = track(new THREE.ConeGeometry(0.06, 0.45, 4));
    for (let i = 0; i < SPARK_COUNT; i++) {
      const a = (i / SPARK_COUNT) * Math.PI * 2;
      const m = new THREE.Mesh(
        sparkGeo,
        track(new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#fef08a' : '#ff4d6d' }))
      );
      m.rotation.z = a - Math.PI / 2;
      m.visible = false;
      scene.add(m);
      sparks.push({ mesh: m, angle: a, speed: 2.2 + (i % 3) * 0.9 });
    }

    // Manga SFX Sprites
    const fxMenacing = makeComicSprite('ゴゴゴ...', { bg: null, fg: '#c084fc', worldW: 2.1, tilt: -0.08 });
    const fxGlint = makeComicSprite('✦', { bg: null, fg: '#fef08a', w: 180, h: 180, worldW: 1.05 });
    const fxAnger = makeComicSprite('💢', { bg: null, fg: '#ff3b30', w: 180, h: 180, worldW: 0.92 });
    const fxClang = makeComicSprite('깡!!', {
      bg: '#ffe600', fg: '#ff1e56', w: 400, h: 260, worldW: 2.45, burst: true, tilt: -0.06,
    });
    const fxNom = makeComicSprite('냠 ♥', { bg: '#ffedd5', fg: '#f97316', w: 290, h: 160, worldW: 1.38, tilt: 0.06 });
    const fxSweatL = makeComicSprite('💧', { bg: null, fg: '#38bdf8', w: 150, h: 150, worldW: 0.68 });
    const fxSweatR = makeComicSprite('💧', { bg: null, fg: '#38bdf8', w: 150, h: 150, worldW: 0.68 });
    const fxGloom = makeComicSprite('||||', { bg: null, fg: '#94a3b8', w: 240, h: 180, worldW: 1.85 });

    scene.add(fxMenacing, fxGlint, fxAnger, fxClang, fxNom, fxSweatL, fxSweatR, fxGloom);

    // Top Comic Caption Banner (Shorts-safe top zone)
    let currentCaption = '';
    const captionCard = makeCanvasPlane(() => {}, 660, 128, 3.05, 0.59, { renderOrder: 36 });
    captionCard.mesh.position.set(0, 2.24, -4.4);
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

      ctx.font = '900 44px "Pretendard", "Apple SD Gothic Neo", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = fg;
      ctx.fillText(text, c.width / 2, c.height / 2 + 2);
      tex.needsUpdate = true;
    }

    function setImpactMode(mode) {
      for (let i = 0; i < animeMats.length; i++) {
        animeMats[i].uniforms.uImpactMode.value = mode;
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
    // 7. Deterministic 9.0-Second Narrative Director
    // ------------------------------------------------------------------
    return {
      scene,
      camera,
      update(t) {
        // 15fps stepped time for authentic Cartoon Network / limited-anime snap
        const stepT = Math.floor(t * 15) / 15;

        // Living background
        lanterns.forEach((l, i) => {
          l.rotation.z = Math.sin(t * 2.3 + i * 1.6) * 0.11;
        });
        norenFlaps.forEach((n, i) => {
          n.rotation.x = Math.sin(t * 2.8 + i * 0.7) * 0.08;
        });
        cloudGroup.position.x = Math.sin(t * 0.3) * 0.6;

        dumplingHalo.rotation.z = t * 2.0;
        dumplingHalo.scale.setScalar(1 + Math.sin(t * 7) * 0.14);

        steamPuffs.forEach((p, i) => {
          const cycle = (t * 0.95 + i * 0.2) % 1;
          p.position.set(Math.sin(cycle * Math.PI * 2 + i) * 0.18, 0.45 + cycle * 1.2, 0.04);
          p.scale.setScalar(0.55 + cycle * 0.9);
          p.material.opacity = (1 - cycle) * 0.75 * (dumplingGroup.visible ? 1 : 0);
        });

        // Reset per-frame state (guarantees flawless scrubbing)
        setImpactMode(0.0);
        fxMenacing.visible = false;
        fxGlint.visible = false;
        fxAnger.visible = false;
        fxClang.visible = false;
        fxNom.visible = false;
        fxSweatL.visible = false;
        fxSweatR.visible = false;
        fxGloom.visible = false;
        speedlines.mesh.visible = false;
        shockwave.visible = false;
        sparks.forEach((s) => { s.mesh.visible = false; });

        kita.root.position.set(-1.78, -1.25, -0.22);
        kita.root.rotation.set(0, 0.42, 0);
        kita.bodyPivot.scale.set(1, 1, 1);
        kita.headPivot.rotation.set(0, 0, 0);
        kita.armPivot.rotation.set(0, 0, 0);
        kita.smearGhost.visible = false;

        momo.root.position.set(1.78, -1.25, -0.22);
        momo.root.rotation.set(0, -0.42, 0);
        momo.bodyPivot.scale.set(1, 1, 1);
        momo.headPivot.rotation.set(0, 0, 0);
        momo.armPivot.rotation.set(0, 0, 0);
        momo.smearGhost.visible = false;

        catGroup.position.set(0, -2.6, -0.55);
        catHead.rotation.set(0, 0, 0);
        catHead.scale.set(1, 1, 1);
        catPaw.position.set(0.34, 0.65, 0.32);
        catPaw.rotation.set(0, 0, 0);
        tailPivot.rotation.z = Math.sin(t * 5) * 0.28;
        stolenDumpling.visible = false;
        dumplingGroup.visible = true;
        crumb.visible = false;

        // Letterbox cinema bar interpolation (slams in during 1.8s ~ 5.4s)
        let letterbox = 0;
        if (t >= 1.8 && t < 5.4) {
          letterbox = clamp01(Math.min((t - 1.8) * 9, (5.4 - t) * 9));
        }
        topBar.position.set(0, 3.65 - letterbox * 0.78, -4.35);
        botBar.position.set(0, -3.65 + letterbox * 0.78, -4.35);

        // ============================================================
        // BEAT 1 (0.0s ~ 1.8s): Establishing Shot — The Last Dumpling
        // ============================================================
        if (t < 1.8) {
          const p = clamp01(t / 1.8);
          camera.fov = 44 - p * 3.5;
          camera.updateProjectionMatrix();
          camera.position.set(0, 0.85, 8.9 - p * 0.9);
          camera.rotation.z = 0;
          camera.lookAt(0, 0.25, 0);

          kita.setExpression('normal');
          momo.setExpression('normal');
          kita.headPivot.rotation.x = 0.22;
          momo.headPivot.rotation.x = 0.22;
          kita.bodyPivot.scale.y = 1 + Math.sin(stepT * 6) * 0.032;
          momo.bodyPivot.scale.y = 1 + Math.sin(stepT * 6 + 1.2) * 0.032;

          setCaption('마지막 군만두 1개...', '#ffe600', '#090612');
        }

        // ============================================================
        // BEAT 2A (1.8s ~ 2.65s): Anime Cut-In — KITA Dutch Close-Up
        // ============================================================
        else if (t < 2.65) {
          const p = clamp01((t - 1.8) / 0.85);
          camera.fov = 35 - p * 4;
          camera.updateProjectionMatrix();
          camera.position.set(-1.35, 0.78, 2.75 - p * 0.35);
          camera.lookAt(-1.74, 0.72, -0.2);
          camera.rotation.z = 0.15;

          kita.setExpression('glare');
          momo.setExpression('glare');
          kita.bodyPivot.scale.set(1.06, 0.96, 1);

          speedlines.mesh.visible = true;
          speedlines.mesh.rotation.z = Math.floor(t * 14) * 0.22;

          fxMenacing.visible = true;
          fxMenacing.position.set(-0.78, 1.52 + Math.sin(stepT * 14) * 0.06, 0.55);

          // Anime eye glint star flash!
          const glintP = clamp01((t - 2.05) / 0.35);
          if (glintP > 0 && glintP < 1) {
            fxGlint.visible = true;
            fxGlint.position.set(-1.52, 0.74, 0.52);
            const gs = Math.sin(glintP * Math.PI) * 1.15;
            fxGlint.scale.set(gs, gs, 1);
          }

          setCaption('키타: "이건 내 거다..."', '#38bdf8', '#090612');
        }

        // ============================================================
        // BEAT 2B (2.65s ~ 3.5s): Anime Cut-In — MOMO Dutch Close-Up
        // ============================================================
        else if (t < 3.5) {
          const p = clamp01((t - 2.65) / 0.85);
          camera.fov = 35 - p * 4;
          camera.updateProjectionMatrix();
          camera.position.set(1.35, 0.78, 2.75 - p * 0.35);
          camera.lookAt(1.74, 0.72, -0.2);
          camera.rotation.z = -0.15;

          kita.setExpression('glare');
          momo.setExpression('glare');
          momo.armPivot.rotation.x = -0.58;

          speedlines.mesh.visible = true;
          speedlines.mesh.rotation.z = -Math.floor(t * 14) * 0.24;

          fxAnger.visible = true;
          fxAnger.position.set(1.12, 1.38, 0.55);
          const pulse = 0.88 + Math.sin(stepT * 26) * 0.14;
          fxAnger.scale.set(pulse, pulse, 1);

          setCaption('모모: "어림없지!!"', '#f472b6', '#090612');
        }

        // ============================================================
        // BEAT 3 (3.5s ~ 5.4s): Smear Lunge + 2-Stage Impact Frame Clash!
        // ============================================================
        else if (t < 5.4) {
          const lunge = clamp01((t - 3.5) / 0.58);
          const e = easeOutBack(lunge);

          kita.setExpression('glare');
          momo.setExpression('glare');

          // Exaggerated CN stretch + smear trail during high-speed lunge
          const isSmear = t > 3.62 && t < 4.02;
          kita.smearGhost.visible = isSmear;
          momo.smearGhost.visible = isSmear;

          kita.root.position.x = -1.78 + e * 0.74;
          kita.root.rotation.z = -e * 0.2;
          kita.bodyPivot.scale.set(isSmear ? 1.24 : 1.04, isSmear ? 0.86 : 0.98, 1);
          kita.armPivot.rotation.set(-0.22 * e, 0.4 * e, 0);

          momo.root.position.x = 1.78 - e * 0.74;
          momo.root.rotation.z = e * 0.2;
          momo.bodyPivot.scale.set(isSmear ? 1.24 : 1.04, isSmear ? 0.86 : 0.98, 1);
          momo.armPivot.rotation.set(-0.22 * e, -0.4 * e, 0);

          // 2-Stage Trigger-Style Impact Frame (4.08s ~ 4.24s)
          if (t >= 4.08 && t < 4.16) {
            setImpactMode(1.0); // Stark B&W ink frame
          } else if (t >= 4.16 && t < 4.24) {
            setImpactMode(2.0); // Crimson flash frame
          }

          // Damped impact camera shake
          const postImpact = Math.max(0, t - 4.08);
          const shakeAmp = t >= 4.08 ? Math.max(0.025, 0.22 * Math.exp(-postImpact * 3.2)) : 0;
          const shakeX = Math.sin(t * 95) * shakeAmp;
          const shakeY = Math.cos(t * 82) * shakeAmp * 0.75;

          camera.fov = 42;
          camera.updateProjectionMatrix();
          camera.position.set(shakeX, 0.65 + shakeY, 6.25);
          camera.lookAt(0, 0.22, 0.2);
          camera.rotation.z = shakeX * 0.45;

          speedlines.mesh.visible = true;
          speedlines.mesh.rotation.z = Math.floor(t * 18) * 0.37;

          if (t >= 4.08) {
            const sp = clamp01((t - 4.08) / 0.7);
            shockwave.visible = true;
            shockwave.scale.setScalar(0.5 + sp * 7.0);
            shockwave.material.opacity = 1 - sp;

            // Radial flying sparks
            sparks.forEach((s) => {
              s.mesh.visible = sp < 0.85;
              const dist = 0.25 + sp * s.speed;
              s.mesh.position.set(
                Math.cos(s.angle) * dist,
                0.22 + Math.sin(s.angle) * dist,
                0.75
              );
              s.mesh.scale.set(1 - sp * 0.6, 1.3 - sp * 0.8, 1);
            });

            fxClang.visible = true;
            fxClang.position.set(shakeX * 0.5, 1.38 + shakeY * 0.5, 1.25);
            const pop = 1 + Math.sin(stepT * 30) * 0.09;
            fxClang.scale.set(2.45 * pop, 1.6 * pop, 1);
          }

          setCaption('⚡ 필살 젓가락 대결!! ⚡', '#ff2a55', '#ffffff');
        }

        // ============================================================
        // BEAT 4 (5.4s ~ 7.0s): Record-Scratch Twist — Cheese Cat Yoinks It!
        // ============================================================
        else if (t < 7.0) {
          const p = clamp01((t - 5.4) / 1.6);

          // Kita & Momo frozen trembling in mid-duel, completely oblivious
          kita.setExpression('glare');
          momo.setExpression('glare');
          kita.root.position.x = -1.04 + Math.sin(t * 55) * 0.022;
          momo.root.position.x = 1.04 - Math.sin(t * 55) * 0.022;
          kita.armPivot.rotation.set(-0.22, 0.4, 0);
          momo.armPivot.rotation.set(-0.22, -0.4, 0);

          // Calm comedic zoom onto center plate & rising cat
          camera.fov = 38;
          camera.updateProjectionMatrix();
          camera.position.set(0, 0.32, 4.75 - p * 0.28);
          camera.lookAt(0, -0.26, 0.25);
          camera.rotation.z = 0;

          const rise = clamp01((t - 5.4) / 0.42);
          catGroup.position.set(0, -2.6 + easeOutBack(rise) * 1.56, -0.15);

          if (t < 6.12) {
            const reach = clamp01((t - 5.78) / 0.34);
            catPaw.rotation.x = -reach * 0.35;
            catPaw.position.z = 0.32 + reach * 0.52;
          } else {
            dumplingGroup.visible = false;
            crumb.visible = true;
            stolenDumpling.visible = true;
            catHead.rotation.z = Math.sin(stepT * 20) * 0.14;
            catHead.scale.set(
              1 + Math.sin(stepT * 26) * 0.09,
              1 - Math.sin(stepT * 26) * 0.07,
              1
            );

            fxNom.visible = true;
            fxNom.position.set(0.7, 0.66, 0.85);
          }

          setCaption(t < 6.12 ? '한편 그 시각...' : '길냥이: "잘 먹겠습니다 냠 ♥"', '#fb923c', '#090612');
        }

        // ============================================================
        // BEAT 5 (7.0s ~ 9.0s): Deadpan Punchline & CN Squash Collapse
        // ============================================================
        else {
          const p = clamp01((t - 7.0) / 2.0);
          dumplingGroup.visible = false;
          crumb.visible = true;
          crumb.rotation.y = t * 3;

          camera.fov = 45;
          camera.updateProjectionMatrix();
          camera.position.set(0, 0.78, 8.7);
          camera.lookAt(0, 0.16, 0);
          camera.rotation.z = 0;

          // Cat sits smugly right behind the empty plate
          catGroup.position.set(0, -1.04, -0.15);
          catHead.rotation.y = Math.sin(stepT * 4) * 0.16;

          if (t < 7.38) {
            // Brief beat: slow head turn down toward the empty plate...
            const turn = clamp01((t - 7.0) / 0.38);
            kita.setExpression('normal');
            momo.setExpression('normal');
            kita.headPivot.rotation.set(0.28 * turn, 0.25 * turn, 0);
            momo.headPivot.rotation.set(0.28 * turn, -0.25 * turn, 0);
            setCaption('...어?', '#e2e8f0', '#090612');
          } else {
            // SNAP into full Cartoon Network squash + Anime Shock!
            const snap = easeOutBack(clamp01((t - 7.38) / 0.28));
            const shiver = Math.sin(t * 70) * 0.025;

            kita.setExpression('shock');
            momo.setExpression('shock');
            kita.root.position.x = -1.78 + shiver;
            momo.root.position.x = 1.78 - shiver;
            kita.bodyPivot.scale.set(1 + 0.12 * snap, 1 - 0.12 * snap, 1);
            momo.bodyPivot.scale.set(1 + 0.12 * snap, 1 - 0.12 * snap, 1);
            kita.headPivot.rotation.set(0.3, 0.28, -0.14);
            momo.headPivot.rotation.set(0.3, -0.28, 0.14);

            const slide = clamp01((t - 7.38) / 1.6) * 0.42;
            fxSweatL.visible = true;
            fxSweatL.position.set(-2.42, 1.38 - slide, 0.45);
            fxSweatR.visible = true;
            fxSweatR.position.set(2.42, 1.38 - slide, 0.45);

            fxGloom.visible = true;
            fxGloom.position.set(0, 2.38, 0.3);

            fxNom.visible = true;
            fxNom.position.set(0, 0.56, 0.55);

            setCaption('"내 만두...!! 😱"', '#ffffff', '#dc2626');
          }
        }
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      },
      dispose() {
        disposables.forEach((d) => d.dispose?.());
      },
    };
  },
};
