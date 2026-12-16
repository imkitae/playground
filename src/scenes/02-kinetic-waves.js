export default {
  id: 'kinetic-waves',
  title: '02. Harmonic Ribbon Matrix',
  subtitle: '수직으로 흐르는 900개 키네틱 큐브의 하모닉 파동',
  duration: 12,
  tags: ['kinetic', 'instanced', 'minimal'],
  accent: '#c084fc',

  create({ THREE, width, height }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070611');
    scene.fog = new THREE.Fog('#070611', 14, 34);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(0, 0, 17);

    // Studio 3-point lighting
    scene.add(new THREE.AmbientLight('#312e81', 1.1));

    const keyLight = new THREE.DirectionalLight('#38bdf8', 3.2);
    keyLight.position.set(6, 10, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#f472b6', 3.0);
    rimLight.position.set(-7, -6, 6);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight('#a855f7', 25, 30);
    fillLight.position.set(0, 0, 9);
    scene.add(fillLight);

    // Vertical grid of instanced glossy bars
    const COLS = 18;
    const ROWS = 42;
    const COUNT = COLS * ROWS;

    const geo = new THREE.BoxGeometry(0.28, 0.28, 1.35);
    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.22,
      metalness: 0.78,
    });

    const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
    scene.add(mesh);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const spacingX = 0.42;
    const spacingY = 0.42;
    const offsetX = ((COLS - 1) * spacingX) / 2;
    const offsetY = ((ROWS - 1) * spacingY) / 2;

    return {
      scene,
      camera,
      update(_t, _dt, progress) {
        const tau = progress * Math.PI * 2;

        // Gentle orbital camera motion tailored for 9:16
        camera.position.x = Math.sin(tau) * 5.2;
        camera.position.y = Math.sin(tau * 2) * 1.4;
        camera.position.z = 16.5 + Math.cos(tau) * 1.8;
        camera.lookAt(0, 0, 0);

        let idx = 0;
        for (let r = 0; r < ROWS; r++) {
          const y = r * spacingY - offsetY;
          for (let c = 0; c < COLS; c++) {
            const x = c * spacingX - offsetX;
            const dist = Math.hypot(x * 0.9, y * 0.55);

            const wave1 = Math.sin(dist * 1.25 - tau * 2);
            const wave2 = Math.cos(y * 0.65 + tau * 2 + x * 0.4);
            const combined = (wave1 + wave2) * 0.5;

            const z = combined * 1.85;
            const scaleZ = 0.55 + (combined + 1) * 0.95;

            dummy.position.set(x, y, z);
            dummy.rotation.set(
              wave2 * 0.35,
              wave1 * 0.45,
              combined * 0.25
            );
            dummy.scale.set(1, 1, scaleZ);
            dummy.updateMatrix();
            mesh.setMatrixAt(idx, dummy.matrix);

            const hue = (0.56 + combined * 0.16 + progress * 0.25 + 1) % 1;
            const light = 0.46 + (combined + 1) * 0.14;
            color.setHSL(hue, 0.88, light);
            mesh.setColorAt(idx, color);

            idx++;
          }
        }

        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      },
      dispose() {},
    };
  },
};
