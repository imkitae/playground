export default {
  id: 'celestial-pendulum',
  title: '04. Celestial Wave Pendulum',
  subtitle: '28개 발광 구체가 만드는 위상차 하모닉 진자 루프',
  duration: 15,
  tags: ['physics', 'hypnotic', 'satisfying'],
  accent: '#34d399',

  create({ THREE, width, height }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040812');

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 120);
    camera.position.set(0, 0, 18);

    scene.add(new THREE.AmbientLight('#1e293b', 1.2));
    const coreLight = new THREE.PointLight('#34d399', 40, 35);
    coreLight.position.set(0, 0, 10);
    scene.add(coreLight);

    const COUNT = 28;
    const HEIGHT_SPAN = 12.6;
    const AMPLITUDE = 3.1;

    // Spine axis line
    const spineGeo = new THREE.CylinderGeometry(0.018, 0.018, HEIGHT_SPAN + 1.2, 8);
    const spineMat = new THREE.MeshBasicMaterial({
      color: '#1e293b',
      transparent: true,
      opacity: 0.65,
    });
    const spine = new THREE.Mesh(spineGeo, spineMat);
    scene.add(spine);

    const sphereGeo = new THREE.SphereGeometry(0.24, 24, 24);
    const glowGeo = new THREE.SphereGeometry(0.36, 16, 16);
    const rodGeo = new THREE.CylinderGeometry(0.014, 0.014, 1, 6);
    rodGeo.rotateZ(Math.PI / 2);

    const pendulums = [];
    const linePositions = new Float32Array(COUNT * 3);

    for (let i = 0; i < COUNT; i++) {
      const ratio = i / (COUNT - 1);
      const y = (ratio - 0.5) * HEIGHT_SPAN;
      const hue = 0.42 + ratio * 0.42; // emerald -> cyan -> violet
      const color = new THREE.Color().setHSL(hue, 0.92, 0.58);

      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.4,
        roughness: 0.18,
        metalness: 0.4,
      });
      const orb = new THREE.Mesh(sphereGeo, mat);

      const glowMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glow = new THREE.Mesh(glowGeo, glowMat);
      orb.add(glow);

      const rodMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.25,
      });
      const rod = new THREE.Mesh(rodGeo, rodMat);
      rod.position.y = y;

      scene.add(orb, rod);

      // Integer cycle count guarantees a mathematically exact loop at progress = 1
      const cycles = 4 + i;
      pendulums.push({ orb, rod, y, cycles });
    }

    // Luminous ribbon connecting all pendulum orbs
    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    const ribbonMat = new THREE.LineBasicMaterial({
      color: '#a7f3d0',
      transparent: true,
      opacity: 0.55,
    });
    const ribbon = new THREE.Line(ribbonGeo, ribbonMat);
    scene.add(ribbon);

    // Background nebula stars
    const BG_STARS = 450;
    const bgPos = new Float32Array(BG_STARS * 3);
    for (let i = 0; i < BG_STARS; i++) {
      bgPos[i * 3] = (Math.random() - 0.5) * 26;
      bgPos[i * 3 + 1] = (Math.random() - 0.5) * 32;
      bgPos[i * 3 + 2] = -6 - Math.random() * 20;
    }
    const bgGeo = new THREE.BufferGeometry();
    bgGeo.setAttribute('position', new THREE.BufferAttribute(bgPos, 3));
    const bgMat = new THREE.PointsMaterial({
      color: '#cbd5e1',
      size: 0.08,
      transparent: true,
      opacity: 0.6,
    });
    const bgStars = new THREE.Points(bgGeo, bgMat);
    scene.add(bgStars);

    return {
      scene,
      camera,
      update(_t, _dt, progress) {
        const tau = progress * Math.PI * 2;

        // Subtle vertical breathing & horizontal parallax
        camera.position.x = Math.sin(tau) * 3.6;
        camera.position.y = Math.sin(tau * 2) * 0.6;
        camera.position.z = 17.2 + Math.cos(tau) * 1.4;
        camera.lookAt(0, 0, 0);

        const posArr = ribbonGeo.attributes.position.array;

        for (let i = 0; i < COUNT; i++) {
          const p = pendulums[i];
          const phase = tau * p.cycles;
          const x = Math.sin(phase) * AMPLITUDE;
          const z = Math.cos(phase) * (AMPLITUDE * 0.42);

          p.orb.position.set(x, p.y, z);

          const len = Math.hypot(x, z);
          p.rod.scale.set(Math.max(0.001, len), 1, 1);
          p.rod.position.set(x * 0.5, p.y, z * 0.5);
          p.rod.rotation.y = -Math.atan2(z, x);

          posArr[i * 3] = x;
          posArr[i * 3 + 1] = p.y;
          posArr[i * 3 + 2] = z;
        }

        ribbonGeo.attributes.position.needsUpdate = true;
        bgStars.rotation.z = tau * 0.1;
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      },
      dispose() {},
    };
  },
};
