/**
 * Hybrid Actor Director (`three@0.186.1` + `@pixiv/three-vrm@3.6.1`).
 *
 * Implements GATE-0 locked Hybrid Animation Architecture following `threejs-animation` & `threejs-loaders`:
 * 1. Base full-body acting: reusable motion clips via `THREE.AnimationMixer` + `crossFadeTo`.
 *    - GLB actors (e.g. RobotExpressive.glb) play native embedded clips with smooth crossfading.
 *    - VRM 1.0 actors retarget real Mixamo clips from `assets/models/Xbot.glb` onto normalized
 *      VRM humanoid bones via rest-pose quaternion conjugation (keeping hips grounded at Y=0).
 * 2. Procedural overlay (strictly AFTER `mixer.update(dt)`):
 *    - Frame-rate-independent damping (`THREE.MathUtils.damp`)
 *    - Camera lookAt head turn, auto-blink, subtle breathing/accent
 *    - 5-vowel FFT lip-sync (`aa`, `ih`, `ou`, `ee`, `oh`, sum capped <= 0.72)
 *    - Decoupled VRoid `Fcl_EYE_*` & `Fcl_BRW_*` expressions applied AFTER `vrm.update(dt)`
 *      so mouth closes cleanly on silence.
 * 3. Clean GPU/mixer disposal: `mixer.stopAllAction(); mixer.uncacheRoot(root);` + deep dispose.
 */

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { createContactShadowTexture } from './mood-lighting.js?v=20261217-22';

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

// Semantic StoryManifest clip aliases -> real Mixamo clip in Xbot.glb + playback feel
const VRM_CLIP_ALIASES = Object.freeze({
  idle:       { mixamo: 'idle',       timeScale: 1.0 },
  agree:      { mixamo: 'agree',      timeScale: 1.0 },
  headShake:  { mixamo: 'headShake',  timeScale: 1.0 },
  sad_pose:   { mixamo: 'sad_pose',   timeScale: 1.0 },
  sneak_pose: { mixamo: 'sneak_pose', timeScale: 1.0 },
  walk:       { mixamo: 'walk',       timeScale: 1.0 },
  run:        { mixamo: 'run',        timeScale: 0.95 },
  // Semantic aliases used by story.json manifests
  confident:  { mixamo: 'agree',      timeScale: 0.92 },
  emphatic:   { mixamo: 'headShake',  timeScale: 1.08 },
  shocked:    { mixamo: 'sneak_pose', timeScale: 1.15 },
  cheer:      { mixamo: 'agree',      timeScale: 1.25 },
  sad:        { mixamo: 'sad_pose',   timeScale: 1.0 },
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

function stripMixamoPrefix(rawName) {
  return rawName.replace(/^mixamorig:?/i, '');
}

/**
 * Retarget a Mixamo AnimationClip (from Xbot.glb) onto a VRM 1.0 normalized rig.
 * - Keeps quaternion tracks only so the VRM actor stays cleanly grounded at Y = 0.
 * - Normalizes 2-frame additive/pose clips (duration < 0.25s, e.g. `sad_pose`, `sneak_pose`)
 *   into a clean static hold of their target pose (last keyframe) so they NEVER vibrate at 15Hz.
 * - Enforces quaternion hemisphere continuity (`dot >= 0`) to prevent 360-degree SLERP flips.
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
      // Hold only the final target pose keyframe so crossFadeTo blends smoothly without 15Hz oscillation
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
      // Enforce shortest-arc hemisphere continuity across consecutive keyframes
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

/**
 * Create an ActorDirector managing VRM + GLB actors, shared Mixamo clip library,
 * AnimationMixer crossfades, and post-mixer procedural overlays.
 */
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

  let mixamoLibPromise = null;
  async function loadMixamoLibrary() {
    if (!mixamoLibPromise) {
      mixamoLibPromise = gltfLoader.loadAsync('./assets/models/Xbot.glb').catch(() => null);
    }
    return mixamoLibPromise;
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

    const gltf = await gltfLoader.loadAsync(spec.src);
    const scale = spec.scale ?? 1.0;

    if (spec.kind === 'vrm' && gltf.userData.vrm) {
      const vrm = gltf.userData.vrm;
      VRMUtils.removeUnnecessaryVertices(vrm.scene);
      VRMUtils.combineSkeletons(vrm.scene);

      vrm.scene.scale.setScalar(scale);
      vrm.scene.traverse((obj) => {
        if (obj.isMesh || obj.isSkinnedMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false; // threejs-animation rule for skinned meshes
        }
      });

      // Collect face morph meshes for decoupled eye/brow expressions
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

      // Retarget Mixamo clips from shared Xbot.glb onto VRM 1.0 normalized rig
      const mixamoGltf = await loadMixamoLibrary();
      if (mixamoGltf && mixamoGltf.animations?.length) {
        for (const clip of mixamoGltf.animations) {
          const retargeted = retargetMixamoClipToVRM(THREE, clip, mixamoGltf.scene, vrm);
          if (retargeted.tracks.length > 0) {
            actions.set(clip.name, mixer.clipAction(retargeted));
          }
        }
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
        targetPos: new THREE.Vector3(),
        targetRotY: 0,
        expression: 'neutral',
        smoothHeadYaw: 0,
        smoothHeadPitch: 0,
        lastHeadOverlayQ: new THREE.Quaternion(),
        lastChestOverlayQ: new THREE.Quaternion(),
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
    root.scale.setScalar(scale * 0.34); // RobotExpressive default height ~4.6m -> ~1.56m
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
      targetPos: new THREE.Vector3(),
      targetRotY: 0,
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

  function playClip(actor, requestedClip, fadeDuration = 0.28) {
    if (!actor.actions.size) return;

    let clipKey = requestedClip;
    let timeScale = 1.0;

    if (actor.kind === 'vrm') {
      const alias = VRM_CLIP_ALIASES[requestedClip];
      if (alias && actor.actions.has(alias.mixamo)) {
        clipKey = alias.mixamo;
        timeScale = alias.timeScale;
      } else if (!actor.actions.has(clipKey)) {
        clipKey = actor.actions.has('idle') ? 'idle' : actor.actions.keys().next().value;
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
      nextAction.fadeIn(Math.min(0.2, fadeDuration));
    }

    actor.activeAction = nextAction;
    actor.activeClipName = clipKey;
  }

  function applyShot(compiledShot, snap = false) {
    const activeIds = new Set();
    for (const placement of compiledShot.actors || []) {
      const actor = actors.get(placement.actorId);
      if (!actor) continue;
      activeIds.add(actor.id);
      actor.visible = true;
      actor.holder.visible = true;
      actor.targetPos.set(placement.position[0], 0, placement.position[2]);
      actor.targetRotY = placement.rotationY;
      actor.expression = placement.expression || 'neutral';
      actor.overlay = placement.overlay || actor.overlay;

      if (snap) {
        actor.holder.position.copy(actor.targetPos);
        actor.holder.rotation.y = actor.targetRotY;
      }
      playClip(actor, placement.motionClip || 'idle', snap ? 0.12 : 0.28);
    }

    for (const actor of actors.values()) {
      if (!activeIds.has(actor.id)) {
        actor.visible = false;
        actor.holder.visible = false;
      }
    }
  }

  function applyVrmOverlay(actor, dt, elapsed, cameraPos, speakerId, vowels) {
    const vrm = actor.vrm;
    const isSpeaking = speakerId === actor.id;

    // 1. Subtle breathing & head lookAt applied AFTER mixer.update(dt) via quaternion multiply.
    // Saved in lastHeadOverlayQ / lastChestOverlayQ and undone before the next frame's mixer.update()
    // so rotation can NEVER accumulate across frames.
    const head = vrm.humanoid?.getNormalizedBoneNode('head');
    actor.lastHeadOverlayQ.identity();
    if (head && actor.overlay.lookAt && cameraPos) {
      const dx = cameraPos.x - actor.holder.position.x;
      const dz = Math.max(0.5, cameraPos.z - actor.holder.position.z);
      const desiredYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz) - actor.holder.rotation.y, -0.42, 0.42);
      const desiredPitch = THREE.MathUtils.clamp((cameraPos.y - 1.42) * 0.18, -0.22, 0.22);
      actor.smoothHeadYaw = THREE.MathUtils.damp(actor.smoothHeadYaw, desiredYaw, 7.5, dt);
      actor.smoothHeadPitch = THREE.MathUtils.damp(actor.smoothHeadPitch, desiredPitch, 7.5, dt);
      tmpEuler.set(actor.smoothHeadPitch * 0.45, actor.smoothHeadYaw * 0.55, 0, 'YXZ');
      actor.lastHeadOverlayQ.setFromEuler(tmpEuler);
      head.quaternion.multiply(actor.lastHeadOverlayQ);
    }

    const chest = vrm.humanoid?.getNormalizedBoneNode('upperChest') || vrm.humanoid?.getNormalizedBoneNode('chest');
    actor.lastChestOverlayQ.identity();
    if (chest && actor.overlay.breathing) {
      tmpEuler.set(Math.sin(elapsed * 2.4) * 0.018, 0, 0, 'YXZ');
      actor.lastChestOverlayQ.setFromEuler(tmpEuler);
      chest.quaternion.multiply(actor.lastChestOverlayQ);
    }

    // 2. Zero out Fcl_ALL_* bundled presets so mouth NEVER gets locked open
    const em = vrm.expressionManager;
    if (em) {
      em.setValue('happy', 0);
      em.setValue('angry', 0);
      em.setValue('sad', 0);
      em.setValue('surprised', 0);
      em.setValue('relaxed', 0);

      // Auto-blink
      if (actor.overlay.autoBlink) {
        actor.blinkTimer -= dt;
        if (actor.blinkTimer <= 0) {
          actor.blinkTimer = 2.6 + ((Math.sin(elapsed * 13.7) + 1) * 1.1);
        }
        const blinkTarget = actor.blinkTimer < 0.14 ? Math.sin((actor.blinkTimer / 0.14) * Math.PI) : 0;
        actor.blinkWeight = THREE.MathUtils.damp(actor.blinkWeight, blinkTarget, 22, dt);
        em.setValue('blink', actor.blinkWeight);
      }

      // 5-vowel lip-sync (sum capped <= 0.72)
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

    // 3. Update VRM (expressions + springBone physics)
    vrm.update(dt);

    // 4. Apply decoupled Fcl_EYE_* / Fcl_BRW_* AFTER vrm.update(dt)
    const recipe = VROID_EYE_BROW_RECIPES[actor.expression] || VROID_EYE_BROW_RECIPES.neutral;
    for (const mesh of actor.faceMeshes) {
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      for (const name of MANAGED_VROID_MORPHS) {
        const idx = dict[name];
        if (idx !== undefined) {
          const target = recipe[name] || 0;
          inf[idx] = THREE.MathUtils.damp(inf[idx], target, 10, dt);
        }
      }
    }
  }

  function applyGlbOverlay(actor, dt) {
    const map = {
      angry: 'Angry',
      surprised: 'Surprised',
      sad: 'Sad',
    };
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

  function update(dt, elapsed, { cameraPos, speakerId, vowels }) {
    const safeDt = Math.min(0.05, Math.max(0.0001, dt));
    for (const actor of actors.values()) {
      if (!actor.visible) continue;

      // Smooth stage slot placement
      actor.holder.position.x = THREE.MathUtils.damp(actor.holder.position.x, actor.targetPos.x, 8, safeDt);
      actor.holder.position.z = THREE.MathUtils.damp(actor.holder.position.z, actor.targetPos.z, 8, safeDt);
      actor.holder.rotation.y = THREE.MathUtils.damp(actor.holder.rotation.y, actor.targetRotY, 8, safeDt);

      // Undo previous frame's procedural bone overlays before mixer.update(dt)
      // so bones without active tracks can never accumulate rotation.
      if (actor.kind === 'vrm' && actor.vrm) {
        const head = actor.vrm.humanoid?.getNormalizedBoneNode('head');
        if (head && actor.lastHeadOverlayQ) {
          tmpQuat.copy(actor.lastHeadOverlayQ).invert();
          head.quaternion.multiply(tmpQuat);
        }
        const chest = actor.vrm.humanoid?.getNormalizedBoneNode('upperChest') || actor.vrm.humanoid?.getNormalizedBoneNode('chest');
        if (chest && actor.lastChestOverlayQ) {
          tmpQuat.copy(actor.lastChestOverlayQ).invert();
          chest.quaternion.multiply(tmpQuat);
        }
      }

      // Step 1: Base AnimationMixer update
      actor.mixer.update(safeDt);

      // Step 2: Procedural overlay strictly AFTER mixer.update(dt)
      if (actor.kind === 'vrm' && actor.vrm) {
        applyVrmOverlay(actor, safeDt, elapsed, cameraPos, speakerId, vowels);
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
    // threejs-animation required cleanup order
    actor.mixer.stopAllAction();
    actor.mixer.uncacheRoot(actor.root);
    scene.remove(actor.holder);
    if (actor.vrm) {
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
