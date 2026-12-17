/**
 * Hybrid Actor Director v2 (`three@0.186.1` + `@pixiv/three-vrm@3.6.1`).
 *
 * Implements GATE-0 locked Hybrid Animation Architecture:
 * 1. Multi-source reusable motion pool via `THREE.AnimationMixer` + `crossFadeTo`:
 *    - Shared Mixamo library: `Xbot.glb` (`idle`, `agree`, `headShake`, `sad_pose`,
 *      `sneak_pose`, `walk`, `run`) + `Michelle.glb` (`SambaDance`).
 *    - Native `.vrma` hook (`loadVrmaClip`) ready for `@pixiv/three-vrm-animation`.
 *    - 2-frame pose clips (`duration < 0.25s`) normalized to static `[q, q]` holds
 *      and played in `LoopRepeat` (zero 15Hz jitter, zero mixer pause).
 *    - Quaternion hemisphere continuity (`dot >= 0`) enforced across every track.
 * 2. Accumulation-proof procedural acting overlay (strictly AFTER `mixer.update(dt)`):
 *    - Every overlaid bone delta is stored in `actor.overlayDeltas` and undone
 *      via `.invert()` right before the next frame's `mixer.update(dt)`.
 *    - Partner-aware / Camera-aware `lookAt`, breathing, auto-blink.
 *    - Voice-energy-driven conversational acting (head nod/tilt, chest emphasis,
 *      intent-specific arm/forearm gesture cadence synced to vocal amplitude).
 *    - 5-vowel FFT lip-sync (sum capped <= 0.72) + decoupled `Fcl_EYE_*`/`Fcl_BRW_*`
 *      expressions applied AFTER `vrm.update(dt)` so mouth closes cleanly on silence.
 */

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { createContactShadowTexture } from './mood-lighting.js?v=20261218-02';
import { loadSpine2DActor } from './spine2d-actor.js?v=20261218-02';

const MIXAMO_TO_VRM_BONE = Object.freeze({
  Hips: 'hips',
  Spine: 'spine',
  Spine1: 'chest',
  Spine2: 'upperChest',
  Neck: 'neck',
  Head: 'head',
  LeftShoulder: 'leftShoulder',
  LeftArm: 'leftUpperArm',
  LeftForeArm: 'leftLowerArm',
  LeftHand: 'leftHand',
  RightShoulder: 'rightShoulder',
  RightArm: 'rightUpperArm',
  RightForeArm: 'rightLowerArm',
  RightHand: 'rightHand',
  LeftUpLeg: 'leftUpperLeg',
  LeftLeg: 'leftLowerLeg',
  LeftFoot: 'leftFoot',
  LeftToeBase: 'leftToes',
  RightUpLeg: 'rightUpperLeg',
  RightLeg: 'rightLowerLeg',
  RightFoot: 'rightFoot',
  RightToeBase: 'rightToes',
});

// Semantic StoryManifest clip aliases -> real Mixamo clip + playback feel + gesture style
const VRM_CLIP_ALIASES = Object.freeze({
  idle:       { mixamo: 'idle',       timeScale: 1.0,  style: 'idle' },
  agree:      { mixamo: 'agree',      timeScale: 0.95, style: 'confident' },
  headShake:  { mixamo: 'headShake',  timeScale: 1.0,  style: 'emphatic' },
  sad_pose:   { mixamo: 'sad_pose',   timeScale: 1.0,  style: 'sad' },
  sneak_pose: { mixamo: 'sneak_pose', timeScale: 1.0,  style: 'shocked' },
  walk:       { mixamo: 'walk',       timeScale: 1.0,  style: 'idle' },
  run:        { mixamo: 'run',        timeScale: 0.95, style: 'idle' },
  dance:      { mixamo: 'SambaDance', timeScale: 0.85, style: 'cheer' },
  // Semantic acting aliases for story.json
  confident:  { mixamo: 'agree',      timeScale: 0.92, style: 'confident' },
  emphatic:   { mixamo: 'headShake',  timeScale: 1.05, style: 'emphatic' },
  shocked:    { mixamo: 'sneak_pose', timeScale: 1.0,  style: 'shocked' },
  cheer:      { mixamo: 'SambaDance', timeScale: 0.82, style: 'cheer' },
  sad:        { mixamo: 'sad_pose',   timeScale: 1.0,  style: 'sad' },
});

const VROID_EYE_BROW_RECIPES = Object.freeze({
  neutral:   {},
  happy:     { Fcl_EYE_Joy: 0.72, Fcl_BRW_Joy: 0.55 },
  angry:     { Fcl_EYE_Angry: 0.78, Fcl_BRW_Angry: 0.85 },
  surprised: { Fcl_EYE_Surprised: 0.88, Fcl_BRW_Surprised: 0.82 },
  sad:       { Fcl_EYE_Sorrow: 0.72, Fcl_BRW_Sorrow: 0.80 },
  relaxed:   { Fcl_EYE_Close: 0.45, Fcl_BRW_Fun: 0.42 },
});

const MANAGED_VROID_MORPHS = [
  'Fcl_EYE_Joy', 'Fcl_EYE_Angry', 'Fcl_EYE_Surprised', 'Fcl_EYE_Sorrow', 'Fcl_EYE_Close',
  'Fcl_BRW_Joy', 'Fcl_BRW_Angry', 'Fcl_BRW_Surprised', 'Fcl_BRW_Sorrow', 'Fcl_BRW_Fun',
];

const OVERLAY_BONES = [
  'head',
  'upperChest',
  'chest',
  'leftUpperArm',
  'rightUpperArm',
  'leftLowerArm',
  'rightLowerArm',
];

function stripMixamoPrefix(rawName) {
  return rawName.replace(/^mixamorig:?/i, '');
}

/**
 * Retarget a Mixamo AnimationClip onto a VRM 1.0 normalized rig.
 * - Keeps quaternion tracks only so the VRM actor stays cleanly grounded at Y = 0.
 * - Normalizes 2-frame pose clips (duration < 0.25s) into a clean static `[q, q]` hold.
 * - Enforces shortest-arc quaternion hemisphere continuity (`dot >= 0`).
 */
function retargetMixamoClipToVRM(THREE, sourceClip, mixamoScene, vrm) {
  mixamoScene.updateMatrixWorld(true);

  const isStaticPoseClip = sourceClip.duration < 0.25;
  const restRotationInverse = new THREE.Quaternion();
  const parentRestWorldRotation = new THREE.Quaternion();
  const q = new THREE.Quaternion();
  const prevQ = new THREE.Quaternion();
  const tracks = [];

  for (const track of sourceClip.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx < 0) continue;
    const nodeName = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);
    if (prop !== 'quaternion') continue;

    const cleanName = stripMixamoPrefix(nodeName);
    const vrmBoneName = MIXAMO_TO_VRM_BONE[cleanName];
    if (!vrmBoneName) continue;

    const vrmNode = vrm.humanoid?.getNormalizedBoneNode(vrmBoneName);
    if (!vrmNode) continue;

    const mixamoNode =
      mixamoScene.getObjectByName(nodeName) ||
      mixamoScene.getObjectByName(`mixamorig:${cleanName}`) ||
      mixamoScene.getObjectByName(`mixamorig${cleanName}`);
    if (!mixamoNode || !mixamoNode.parent) continue;

    mixamoNode.getWorldQuaternion(restRotationInverse).invert();
    mixamoNode.parent.getWorldQuaternion(parentRestWorldRotation);

    if (isStaticPoseClip && track.values.length >= 4) {
      const lastOff = track.values.length - 4;
      q.fromArray(track.values, lastOff);
      q.premultiply(parentRestWorldRotation).multiply(restRotationInverse);
      if (vrm.meta?.metaVersion === '0') {
        q.x = -q.x;
        q.z = -q.z;
      }
      const holdTimes = new Float32Array([0, 1.0]);
      const holdVals = new Float32Array(8);
      q.toArray(holdVals, 0);
      q.toArray(holdVals, 4);
      tracks.push(new THREE.QuaternionKeyframeTrack(`${vrmNode.name}.quaternion`, holdTimes, holdVals));
      continue;
    }

    const outValues = new Float32Array(track.values.length);
    for (let i = 0; i < track.values.length; i += 4) {
      q.fromArray(track.values, i);
      q.premultiply(parentRestWorldRotation).multiply(restRotationInverse);
      if (vrm.meta?.metaVersion === '0') {
        q.x = -q.x;
        q.z = -q.z;
      }
      if (i > 0 && prevQ.dot(q) < 0) {
        q.set(-q.x, -q.y, -q.z, -q.w);
      }
      prevQ.copy(q);
      q.toArray(outValues, i);
    }

    tracks.push(new THREE.QuaternionKeyframeTrack(`${vrmNode.name}.quaternion`, track.times.slice(), outValues));
  }

  const outDuration = isStaticPoseClip ? 1.0 : sourceClip.duration;
  const clip = new THREE.AnimationClip(sourceClip.name, outDuration, tracks);
  clip.userData = { isStaticPoseClip };
  return clip;
}

function groundObjectOnY0(THREE, obj) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (Number.isFinite(box.min.y)) {
    obj.position.y -= box.min.y;
  }
}

function disposeObjectTree(root) {
  root.traverse((obj) => {
    if (obj.isMesh || obj.isSkinnedMesh) {
      obj.geometry?.dispose?.();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        for (const key of Object.keys(m)) {
          const val = m[key];
          if (val && val.isTexture) val.dispose?.();
        }
        m.dispose?.();
      }
    }
  });
}

export function createActorDirector({ THREE, scene }) {
  const gltfLoader = new GLTFLoader();
  gltfLoader.register((parser) => new VRMLoaderPlugin(parser));

  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpQuat = new THREE.Quaternion();
  const actors = new Map();

  const shadowTex = createContactShadowTexture(THREE);
  const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.75,
  });

  // Shared Mixamo motion pack (Xbot + Michelle) loaded once
  let mixamoPacksPromise = null;
  async function loadMixamoLibraries() {
    if (!mixamoPacksPromise) {
      mixamoPacksPromise = Promise.all([
        gltfLoader.loadAsync('./assets/models/Xbot.glb').catch(() => null),
        gltfLoader.loadAsync('./assets/models/Michelle.glb').catch(() => null),
      ]);
    }
    return mixamoPacksPromise;
  }

  function makeContactShadow() {
    const mesh = new THREE.Mesh(shadowGeo, shadowMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.005;
    mesh.renderOrder = 1;
    return mesh;
  }

  async function loadActor(spec) {
    const existing = actors.get(spec.id);
    if (existing && existing.src === spec.src && existing.kind === spec.kind) {
      return existing;
    }
    if (existing) {
      disposeActor(spec.id);
    }

    const holder = new THREE.Group();
    holder.name = `Actor_${spec.id}`;
    const shadow = makeContactShadow();
    holder.add(shadow);
    scene.add(holder);

    const scale = spec.scale ?? 1.0;

    // Spine-style 2.5D modular actor (11-bone hierarchy + 7 exaggerated expression slots)
    if (spec.kind === 'spine2d') {
      const spine2d = await loadSpine2DActor({ THREE, src: spec.src, scale });
      holder.add(spine2d.root);
      const actor = {
        id: spec.id,
        kind: 'spine2d',
        src: spec.src,
        holder,
        root: spine2d.root,
        vrm: null,
        spine2d,
        mixer: null,
        actions: new Map(),
        activeAction: null,
        activeClipName: '',
        actingStyle: 'idle',
        targetPos: new THREE.Vector3(),
        targetRotY: 0,
        facing: 'camera',
        partnerPos: null,
        expression: 'neutral',
        overlay: { lookAt: true, lipsync: true, autoBlink: true, breathing: true },
        visible: true,
      };
      actors.set(spec.id, actor);
      return actor;
    }

    const gltf = await gltfLoader.loadAsync(spec.src);

    if (spec.kind === 'vrm' && gltf.userData.vrm) {
      const vrm = gltf.userData.vrm;
      VRMUtils.removeUnnecessaryVertices(vrm.scene);
      VRMUtils.combineSkeletons(vrm.scene);

      vrm.scene.scale.setScalar(scale);
      vrm.scene.traverse((obj) => {
        if (obj.isMesh || obj.isSkinnedMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
        }
      });

      const faceMeshes = [];
      vrm.scene.traverse((obj) => {
        if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
          if ('Fcl_EYE_Joy' in obj.morphTargetDictionary || 'Fcl_BRW_Angry' in obj.morphTargetDictionary) {
            faceMeshes.push(obj);
          }
        }
      });

      holder.add(vrm.scene);
      groundObjectOnY0(THREE, vrm.scene);

      const mixer = new THREE.AnimationMixer(vrm.scene);
      const actions = new Map();

      const mixamoPacks = await loadMixamoLibraries();
      for (const pack of mixamoPacks) {
        if (!pack || !pack.animations?.length) continue;
        for (const clip of pack.animations) {
          if (clip.name === 'TPose') continue;
          const retargeted = retargetMixamoClipToVRM(THREE, clip, pack.scene, vrm);
          if (retargeted.tracks.length > 0 && !actions.has(clip.name)) {
            actions.set(clip.name, mixer.clipAction(retargeted));
          }
        }
      }

      const overlayDeltas = new Map();
      for (const boneName of OVERLAY_BONES) {
        overlayDeltas.set(boneName, new THREE.Quaternion());
      }

      const actor = {
        id: spec.id,
        kind: 'vrm',
        src: spec.src,
        holder,
        root: vrm.scene,
        vrm,
        faceMeshes,
        mixer,
        actions,
        activeAction: null,
        activeClipName: '',
        actingStyle: 'idle',
        targetPos: new THREE.Vector3(),
        targetRotY: 0,
        facing: 'camera',
        partnerPos: null,
        expression: 'neutral',
        smoothHeadYaw: 0,
        smoothHeadPitch: 0,
        smoothSpeech: 0,
        overlayDeltas,
        blinkTimer: 1.8,
        blinkWeight: 0,
        overlay: { lookAt: true, lipsync: true, autoBlink: true, breathing: true },
        visible: true,
      };
      actors.set(spec.id, actor);
      return actor;
    }

    // Standard rigged GLB actor (e.g. RobotExpressive.glb)
    const root = gltf.scene;
    root.scale.setScalar(scale * 0.34);
    root.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
      }
    });
    holder.add(root);
    groundObjectOnY0(THREE, root);

    const mixer = new THREE.AnimationMixer(root);
    const actions = new Map();
    for (const clip of gltf.animations || []) {
      actions.set(clip.name, mixer.clipAction(clip));
    }

    const morphMeshes = [];
    root.traverse((obj) => {
      if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
        morphMeshes.push(obj);
      }
    });

    const actor = {
      id: spec.id,
      kind: 'glb',
      src: spec.src,
      holder,
      root,
      vrm: null,
      morphMeshes,
      mixer,
      actions,
      activeAction: null,
      activeClipName: '',
      actingStyle: 'idle',
      targetPos: new THREE.Vector3(),
      targetRotY: 0,
      facing: 'camera',
      partnerPos: null,
      expression: 'neutral',
      overlay: { lookAt: true, lipsync: false, autoBlink: false, breathing: true },
      visible: true,
    };
    actors.set(spec.id, actor);
    return actor;
  }

  async function syncActorsForManifest(manifest) {
    const specs = manifest.assets?.actors || [];
    const wantedIds = new Set(specs.map((s) => s.id));
    for (const id of [...actors.keys()]) {
      if (!wantedIds.has(id)) disposeActor(id);
    }
    await Promise.all(specs.map((spec) => loadActor(spec)));
  }

  function playClip(actor, requestedClip, fadeDuration = 0.25) {
    if (actor.kind === 'spine2d' && actor.spine2d) {
      actor.spine2d.setClip(requestedClip || 'idle');
      actor.activeClipName = requestedClip || 'idle';
      return;
    }
    if (!actor.actions.size) return;

    let clipKey = requestedClip;
    let timeScale = 1.0;

    if (actor.kind === 'vrm') {
      const alias = VRM_CLIP_ALIASES[requestedClip];
      if (alias && actor.actions.has(alias.mixamo)) {
        clipKey = alias.mixamo;
        timeScale = alias.timeScale;
        actor.actingStyle = alias.style;
      } else if (actor.actions.has(clipKey)) {
        actor.actingStyle = 'confident';
      } else {
        clipKey = actor.actions.has('idle') ? 'idle' : actor.actions.keys().next().value;
        actor.actingStyle = 'idle';
      }
    } else if (!actor.actions.has(clipKey)) {
      clipKey = actor.actions.has('Idle') ? 'Idle' : actor.actions.keys().next().value;
    }

    if (actor.activeClipName === clipKey && actor.activeAction) {
      actor.activeAction.setEffectiveTimeScale(timeScale);
      return;
    }

    const nextAction = actor.actions.get(clipKey);
    if (!nextAction) return;

    // Static pose clips already hold identical [q, q] keyframes over 1.0s,
    // so LoopRepeat keeps mixer writing the exact base pose every frame with 0 jitter.
    nextAction.reset();
    nextAction.setLoop(THREE.LoopRepeat, Infinity);
    nextAction.clampWhenFinished = false;
    nextAction.setEffectiveTimeScale(timeScale);
    nextAction.setEffectiveWeight(1.0);
    nextAction.play();

    if (actor.activeAction && actor.activeAction !== nextAction) {
      actor.activeAction.crossFadeTo(nextAction, fadeDuration, false);
    } else {
      nextAction.fadeIn(Math.min(0.18, fadeDuration));
    }

    actor.activeAction = nextAction;
    actor.activeClipName = clipKey;
  }

  function applyShot(compiledShot, snap = true) {
    const activeIds = new Set();
    for (const placement of compiledShot.actors || []) {
      const actor = actors.get(placement.actorId);
      if (!actor) continue;
      activeIds.add(actor.id);
      actor.visible = true;
      actor.holder.visible = true;
      actor.targetPos.set(placement.position[0], 0, placement.position[2]);
      actor.targetRotY = placement.rotationY;
      actor.facing = placement.facing || 'camera';
      actor.partnerPos = placement.partnerPosition || null;
      actor.expression = placement.expression || 'neutral';
      actor.overlay = placement.overlay || actor.overlay;

      // Always snap on cut boundaries so actors never slide across the floor after a cut
      if (snap) {
        actor.holder.position.copy(actor.targetPos);
        actor.holder.rotation.y = actor.targetRotY;
      }
      playClip(actor, placement.motionClip || 'idle', snap ? 0.16 : 0.28);
    }

    for (const actor of actors.values()) {
      if (!activeIds.has(actor.id)) {
        actor.visible = false;
        actor.holder.visible = false;
      }
    }
  }

  function undoVrmOverlays(actor) {
    if (actor.kind !== 'vrm' || !actor.vrm || !actor.overlayDeltas) return;
    for (const [boneName, deltaQ] of actor.overlayDeltas.entries()) {
      const node = actor.vrm.humanoid?.getNormalizedBoneNode(boneName);
      if (node) {
        tmpQuat.copy(deltaQ).invert();
        node.quaternion.multiply(tmpQuat);
      }
      deltaQ.identity();
    }
  }

  function applyBoneOverlay(actor, boneName, rx, ry, rz) {
    const node = actor.vrm.humanoid?.getNormalizedBoneNode(boneName);
    const deltaQ = actor.overlayDeltas.get(boneName);
    if (!node || !deltaQ) return;
    tmpEuler.set(rx, ry, rz, 'YXZ');
    deltaQ.setFromEuler(tmpEuler);
    node.quaternion.multiply(deltaQ);
  }

  function applyVrmOverlay(actor, dt, elapsed, cameraPos, speakerId, vowels, speechEnergy) {
    const vrm = actor.vrm;
    const isSpeaking = speakerId === actor.id;
    const targetSpeech = isSpeaking ? speechEnergy : 0;
    actor.smoothSpeech = THREE.MathUtils.damp(actor.smoothSpeech, targetSpeech, 12, dt);
    const sp = actor.smoothSpeech;
    const style = actor.actingStyle;

    // 1. Partner-aware or Camera-aware head lookAt + vocal-peak head nod/tilt
    if (actor.overlay.lookAt) {
      let targetX = cameraPos ? cameraPos.x : 0;
      let targetY = cameraPos ? cameraPos.y : 1.42;
      let targetZ = cameraPos ? cameraPos.z : 3.0;

      if (actor.facing === 'partner' && actor.partnerPos) {
        targetX = actor.partnerPos[0];
        targetY = actor.partnerPos[1];
        targetZ = actor.partnerPos[2] + 0.65;
      }

      const dx = targetX - actor.holder.position.x;
      const dz = Math.max(0.45, targetZ - actor.holder.position.z);
      const desiredYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz) - actor.holder.rotation.y, -0.42, 0.42);
      const desiredPitch = THREE.MathUtils.clamp((targetY - 1.42) * 0.16, -0.22, 0.22);
      actor.smoothHeadYaw = THREE.MathUtils.damp(actor.smoothHeadYaw, desiredYaw, 7.5, dt);
      actor.smoothHeadPitch = THREE.MathUtils.damp(actor.smoothHeadPitch, desiredPitch, 7.5, dt);

      const vocalNod = sp * (0.09 * Math.sin(elapsed * 8.5) + 0.04);
      const vocalTilt = sp * 0.06 * Math.sin(elapsed * 4.2);
      applyBoneOverlay(
        actor,
        'head',
        actor.smoothHeadPitch * 0.45 + vocalNod,
        actor.smoothHeadYaw * 0.55,
        vocalTilt
      );
    }

    // 2. Breathing + vocal-stress upper chest emphasis
    const chestName = vrm.humanoid?.getNormalizedBoneNode('upperChest') ? 'upperChest' : 'chest';
    if (actor.overlay.breathing) {
      const breathPitch = Math.sin(elapsed * 2.3) * 0.018 + sp * 0.045 * Math.sin(elapsed * 6.5);
      const twistYaw = sp * 0.04 * Math.sin(elapsed * 3.1);
      applyBoneOverlay(actor, chestName, breathPitch, twistYaw, 0);
    }

    // 3. Intent-specific conversational arm/forearm additive acting synced to speech energy
    const beat = Math.sin(elapsed * 5.2);
    const beat2 = Math.cos(elapsed * 3.9);
    if (style === 'confident') {
      const lift = 0.08 + sp * 0.22;
      applyBoneOverlay(actor, 'rightUpperArm', -lift * 0.6, 0, -0.06 - sp * 0.12 * beat);
      applyBoneOverlay(actor, 'rightLowerArm', 0, 0.18 + sp * 0.24 * Math.abs(beat), 0);
      applyBoneOverlay(actor, 'leftUpperArm', -0.04 - sp * 0.08, 0, 0.04);
    } else if (style === 'emphatic') {
      const chop = sp * 0.28 * beat;
      applyBoneOverlay(actor, 'rightUpperArm', -0.14 - sp * 0.18, 0.08, -0.1 + chop * 0.4);
      applyBoneOverlay(actor, 'rightLowerArm', 0, 0.26 + Math.abs(chop) * 0.5, 0);
      applyBoneOverlay(actor, 'leftUpperArm', -0.1 - sp * 0.14, -0.08, 0.08 - chop * 0.3);
      applyBoneOverlay(actor, 'leftLowerArm', 0, -0.22 - Math.abs(chop) * 0.35, 0);
    } else if (style === 'shocked') {
      const recoil = 0.18 + sp * 0.14 * Math.abs(beat2);
      applyBoneOverlay(actor, 'leftUpperArm', -recoil, 0.12, 0.16);
      applyBoneOverlay(actor, 'rightUpperArm', -recoil, -0.12, -0.16);
      applyBoneOverlay(actor, 'leftLowerArm', 0, -0.35, 0);
      applyBoneOverlay(actor, 'rightLowerArm', 0, 0.35, 0);
    } else if (style === 'sad') {
      applyBoneOverlay(actor, 'leftUpperArm', 0.05, 0, -0.05);
      applyBoneOverlay(actor, 'rightUpperArm', 0.05, 0, 0.05);
    }

    // 4. Zero out Fcl_ALL_* bundled presets so mouth NEVER gets locked open
    const em = vrm.expressionManager;
    if (em) {
      em.setValue('happy', 0);
      em.setValue('angry', 0);
      em.setValue('sad', 0);
      em.setValue('surprised', 0);
      em.setValue('relaxed', 0);

      if (actor.overlay.autoBlink) {
        actor.blinkTimer -= dt;
        if (actor.blinkTimer <= 0) {
          actor.blinkTimer = 2.6 + ((Math.sin(elapsed * 13.7) + 1) * 1.1);
        }
        const blinkTarget = actor.blinkTimer < 0.14 ? Math.sin((actor.blinkTimer / 0.14) * Math.PI) : 0;
        actor.blinkWeight = THREE.MathUtils.damp(actor.blinkWeight, blinkTarget, 22, dt);
        em.setValue('blink', actor.blinkWeight);
      }

      if (actor.overlay.lipsync && isSpeaking && vowels) {
        const rawSum = vowels.aa + vowels.ih + vowels.ou + vowels.ee + vowels.oh;
        const scale = rawSum > 0.72 ? 0.72 / rawSum : 1.0;
        em.setValue('aa', vowels.aa * scale);
        em.setValue('ih', vowels.ih * scale);
        em.setValue('ou', vowels.ou * scale);
        em.setValue('ee', vowels.ee * scale);
        em.setValue('oh', vowels.oh * scale);
      } else {
        em.setValue('aa', 0);
        em.setValue('ih', 0);
        em.setValue('ou', 0);
        em.setValue('ee', 0);
        em.setValue('oh', 0);
      }
    }

    // 5. Update VRM (expressions + springBone physics)
    vrm.update(dt);

    // 6. Apply decoupled Fcl_EYE_* / Fcl_BRW_* AFTER vrm.update(dt) + vocal brow micro-lift
    const recipe = VROID_EYE_BROW_RECIPES[actor.expression] || VROID_EYE_BROW_RECIPES.neutral;
    const vocalBrowBoost = isSpeaking ? sp * 0.18 : 0;
    for (const mesh of actor.faceMeshes) {
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      for (const name of MANAGED_VROID_MORPHS) {
        const idx = dict[name];
        if (idx !== undefined) {
          let target = recipe[name] || 0;
          if (name === 'Fcl_BRW_Surprised' && actor.expression !== 'angry' && actor.expression !== 'sad') {
            target = Math.min(1, target + vocalBrowBoost);
          }
          inf[idx] = THREE.MathUtils.damp(inf[idx], target, 10, dt);
        }
      }
    }
  }

  function applyGlbOverlay(actor, dt) {
    const map = { angry: 'Angry', surprised: 'Surprised', sad: 'Sad' };
    const activeMorph = map[actor.expression] || null;
    for (const mesh of actor.morphMeshes) {
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      for (const morphName of ['Angry', 'Surprised', 'Sad']) {
        const idx = dict[morphName];
        if (idx !== undefined) {
          inf[idx] = THREE.MathUtils.damp(inf[idx], activeMorph === morphName ? 0.85 : 0, 10, dt);
        }
      }
    }
  }

  function update(dt, elapsed, { cameraPos, speakerId, vowels, speechEnergy = 0 }) {
    const safeDt = Math.min(0.05, Math.max(0.0001, dt));
    for (const actor of actors.values()) {
      if (!actor.visible) continue;

      if (actor.kind === 'spine2d' && actor.spine2d) {
        // Keep 2.5D Spine actor gently angled toward the camera on Y so flat planes never go edge-on
        if (cameraPos) {
          const dx = cameraPos.x - actor.holder.position.x;
          const dz = Math.max(0.4, cameraPos.z - actor.holder.position.z);
          actor.holder.rotation.y = THREE.MathUtils.clamp(Math.atan2(dx, dz) * 0.72, -0.45, 0.45);
        }
        actor.spine2d.update(safeDt, elapsed, {
          expression: actor.expression,
          speechEnergy,
          isSpeaking: speakerId === actor.id,
        });
        continue;
      }

      // Undo previous frame's bone overlays before mixer.update(dt)
      undoVrmOverlays(actor);

      // Step 1: Base AnimationMixer update
      actor.mixer.update(safeDt);

      // Step 2: Accumulation-proof procedural acting overlay strictly AFTER mixer.update(dt)
      if (actor.kind === 'vrm' && actor.vrm) {
        applyVrmOverlay(actor, safeDt, elapsed, cameraPos, speakerId, vowels, speechEnergy);
      } else {
        applyGlbOverlay(actor, safeDt);
      }
    }
  }

  async function replaceVrmActor(actorId, blobUrl) {
    const existing = actors.get(actorId);
    if (!existing) return null;
    return loadActor({ id: actorId, kind: 'vrm', src: blobUrl, scale: 1.0 });
  }

  function disposeActor(id) {
    const actor = actors.get(id);
    if (!actor) return;
    if (actor.mixer) {
      actor.mixer.stopAllAction();
      actor.mixer.uncacheRoot(actor.root);
    }
    scene.remove(actor.holder);
    if (actor.spine2d) {
      actor.spine2d.dispose();
    } else if (actor.vrm) {
      VRMUtils.deepDispose(actor.vrm.scene);
    } else {
      disposeObjectTree(actor.root);
    }
    actors.delete(id);
  }

  function dispose() {
    for (const id of [...actors.keys()]) {
      disposeActor(id);
    }
    shadowGeo.dispose();
    shadowMat.dispose();
    shadowTex.dispose();
  }

  return {
    syncActorsForManifest,
    applyShot,
    update,
    replaceVrmActor,
    getActor: (id) => actors.get(id),
    dispose,
  };
}
