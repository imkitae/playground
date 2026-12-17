/**
 * Spine-Style 2D Bone Hierarchy + Expression Slot-Swap Actor (`three@0.186.1`).
 *
 * Designed for zero-GUI automated Shorts production:
 * - Single packed WebP atlas + `rig.json` (1 HTTP request, 1 GPU texture).
 * - Standardized 2D bone tree (`root -> hips -> torso -> head / L&R upperArm -> lowerArm / L&R leg`).
 * - Expression slot swap on `head` across 7 exaggerated anime/webtoon faces
 *   (`neutral`, `happy`, `angry`, `surprised`, `sad`, `cheer`, `relaxed`).
 * - Big Spine-style full-body actions (jump-cheer, shock-recoil, dramatic slump/kneel,
 *   emphatic pointing, confident talk, walk/run) + volume-preserving squash & stretch
 *   synced to real FFT vocal energy.
 */

const EXPRESSION_SLOT_MAP = Object.freeze({
  neutral: 'head_neutral',
  happy: 'head_happy',
  angry: 'head_angry',
  surprised: 'head_surprised',
  sad: 'head_sad',
  cheer: 'head_cheer',
  relaxed: 'head_relaxed',
});

function createAtlasPartMesh(THREE, atlasTex, rig, partName, pivotX = 0.5, pivotY = 0.5, zOffset = 0) {
  const rect = rig.parts[partName];
  if (!rect) return null;

  const w = rect.w * rig.unitScale;
  const h = rect.h * rig.unitScale;
  const geo = new THREE.PlaneGeometry(w, h);

  // Shift geometry so local origin (0,0) sits exactly at the joint pivot!
  // pivotX: 0=left, 0.5=center, 1=right; pivotY: 0=bottom, 0.5=center, 1=top
  geo.translate((0.5 - pivotX) * w, (0.5 - pivotY) * h, zOffset);

  // Map plane UVs directly to this part's sub-rectangle in the packed atlas
  const u0 = rect.x / rig.atlasWidth;
  const u1 = (rect.x + rect.w) / rig.atlasWidth;
  const v1 = 1.0 - rect.y / rig.atlasHeight;
  const v0 = 1.0 - (rect.y + rect.h) / rig.atlasHeight;

  const uv = geo.attributes.uv;
  uv.setXY(0, u0, v1); // top-left
  uv.setXY(1, u1, v1); // top-right
  uv.setXY(2, u0, v0); // bottom-left
  uv.setXY(3, u1, v0); // bottom-right
  uv.needsUpdate = true;

  const mat = new THREE.MeshBasicMaterial({
    map: atlasTex,
    transparent: true,
    alphaTest: 0.08,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return { mesh, geo, mat, w, h };
}

/**
 * Load a Spine-2D character pack from a `rig.json` URL.
 * @param {{ THREE: any, src: string, scale?: number }} params
 */
export async function loadSpine2DActor({ THREE, src, scale = 1.0 }) {
  const resp = await fetch(src);
  if (!resp.ok) throw new Error(`Failed to load Spine2D rig: ${src}`);
  const rig = await resp.json();

  const baseDir = src.slice(0, src.lastIndexOf('/') + 1);
  const texLoader = new THREE.TextureLoader();
  const atlasTex = await texLoader.loadAsync(`${baseDir}${rig.atlas}`);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.generateMipmaps = true;
  atlasTex.minFilter = THREE.LinearMipmapLinearFilter;

  const geometries = [];
  const materials = [];
  const register = (item) => {
    if (!item) return null;
    geometries.push(item.geo);
    materials.push(item.mat);
    return item;
  };

  // Standardized Spine-2D bone hierarchy
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const squashNode = new THREE.Group();
  root.add(squashNode);

  // Measure scaled part heights for exact anatomical joint coordinates
  const legH = (rig.parts.leg_l?.h || 328) * rig.unitScale;
  const torsoH = (rig.parts.torso?.h || 268) * rig.unitScale;
  const torsoW = (rig.parts.torso?.w || 155) * rig.unitScale;
  const upperArmH = (rig.parts.arm_l_upper?.h || 176) * rig.unitScale;

  const hipBaseY = legH * 0.94;
  const hips = new THREE.Group();
  hips.position.set(0, hipBaseY, 0);
  squashNode.add(hips);

  // Legs (pivoted at top of thigh, tucked behind shorts hem)
  const legL = new THREE.Group();
  legL.position.set(-torsoW * 0.24, 0.03, -0.02);
  const legLPart = register(createAtlasPartMesh(THREE, atlasTex, rig, 'leg_l', 0.5, 0.96, 0));
  if (legLPart) legL.add(legLPart.mesh);
  hips.add(legL);

  const legR = new THREE.Group();
  legR.position.set(torsoW * 0.24, 0.03, -0.02);
  const legRPart = register(createAtlasPartMesh(THREE, atlasTex, rig, 'leg_r', 0.5, 0.96, 0));
  if (legRPart) legR.add(legRPart.mesh);
  hips.add(legR);

  // Torso (pivoted at waist)
  const torso = new THREE.Group();
  torso.position.set(0, -0.03, 0);
  const torsoPart = register(createAtlasPartMesh(THREE, atlasTex, rig, 'torso', 0.5, 0.08, 0.01));
  if (torsoPart) torso.add(torsoPart.mesh);
  hips.add(torso);

  // Arms (pivoted at shoulders, tucked cleanly under hoodie sleeves; elbows connect upper -> lower)
  const shoulderY = torsoH * 0.78;
  const shoulderX = torsoW * 0.43;

  const armLUpper = new THREE.Group();
  armLUpper.position.set(-shoulderX, shoulderY, -0.01);
  const armLUpPart = register(createAtlasPartMesh(THREE, atlasTex, rig, 'arm_l_upper', 0.62, 0.90, 0));
  if (armLUpPart) armLUpper.add(armLUpPart.mesh);
  torso.add(armLUpper);

  const armLLower = new THREE.Group();
  armLLower.position.set(-0.02, -upperArmH * 0.76, 0.005);
  const armLLoPart = register(createAtlasPartMesh(THREE, atlasTex, rig, 'arm_l_lower', 0.50, 0.90, 0));
  if (armLLoPart) armLLower.add(armLLoPart.mesh);
  armLUpper.add(armLLower);

  const armRUpper = new THREE.Group();
  armRUpper.position.set(shoulderX, shoulderY, -0.01);
  const armRUpPart = register(createAtlasPartMesh(THREE, atlasTex, rig, 'arm_r_upper', 0.38, 0.90, 0));
  if (armRUpPart) armRUpper.add(armRUpPart.mesh);
  torso.add(armRUpper);

  const armRLower = new THREE.Group();
  armRLower.position.set(0.02, -upperArmH * 0.76, 0.005);
  const armRLoPart = register(createAtlasPartMesh(THREE, atlasTex, rig, 'arm_r_lower', 0.50, 0.90, 0));
  if (armRLoPart) armRLower.add(armRLoPart.mesh);
  armRUpper.add(armRLower);

  // Head bone (pivoted at neck base) + 7 swappable expression slot meshes
  const head = new THREE.Group();
  head.position.set(0, torsoH * 0.90, 0.025);
  torso.add(head);

  const headSlots = new Map();
  for (const [exprKey, partName] of Object.entries(EXPRESSION_SLOT_MAP)) {
    const part = register(createAtlasPartMesh(THREE, atlasTex, rig, partName, 0.5, 0.08, 0));
    if (part) {
      part.mesh.visible = exprKey === 'neutral';
      head.add(part.mesh);
      headSlots.set(exprKey, part.mesh);
    }
  }

  let activeExpr = 'neutral';
  let activeClip = 'idle';
  let clipTime = 0;
  let smoothSpeech = 0;

  // Smooth bone pose state for zero-snap clip transitions
  const cur = {
    hipY: 0, hipX: 0, torsoZ: 0, headZ: 0,
    armLZ: 0.1, armLLZ: 0.1, armRZ: -0.1, armRLZ: -0.1,
    legLZ: 0, legRZ: 0, sx: 1, sy: 1,
  };

  function setExpression(exprName) {
    // Allow 'cheer' clip to show the ecstatic >< head when expression is 'happy'
    const key = exprName in EXPRESSION_SLOT_MAP ? exprName : 'neutral';
    if (key === activeExpr) return;
    activeExpr = key;
    for (const [k, mesh] of headSlots.entries()) {
      mesh.visible = k === key;
    }
  }

  function setClip(clipName) {
    if (clipName === activeClip) return;
    activeClip = clipName || 'idle';
    clipTime = 0;
  }

  function update(dt, elapsed, { expression, speechEnergy = 0, isSpeaking = false }) {
    const safeDt = Math.min(0.05, Math.max(0.0001, dt));
    clipTime += safeDt;

    // Auto-select ecstatic >< face when playing 'cheer' + 'happy'
    const resolvedExpr =
      activeClip === 'cheer' && expression === 'happy' ? 'cheer' : (expression || 'neutral');
    setExpression(resolvedExpr);

    const targetSpeech = isSpeaking ? speechEnergy : 0;
    smoothSpeech = THREE.MathUtils.damp(smoothSpeech, targetSpeech, 14, safeDt);
    const sp = smoothSpeech;
    const t = clipTime;

    // Target Spine-2D pose per big action clip
    let hipY = 0;
    let hipX = 0;
    let torsoZ = 0;
    let headZ = 0;
    let armLZ = 0.14;
    let armLLZ = 0.08;
    let armRZ = -0.14;
    let armRLZ = -0.08;
    let legLZ = 0.02;
    let legRZ = -0.02;
    let sx = 1.0;
    let sy = 1.0;

    if (activeClip === 'confident' || activeClip === 'agree') {
      const bob = Math.sin(t * 4.5);
      hipY = Math.abs(bob) * 0.022;
      torsoZ = Math.sin(t * 2.2) * 0.05;
      headZ = -torsoZ * 0.5 + sp * 0.07 * Math.sin(t * 9.0);
      // Right arm gesturing proudly, left hand on hip
      armLZ = 0.42;
      armLLZ = -0.82;
      armRZ = -0.55 - sp * 0.55 - Math.sin(t * 5.4) * (0.18 + sp * 0.25);
      armRLZ = -0.45 - sp * 0.35;
      legLZ = 0.06;
      legRZ = -0.06;
    } else if (activeClip === 'emphatic' || activeClip === 'headShake') {
      const chop = Math.sin(t * 10.5);
      hipY = Math.abs(chop) * 0.032;
      torsoZ = -0.07 + Math.sin(t * 5.2) * 0.06;
      headZ = 0.08 + Math.sin(t * 12.0) * (0.04 + sp * 0.06);
      // Both arms passionately gesturing / chopping in rhythm
      armLZ = 0.85 + chop * (0.35 + sp * 0.35);
      armLLZ = 0.45 + Math.abs(chop) * 0.35;
      armRZ = -0.85 + chop * (0.35 + sp * 0.35);
      armRLZ = -0.45 - Math.abs(chop) * 0.35;
      legLZ = 0.11;
      legRZ = -0.11;
    } else if (activeClip === 'shocked' || activeClip === 'sneak_pose') {
      // Big anime shock recoil jump + tremble!
      const recoil = Math.exp(-t * 4.2);
      const jump = Math.sin(Math.min(1, t / 0.28) * Math.PI) * 0.16;
      const tremble = Math.sin(t * 46.0) * 0.012;
      hipY = jump - 0.03 * (1 - recoil);
      hipX = -0.06 * recoil + tremble;
      torsoZ = 0.10 * recoil + tremble * 1.4;
      headZ = -0.08 + tremble * 2.5;
      // Both hands thrown up in panic!
      armLZ = 2.15 + Math.sin(t * 16.0) * 0.14;
      armLLZ = 0.55;
      armRZ = -2.15 - Math.sin(t * 16.0) * 0.14;
      armRLZ = -0.55;
      legLZ = 0.18 + jump * 0.8;
      legRZ = -0.18 - jump * 0.8;
      sx = 1.0 - jump * 0.55 + recoil * 0.08;
      sy = 1.0 + jump * 0.65 - recoil * 0.06;
    } else if (activeClip === 'sad' || activeClip === 'sad_pose') {
      // Dramatic slump & weeping tremble
      const sob = Math.sin(t * 7.5);
      hipY = -0.12 - Math.abs(sob) * 0.018;
      torsoZ = 0.06 + Math.sin(t * 2.5) * 0.03;
      headZ = -0.12 + sob * 0.04;
      armLZ = 0.18;
      armLLZ = 0.25 + sob * 0.06;
      armRZ = -0.18;
      armRLZ = -0.25 - sob * 0.06;
      legLZ = 0.16;
      legRZ = -0.16;
      sx = 1.06;
      sy = 0.94;
    } else if (activeClip === 'cheer' || activeClip === 'dance') {
      // Big celebratory jumps with volume-preserving squash & stretch + arms waving high!
      const cycle = (t * 2.4) % 1.0;
      const air = Math.sin(cycle * Math.PI);
      hipY = air * 0.22;
      torsoZ = Math.sin(t * 6.0) * 0.11;
      headZ = -torsoZ * 0.6;
      armLZ = 2.45 + Math.sin(t * 12.0) * 0.32;
      armLLZ = 0.25 + Math.cos(t * 12.0) * 0.2;
      armRZ = -2.45 + Math.sin(t * 12.0) * 0.32;
      armRLZ = -0.25 + Math.cos(t * 12.0) * 0.2;
      legLZ = 0.12 + air * 0.28;
      legRZ = -0.12 - air * 0.28;
      // Stretch in air, squash on landing
      const stretch = (air - 0.32) * 0.18;
      sy = 1.0 + stretch;
      sx = 1.0 - stretch * 0.7;
    } else {
      // Gentle breathing idle
      hipY = Math.sin(t * 2.6) * 0.014;
      torsoZ = Math.sin(t * 1.6) * 0.025;
      armLZ = 0.15 + Math.sin(t * 2.6) * 0.04;
      armRZ = -0.15 - Math.sin(t * 2.6) * 0.04;
    }

    // Add lively voice-synced squash/stretch bounce while speaking
    const talkBounce = sp * 0.065 * Math.abs(Math.sin(elapsed * 13.0));
    sy += talkBounce;
    sx -= talkBounce * 0.65;

    // Frame-rate-independent damping onto Spine-2D bones
    const damp = (a, b, k = 14) => THREE.MathUtils.damp(a, b, k, safeDt);
    cur.hipY = damp(cur.hipY, hipY, 16);
    cur.hipX = damp(cur.hipX, hipX, 16);
    cur.torsoZ = damp(cur.torsoZ, torsoZ, 14);
    cur.headZ = damp(cur.headZ, headZ, 16);
    cur.armLZ = damp(cur.armLZ, armLZ, 16);
    cur.armLLZ = damp(cur.armLLZ, armLLZ, 16);
    cur.armRZ = damp(cur.armRZ, armRZ, 16);
    cur.armRLZ = damp(cur.armRLZ, armRLZ, 16);
    cur.legLZ = damp(cur.legLZ, legLZ, 16);
    cur.legRZ = damp(cur.legRZ, legRZ, 16);
    cur.sx = damp(cur.sx, sx, 16);
    cur.sy = damp(cur.sy, sy, 16);

    hips.position.set(cur.hipX, hipBaseY + cur.hipY, 0);
    torso.rotation.z = cur.torsoZ;
    head.rotation.z = cur.headZ;
    armLUpper.rotation.z = cur.armLZ;
    armLLower.rotation.z = cur.armLLZ;
    armRUpper.rotation.z = cur.armRZ;
    armRLower.rotation.z = cur.armRLZ;
    legL.rotation.z = cur.legLZ;
    legR.rotation.z = cur.legRZ;
    squashNode.scale.set(cur.sx, cur.sy, 1.0);
  }

  function dispose() {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    atlasTex.dispose();
  }

  return {
    root,
    setClip,
    setExpression,
    update,
    dispose,
  };
}
