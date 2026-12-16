export default {
  id: 'crystal-monolith',
  title: '03. Floating Prism Monolith',
  subtitle: '공중에 부유하는 크리스탈 모노리스와 황금 궤도 링',
  duration: 12,
  tags: ['aesthetic', 'gold', 'sculpture'],
  accent: '#fbbf24',

  create({ THREE, width, height }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#06070c');
    scene.fog = new THREE.FogExp2('#06070c', 0.045);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 1.2, 11.5);

    // Dramatic lighting
    scene.add(new THREE.AmbientLight('#1e293b', 0.9));

    const goldLight = new THREE.PointLight('#fbbf24', 55, 25, 1.4);
    goldLight.position.set(3.5, 4.5, 4);
    scene.add(goldLight);

    const cyanLight = new THREE.PointLight('#22d3ee', 40, 25, 1.4);
    cyanLight.position.set(-4, -2, 3);
    scene.add(cyanLight);

    const topSpot = new THREE.SpotLight('#ffffff', 40, 30, Math.PI / 5, 0.6);
    topSpot.position.set(0, 10, 2);
    scene.add(topSpot);

    // Central crystal monolith
    const monolithGroup = new THREE.Group();
    scene.add(monolithGroup);

    const crystalGeo = new THREE.OctahedronGeometry(1.55, 0);
    crystalGeo.scale(0.85, 1.9, 0.85);
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: '#a5f3fc',
      emissive: '#083344',
      emissiveIntensity: 0.7,
      roughness: 0.08,
      metalness: 0.15,
      transmission: 0.55,
      thickness: 1.4,
      ior: 1.6,
      flatShading: true,
    });
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    monolithGroup.add(crystal);

    // Wireframe cage around crystal
    const cageMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      wireframe: true,
      transparent: true,
      opacity: 0.32,
    });
    const cage = new THREE.Mesh(crystalGeo.clone(), cageMat);
    cage.scale.setScalar(1.06);
    monolithGroup.add(cage);

    // Counter-rotating golden orbital rings
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#78350f',
      emissiveIntensity: 0.6,
      roughness: 0.18,
      metalness: 0.95,
    });

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.045, 16, 96), ringMat);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.032, 16, 96), ringMat);
    const ring3 = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.022, 16, 96), ringMat);
    monolithGroup.add(ring1, ring2, ring3);

    // Floating basalt shards
    const shardGroup = new THREE.Group();
    const shardGeo = new THREE.TetrahedronGeometry(0.24, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.8,
      flatShading: true,
    });

    const shards = [];
    for (let i = 0; i < 28; i++) {
      const mesh = new THREE.Mesh(shardGeo, shardMat);
      const angle = (i / 28) * Math.PI * 2;
      const radius = 2.6 + (i % 4) * 0.55;
      const baseY = ((i % 7) - 3) * 1.1;
      const scale = 0.6 + (i % 5) * 0.22;
      mesh.scale.setScalar(scale);
      shardGroup.add(mesh);
      shards.push({ mesh, angle, radius, baseY, speed: (i % 2 === 0 ? 1 : -1) });
    }
    scene.add(shardGroup);

    // Reflective obsidian floor with subtle grid
    const floorGeo = new THREE.CircleGeometry(14, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#090b12',
      roughness: 0.14,
      metalness: 0.88,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -4.3;
    scene.add(floor);

    const grid = new THREE.PolarGridHelper(11, 12, 8, 64, '#334155', '#1e293b');
    grid.position.y = -4.28;
    scene.add(grid);

    // Rising golden dust motes
    const DUST_COUNT = 260;
    const dustPos = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.8 + Math.random() * 5.2;
      dustPos[i * 3] = Math.cos(a) * r;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 10;
      dustPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#fde68a',
      size: 0.06,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    return {
      scene,
      camera,
      update(_t, _dt, progress) {
        const tau = progress * Math.PI * 2;

        // Slow majestic camera orbit
        camera.position.x = Math.sin(tau) * 3.4;
        camera.position.y = 0.8 + Math.sin(tau * 2) * 0.7;
        camera.position.z = 10.6 + Math.cos(tau) * 1.1;
        camera.lookAt(0, -0.2, 0);

        monolithGroup.position.y = Math.sin(tau * 2) * 0.35;
        crystal.rotation.y = tau;
        cage.rotation.y = -tau;

        ring1.rotation.set(Math.PI / 3 + Math.sin(tau) * 0.25, tau, 0);
        ring2.rotation.set(-Math.PI / 4, -tau * 2, Math.PI / 6);
        ring3.rotation.set(Math.PI / 2 + Math.cos(tau) * 0.3, tau, Math.PI / 3);

        for (const s of shards) {
          const a = s.angle + tau * s.speed;
          s.mesh.position.set(
            Math.cos(a) * s.radius,
            s.baseY + Math.sin(tau * 2 + s.angle) * 0.45,
            Math.sin(a) * s.radius
          );
          s.mesh.rotation.x = tau * 2 + s.angle;
          s.mesh.rotation.y = tau * 3;
        }

        dust.rotation.y = tau * 0.5;
        goldLight.position.x = Math.cos(tau) * 4.5;
        goldLight.position.z = Math.sin(tau) * 4.5;
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      },
      dispose() {},
    };
  },
};
