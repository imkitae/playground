/**
 * Scene-level Mood Lighting & Rooftop Stage (`three@0.186.1` verified).
 *
 * Follows `threejs-lighting` & `threejs-performance` best practices:
 * - Fixed light rig created once; switching moods mutates color/intensity/position
 *   only (NEVER adds/removes lights or toggles castShadow at runtime -> 0 shader recompiles).
 * - Uses THREE.PCFShadowMap (PCFSoftShadowMap is deprecated in r182+).
 * - Contact shadow canvas textures explicitly set THREE.SRGBColorSpace.
 */

export const MOOD_PRESETS = Object.freeze({
  golden_hour: {
    label: 'Golden Hour',
    bg: 0xffd19a,
    fog: { color: 0xffc88a, near: 7.5, far: 22.0 },
    hemi: { sky: 0xffe6c2, ground: 0x4b5568, intensity: 1.05 },
    key: { color: 0xffdca8, intensity: 2.35, pos: [4.2, 6.2, 4.6] },
    rim: { color: 0xff9256, intensity: 1.15, pos: [-3.8, 3.6, -3.4] },
    fill: { color: 0x7dd3fc, intensity: 0.55, pos: [2.4, 2.2, 2.8] },
    skyTint: 0xffdfbe,
    floorColor: 0x6f7480,
    parapetColor: 0x8d8882,
    accentEmissive: 0xff9f43,
    accentIntensity: 0.35,
    exposure: 1.08,
  },
  daylight: {
    label: 'Daylight',
    bg: 0x9bd3ff,
    fog: { color: 0xbfe2ff, near: 9.0, far: 26.0 },
    hemi: { sky: 0xdff2ff, ground: 0x5c6878, intensity: 1.25 },
    key: { color: 0xfff8eb, intensity: 2.25, pos: [3.5, 7.8, 4.2] },
    rim: { color: 0xa5f3fc, intensity: 0.85, pos: [-4.0, 4.2, -3.2] },
    fill: { color: 0xe0f2fe, intensity: 0.45, pos: [2.2, 2.5, 2.8] },
    skyTint: 0xffffff,
    floorColor: 0x7b8390,
    parapetColor: 0x9aa1ad,
    accentEmissive: 0x38bdf8,
    accentIntensity: 0.15,
    exposure: 1.05,
  },
  sunset: {
    label: 'Sunset',
    bg: 0xfb7185,
    fog: { color: 0xd96b7c, near: 7.0, far: 20.0 },
    hemi: { sky: 0xffb4a2, ground: 0x3b2f4a, intensity: 0.95 },
    key: { color: 0xff8a65, intensity: 2.45, pos: [5.2, 4.2, 3.8] },
    rim: { color: 0xc084fc, intensity: 1.35, pos: [-3.8, 3.4, -3.2] },
    fill: { color: 0xf472b6, intensity: 0.65, pos: [2.0, 2.0, 2.6] },
    skyTint: 0xff9b85,
    floorColor: 0x5c586b,
    parapetColor: 0x766c7c,
    accentEmissive: 0xf43f5e,
    accentIntensity: 0.55,
    exposure: 1.06,
  },
  night_neon: {
    label: 'Night Neon',
    bg: 0x0b1024,
    fog: { color: 0x101836, near: 6.5, far: 18.5 },
    hemi: { sky: 0x38bdf8, ground: 0x1e1b4b, intensity: 0.72 },
    key: { color: 0x93c5fd, intensity: 1.85, pos: [3.2, 5.4, 4.4] },
    rim: { color: 0xf472b6, intensity: 2.1, pos: [-3.4, 3.2, -2.8] },
    fill: { color: 0x22d3ee, intensity: 1.35, pos: [2.4, 2.1, 2.2] },
    skyTint: 0x253568,
    floorColor: 0x262d42,
    parapetColor: 0x343c57,
    accentEmissive: 0x22d3ee,
    accentIntensity: 2.2,
    exposure: 1.12,
  },
  studio: {
    label: 'Studio',
    bg: 0x1f2430,
    fog: { color: 0x1f2430, near: 10.0, far: 26.0 },
    hemi: { sky: 0xf8fafc, ground: 0x334155, intensity: 1.1 },
    key: { color: 0xffffff, intensity: 2.1, pos: [3.0, 6.2, 5.0] },
    rim: { color: 0x60a5fa, intensity: 1.25, pos: [-3.6, 3.8, -3.2] },
    fill: { color: 0xfde68a, intensity: 0.5, pos: [2.6, 2.4, 2.6] },
    skyTint: 0x475569,
    floorColor: 0x475569,
    parapetColor: 0x64748b,
    accentEmissive: 0x818cf8,
    accentIntensity: 0.65,
    exposure: 1.04,
  },
});

function createRooftopTileTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c9cdd4';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concrete grain & tile grid
  ctx.strokeStyle = 'rgba(40, 48, 62, 0.28)';
  ctx.lineWidth = 3;
  const step = 128;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
    ctx.fillRect(x, y, 4, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  return tex;
}

export function createContactShadowTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.48)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Create rooftop stage + fixed 3-point + rim mood lighting rig.
 * @param {{ THREE: any, scene: any, renderer: any }} params
 */
export function createMoodStage({ THREE, scene, renderer }) {
  // Ensure modern non-deprecated shadow map type
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const stageGroup = new THREE.Group();
  stageGroup.name = 'MoodStage';
  scene.add(stageGroup);

  const disposables = { geometries: [], materials: [], textures: [] };
  const track = (geo, mat) => {
    if (geo) disposables.geometries.push(geo);
    if (mat) disposables.materials.push(mat);
  };

  // Fixed light rig (never added/removed at runtime)
  const hemiLight = new THREE.HemisphereLight(0xffe6c2, 0x4b5568, 1.05);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffdca8, 2.35);
  keyLight.position.set(4.2, 6.2, 4.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1.0;
  keyLight.shadow.camera.far = 18.0;
  keyLight.shadow.camera.left = -3.8;
  keyLight.shadow.camera.right = 3.8;
  keyLight.shadow.camera.top = 4.2;
  keyLight.shadow.camera.bottom = -1.5;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xff9256, 1.15);
  rimLight.position.set(-3.8, 3.6, -3.4);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight(0x7dd3fc, 0.55, 10.0, 1.6);
  fillLight.position.set(2.4, 2.2, 2.8);
  scene.add(fillLight);

  // Rooftop floor
  const floorTex = createRooftopTileTexture(THREE);
  disposables.textures.push(floorTex);
  const floorGeo = new THREE.PlaneGeometry(14, 12);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    color: 0x6f7480,
    roughness: 0.86,
    metalness: 0.06,
  });
  track(floorGeo, floorMat);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  stageGroup.add(floor);

  // Back parapet wall + coping
  const parapetGeo = new THREE.BoxGeometry(10.5, 0.72, 0.28);
  const parapetMat = new THREE.MeshStandardMaterial({
    color: 0x8d8882,
    roughness: 0.82,
    metalness: 0.08,
  });
  track(parapetGeo, parapetMat);
  const parapet = new THREE.Mesh(parapetGeo, parapetMat);
  parapet.position.set(0, 0.36, -2.15);
  parapet.receiveShadow = true;
  parapet.castShadow = true;
  stageGroup.add(parapet);

  // Subtle emissive architectural light strip along parapet (pops in night_neon bloom!)
  const stripGeo = new THREE.BoxGeometry(9.8, 0.045, 0.06);
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xff9f43,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.1,
  });
  track(stripGeo, stripMat);
  const lightStrip = new THREE.Mesh(stripGeo, stripMat);
  lightStrip.position.set(0, 0.74, -2.01);
  stageGroup.add(lightStrip);

  // Safety railing bars above parapet
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x374151,
    roughness: 0.42,
    metalness: 0.65,
  });
  disposables.materials.push(railMat);
  const topRailGeo = new THREE.CylinderGeometry(0.022, 0.022, 10.2, 10);
  topRailGeo.rotateZ(Math.PI / 2);
  disposables.geometries.push(topRailGeo);
  const topRail = new THREE.Mesh(topRailGeo, railMat);
  topRail.position.set(0, 1.18, -2.12);
  stageGroup.add(topRail);

  const postGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.48, 8);
  disposables.geometries.push(postGeo);
  for (let x = -4.2; x <= 4.21; x += 1.4) {
    const post = new THREE.Mesh(postGeo, railMat);
    post.position.set(x, 0.96, -2.12);
    stageGroup.add(post);
  }

  // Sky horizon cylinder (layers can attach textures onto this)
  const skyGeo = new THREE.CylinderGeometry(11.5, 11.5, 11.0, 48, 1, true);
  const skyMat = new THREE.MeshBasicMaterial({
    color: 0xffdfbe,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  track(skyGeo, skyMat);
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(0, 3.2, 0);
  stageGroup.add(skyMesh);

  let currentMood = 'golden_hour';

  function setSkyTexture(tex) {
    if (skyMat.map && skyMat.map !== tex) {
      skyMat.map.dispose();
    }
    if (tex) {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      skyMat.map = tex;
      skyMat.needsUpdate = true;
    }
  }

  function applyMood(moodName) {
    const key = moodName in MOOD_PRESETS ? moodName : 'golden_hour';
    const p = MOOD_PRESETS[key];
    currentMood = key;

    scene.background = new THREE.Color(p.bg);
    if (!scene.fog) {
      scene.fog = new THREE.Fog(p.fog.color, p.fog.near, p.fog.far);
    } else {
      scene.fog.color.setHex(p.fog.color);
      scene.fog.near = p.fog.near;
      scene.fog.far = p.fog.far;
    }

    hemiLight.color.setHex(p.hemi.sky);
    hemiLight.groundColor.setHex(p.hemi.ground);
    hemiLight.intensity = p.hemi.intensity;

    keyLight.color.setHex(p.key.color);
    keyLight.intensity = p.key.intensity;
    keyLight.position.set(...p.key.pos);

    rimLight.color.setHex(p.rim.color);
    rimLight.intensity = p.rim.intensity;
    rimLight.position.set(...p.rim.pos);

    fillLight.color.setHex(p.fill.color);
    fillLight.intensity = p.fill.intensity;
    fillLight.position.set(...p.fill.pos);

    skyMat.color.setHex(p.skyTint);
    floorMat.color.setHex(p.floorColor);
    parapetMat.color.setHex(p.parapetColor);
    stripMat.emissive.setHex(p.accentEmissive);
    stripMat.emissiveIntensity = p.accentIntensity;

    renderer.toneMappingExposure = p.exposure;
    return p;
  }

  applyMood('golden_hour');

  return {
    stageGroup,
    skyMesh,
    applyMood,
    setSkyTexture,
    getMood: () => currentMood,
    dispose() {
      scene.remove(stageGroup, hemiLight, keyLight, rimLight, fillLight);
      if (keyLight.shadow?.map) keyLight.shadow.map.dispose();
      if (skyMat.map) skyMat.map.dispose();
      disposables.geometries.forEach((g) => g.dispose());
      disposables.materials.forEach((m) => m.dispose());
      disposables.textures.forEach((t) => t.dispose());
    },
  };
}
