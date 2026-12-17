/**
 * Deterministic Stage Slot + Cinematic Shot Grammar Compiler (v2).
 * Zero Three.js dependencies — pure math usable in both browser and Node.js.
 *
 * Cinematography upgrades:
 * - Enforces the 180-degree line of action (camera stays on +Z hemisphere so
 *   screen-left / screen-right geography never flips across cuts).
 * - Dynamic eyeline & focus framing: CU / ECU / OTS / LOW / HIGH compute framing
 *   directly from the focused actor (`focusActorId` -> `dialogue.actorId` -> actors[0])
 *   and partner slot for authentic Over-the-Shoulder (OTS) angles and reaction cuts.
 * - Organic handheld micro-breathing + deterministic whip-pan / zoom-punch settles.
 */

const DEG2RAD = Math.PI / 180;

export const STAGE_SLOTS = Object.freeze({
  far_left:  Object.freeze({ x: -1.15, y: 0, z: -0.35 }),
  left:      Object.freeze({ x: -0.38, y: 0, z: 0.05 }),
  center:    Object.freeze({ x: 0.0,   y: 0, z: 0.0 }),
  right:     Object.freeze({ x: 0.44,  y: 0, z: -0.04 }),
  far_right: Object.freeze({ x: 1.15,  y: 0, z: -0.35 }),
  bg_center: Object.freeze({ x: 0.0,   y: 0, z: -1.52 }),
});

export const SHOT_GRAMMAR = Object.freeze({
  WS:   Object.freeze({ code: 'WS',   label: '와이드 2샷',     fov: 38, dist: 4.10, camY: 1.24, lookX: 0.02,  lookY: 1.04, yawRange: [-6, 4],   dollyDelta: -0.28, sway: 0.008 }),
  MS:   Object.freeze({ code: 'MS',   label: '미디엄 2샷',     fov: 35, dist: 2.95, camY: 1.26, lookX: 0.0,   lookY: 1.18, yawRange: [-4, 6],   dollyDelta: -0.18, sway: 0.010 }),
  CU:   Object.freeze({ code: 'CU',   label: '클로즈업',       fov: 27, dist: 1.72, camY: 1.44, lookX: -0.38, lookY: 1.40, yawRange: [-4, 3],   dollyDelta: -0.12, sway: 0.011 }),
  ECU:  Object.freeze({ code: 'ECU',  label: '극클로즈업',     fov: 22, dist: 1.28, camY: 1.47, lookX: -0.38, lookY: 1.45, yawRange: [-2, 2],   dollyDelta: -0.07, sway: 0.009 }),
  OTS:  Object.freeze({ code: 'OTS',  label: '오버더숄더',     fov: 32, dist: 2.15, camY: 1.40, lookX: -0.18, lookY: 1.34, yawRange: [14, 21],  dollyDelta: -0.12, sway: 0.010 }),
  LOW:  Object.freeze({ code: 'LOW',  label: '로우앵글 엔딩',   fov: 40, dist: 3.25, camY: 0.68, lookX: 0.0,   lookY: 1.28, yawRange: [-6, 6],   dollyDelta: 0.28,  sway: 0.012 }),
  HIGH: Object.freeze({ code: 'HIGH', label: '하이앵글 패닉',   fov: 39, dist: 3.50, camY: 2.25, lookX: 0.0,   lookY: 1.06, yawRange: [-5, 5],   dollyDelta: -0.22, sway: 0.014 }),
});

const FACING_YAW = Object.freeze({
  camera: 0.0,
  left: -0.58,
  right: 0.58,
  away: Math.PI,
});

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeInOutCubic(x) {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(x) {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(x) {
  const t = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function resolveFacingYaw(facing, slotPos, partnerPos) {
  if (facing === 'partner') {
    if (partnerPos) {
      const dx = partnerPos.x - slotPos.x;
      const dz = Math.max(0.25, (partnerPos.z - slotPos.z) + 0.9);
      return Math.max(-0.55, Math.min(0.55, Math.atan2(dx, dz) * 0.72));
    }
    return slotPos.x < 0 ? 0.36 : slotPos.x > 0 ? -0.36 : 0.0;
  }
  if (facing in FACING_YAW) return FACING_YAW[facing];
  return slotPos.x < 0 ? 0.22 : slotPos.x > 0 ? -0.22 : 0.0;
}

/**
 * Compile a single shot into deterministic camera & actor placement specs.
 * @param {object} shot
 */
export function compileShot(shot) {
  const grammar = SHOT_GRAMMAR[shot.shotType] || SHOT_GRAMMAR.WS;
  const cameraMove = shot.cameraMove || 'static';
  const transition = shot.transition || 'cut';
  const duration = Math.max(0.01, shot.duration);

  const rawActors = shot.actors || [];
  const actors = rawActors.map((entry, idx) => {
    const slotPos = STAGE_SLOTS[entry.slot] || STAGE_SLOTS.center;
    const partnerEntry = rawActors.find((other, j) => j !== idx);
    const partnerPos = partnerEntry ? (STAGE_SLOTS[partnerEntry.slot] || STAGE_SLOTS.center) : null;
    return {
      actorId: entry.actorId,
      slot: entry.slot,
      position: [slotPos.x, 0, slotPos.z], // Invariant: always grounded at Y = 0
      rotationY: resolveFacingYaw(entry.facing || 'camera', slotPos, partnerPos),
      facing: entry.facing || 'camera',
      partnerPosition: partnerPos ? [partnerPos.x, 1.38, partnerPos.z] : null,
      motionClip: entry.motionClip || 'idle',
      expression: entry.expression || 'neutral',
      overlay: {
        lookAt: true,
        lipsync: true,
        autoBlink: true,
        breathing: true,
        ...(entry.overlay || {}),
      },
    };
  });

  // Determine focus actor & partner for 180-degree eyeline-consistent framing
  const focusId = shot.focusActorId || shot.dialogue?.actorId || null;
  const focusActor = (focusId && actors.find((a) => a.actorId === focusId)) || actors[0] || null;
  const partnerActor = focusActor ? actors.find((a) => a.actorId !== focusActor.actorId) || null : null;

  let lookX = grammar.lookX;
  let lookY = grammar.lookY;
  let camY = grammar.camY;
  let yawRange = [...grammar.yawRange];

  if (actors.length > 0) {
    if (shot.shotType === 'CU' || shot.shotType === 'ECU') {
      // Lock cleanly onto the focused actor (speaker or reaction target) with slight rule-of-thirds lead room
      lookX = focusActor.position[0];
      const leadYaw = focusActor.rotationY > 0.12 ? -6 : focusActor.rotationY < -0.12 ? 6 : 0;
      yawRange = [grammar.yawRange[0] + leadYaw, grammar.yawRange[1] + leadYaw];
      // RobotExpressive is slightly shorter than VRM hero -> adjust eye-line height cleanly
      if (focusActor.actorId === 'bot') {
        lookY = 1.18;
        camY = 1.22;
      }
    } else if (shot.shotType === 'OTS' && focusActor) {
      // Position camera over the partner's shoulder on the +Z side (respecting 180-degree rule)
      lookX = focusActor.position[0];
      if (partnerActor) {
        const dirSign = partnerActor.position[0] >= focusActor.position[0] ? 1 : -1;
        yawRange = [dirSign * 16, dirSign * 22];
      }
      if (focusActor.actorId === 'bot') {
        lookY = 1.16;
        camY = 1.24;
      }
    } else if (shot.shotType === 'WS' || shot.shotType === 'MS') {
      // Center dynamically on the midpoint of active actors
      const avgX = actors.reduce((acc, a) => acc + a.position[0], 0) / actors.length;
      lookX = avgX;
    } else if (shot.shotType === 'LOW' || shot.shotType === 'HIGH') {
      lookX = focusActor ? focusActor.position[0] * 0.55 : grammar.lookX;
    }
  }

  return {
    id: shot.id,
    start: shot.start,
    end: shot.start + duration,
    duration,
    storyboardId: shot.storyboardId || null,
    focusActorId: focusActor ? focusActor.actorId : null,
    shotType: grammar.code,
    label: grammar.label,
    cameraMove,
    transition,
    visibleLayers: [...(shot.visibleLayers || [])],
    visibleProps: [...(shot.visibleProps || [])],
    actors,
    dialogue: shot.dialogue || null,
    sfx: (shot.sfx || []).map((s) => ({
      audioId: s.audioId,
      absTime: shot.start + s.at,
      at: s.at,
      volume: s.volume ?? 0.8,
    })),
    camera: {
      fov: grammar.fov,
      dist: grammar.dist,
      camY,
      lookX,
      lookY,
      yawRange,
      dollyDelta: grammar.dollyDelta,
      sway: grammar.sway ?? 0.008,
    },
  };
}

/**
 * Evaluate deterministic camera transform for a compiled shot at local time `localT`.
 * Zero randomness — identical inputs always yield bit-identical outputs.
 * Includes organic handheld micro-drift and whip-pan / impact transition settle.
 * @param {object} compiledShot
 * @param {number} localT
 * @returns {{ pos: [number, number, number], lookAt: [number, number, number], fov: number, roll: number, fadeAlpha: number }}
 */
export function evaluateCameraAt(compiledShot, localT) {
  const c = compiledShot.camera;
  const u = clamp01(localT / Math.max(0.001, compiledShot.duration));
  const easeU = easeInOutCubic(u);
  const move = compiledShot.cameraMove;

  let yawDeg = lerp(c.yawRange[0], c.yawRange[1], easeU);
  let dist = c.dist + c.dollyDelta * easeU;
  let fov = c.fov;
  let shakeX = 0;
  let shakeY = 0;
  let roll = 0;
  let fadeAlpha = 0;

  if (move === 'static') {
    yawDeg = (c.yawRange[0] + c.yawRange[1]) * 0.5;
    dist = c.dist;
  } else if (move === 'push_in') {
    dist = c.dist - Math.abs(c.dollyDelta || 0.24) * easeU;
  } else if (move === 'pull_out') {
    dist = c.dist + Math.abs(c.dollyDelta || 0.30) * easeU;
  } else if (move === 'zoom_punch') {
    const punch = easeOutBack(Math.min(1, localT / 0.24));
    fov = lerp(c.fov + 8.5, c.fov, punch);
    if (localT < 0.28) {
      const amp = (1 - localT / 0.28) * 0.032;
      shakeX = Math.sin(localT * 78) * amp;
      shakeY = shakeX * 0.5;
      roll = -0.02 + shakeX * 0.28;
    }
  } else if (move === 'pan_lr') {
    yawDeg = lerp(-10, 10, easeU);
  } else if (move === 'orbit') {
    yawDeg = lerp(-14, 14, easeU);
  } else if (move === 'shake') {
    const amp = 0.03 * Math.exp(-localT * 1.6);
    shakeX = Math.sin(localT * 58) * amp;
    shakeY = Math.cos(localT * 47) * amp * 0.7;
    roll = Math.sin(localT * 39) * amp * 0.45;
  }

  // Shorts transition polish (whip-pan settle / dip-fade)
  if (compiledShot.transition === 'whip' && localT < 0.16) {
    const w = 1 - easeOutCubic(localT / 0.16);
    yawDeg += w * 18;
    roll += w * 0.035;
  } else if (compiledShot.transition === 'fade' && localT < 0.22) {
    fadeAlpha = 1 - easeOutCubic(localT / 0.22);
  }

  // Organic handheld micro-breathing (deterministic multi-sine, zero randomness)
  const sway = c.sway || 0.008;
  const breathX = Math.sin(localT * 1.7 + 0.4) * sway + Math.cos(localT * 0.85) * sway * 0.5;
  const breathY = Math.sin(localT * 2.1) * sway * 0.75;

  const yaw = yawDeg * DEG2RAD;
  return {
    pos: [c.lookX + Math.sin(yaw) * dist + shakeX + breathX, c.camY + shakeY + breathY, Math.cos(yaw) * dist],
    lookAt: [c.lookX + breathX * 0.25, c.lookY + breathY * 0.25, 0.02],
    fov,
    roll,
    fadeAlpha,
  };
}

/**
 * Compile a validated StoryManifest v1 into a sorted deterministic timeline.
 * @param {object} manifest
 */
export function compileStoryTimeline(manifest) {
  const compiledShots = [...(manifest.shots || [])]
    .sort((a, b) => a.start - b.start)
    .map(compileShot);

  return {
    schemaVersion: manifest.schemaVersion,
    meta: { ...manifest.meta },
    totalDuration: manifest.meta.totalDuration,
    compiledShots,
  };
}
