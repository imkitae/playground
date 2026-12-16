export default {
  id: 'neon-tunnel',
  title: '01. Cyber Warp Tunnel',
  subtitle: '네온 옥타곤 터널과 고속 스타필드 워프 루프',
  duration: 12,
  tags: ['neon', 'loop', 'sci-fi'],
  accent: '#38bdf8',

  create({ THREE, width, height }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#04050d');
    scene.fog = new THREE.FogExp2('#04050d', 0.032);

    const camera = new THREE.PerspectiveCamera(68, width / height, 0.1, 160);
    camera.position.set(0, 0, 0);

    // Ambient & dynamic point lights
    const ambient = new THREE.AmbientLight('#1e293b', 1.2);
    scene.add(ambient);

    const lightA = new THREE.PointLight('#38bdf8', 45, 40, 1.4);
    const lightB = new THREE.PointLight('#f43f5e', 45, 40, 1.4);
    scene.add(lightA, lightB);

    // Repeating octagonal neon rings
    const RING_COUNT = 36;
    const RING_SPACING = 2.4;
    const TUNNEL_LEN = RING_COUNT * RING_SPACING;

    const ringGeo = new THREE.TorusGeometry(3.4, 0.055, 8, 8);
    const rings = [];

    for (let i = 0; i < RING_COUNT; i++) {
      const hue = (i / RING_COUNT) * 0.35 + 0.52;
      const color = new THREE.Color().setHSL(hue % 1, 0.95, 0.58);
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.8,
        roughness: 0.2,
        metalness: 0.6,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.position.z = -i * RING_SPACING;
      mesh.rotation.z = i * 0.14;
      scene.add(mesh);
      rings.push({ mesh, baseIndex: i, baseHue: hue });
    }

    // Floating wireframe core at the focal point
    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 0, -14);

    const coreGeo = new THREE.IcosahedronGeometry(1.15, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 1.5,
      wireframe: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);

    const innerGeo = new THREE.OctahedronGeometry(0.62, 0);
    const innerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ec4899',
      emissiveIntensity: 2.2,
      roughness: 0.1,
      metalness: 0.9,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);

    coreGroup.add(coreMesh, innerMesh);
    scene.add(coreGroup);

    // High-speed starfield particles
    const STAR_COUNT = 900;
    const starPositions = new Float32Array(STAR_COUNT * 3);
    const starColors = new Float32Array(STAR_COUNT * 3);
    const palette = [
      new THREE.Color('#38bdf8'),
      new THREE.Color('#c084fc'),
      new THREE.Color('#fb7185'),
      new THREE.Color('#ffffff'),
    ];

    for (let i = 0; i < STAR_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.4 + Math.random() * 5.2;
      starPositions[i * 3] = Math.cos(angle) * radius;
      starPositions[i * 3 + 1] = Math.sin(angle) * radius;
      starPositions[i * 3 + 2] = -Math.random() * TUNNEL_LEN;

      const c = palette[i % palette.length];
      starColors[i * 3] = c.r;
      starColors[i * 3 + 1] = c.g;
      starColors[i * 3 + 2] = c.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

    const starMat = new THREE.PointsMaterial({
      size: 0.12,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    return {
      scene,
      camera,
      update(_t, _dt, progress) {
        const tau = progress * Math.PI * 2;
        const travel = (progress * 3 * TUNNEL_LEN) % TUNNEL_LEN;

        // Smooth periodic camera sway & roll
        camera.position.x = Math.sin(tau * 2) * 0.45;
        camera.position.y = Math.cos(tau) * 0.45;
        camera.rotation.z = Math.sin(tau) * 0.28;
        camera.fov = 68 + Math.sin(tau * 2) * 7;
        camera.updateProjectionMatrix();

        // Update rings seamlessly
        for (let i = 0; i < RING_COUNT; i++) {
          const item = rings[i];
          let z = (-item.baseIndex * RING_SPACING + travel) % TUNNEL_LEN;
          if (z > 2) z -= TUNNEL_LEN;
          item.mesh.position.z = z;
          item.mesh.position.x = Math.sin(tau + z * 0.08) * 0.4;
          item.mesh.position.y = Math.cos(tau + z * 0.08) * 0.4;
          item.mesh.rotation.z = item.baseIndex * 0.16 + tau * 0.5;

          const pulse = 1 + Math.sin(tau * 4 - item.baseIndex * 0.35) * 0.08;
          item.mesh.scale.setScalar(pulse);
        }

        // Core choreography
        coreGroup.position.x = Math.sin(tau * 2) * 0.55;
        coreGroup.position.y = Math.cos(tau) * 0.55;
        coreGroup.position.z = -12.5 + Math.sin(tau * 2) * 2.2;
        coreMesh.rotation.x = tau * 2;
        coreMesh.rotation.y = tau * 3;
        innerMesh.rotation.x = -tau * 3;
        innerMesh.rotation.z = tau * 2;

        // Orbiting lights
        lightA.position.set(Math.cos(tau * 2) * 3, Math.sin(tau * 2) * 3, -8);
        lightB.position.set(Math.cos(tau * 2 + Math.PI) * 3, Math.sin(tau * 2 + Math.PI) * 3, -18);

        // Starfield warp
        const pos = starGeo.attributes.position.array;
        for (let i = 0; i < STAR_COUNT; i++) {
          const idx = i * 3 + 2;
          pos[idx] += 0.45;
          if (pos[idx] > 1) pos[idx] -= TUNNEL_LEN;
        }
        starGeo.attributes.position.needsUpdate = true;
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      },
      dispose() {},
    };
  },
};
