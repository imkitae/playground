/**
 * Deterministic Stage Slot + Shot Grammar compiler (Stage 1 / M02).
 * Zero Three.js dependencies — pure math usable in both browser and Node.js.
 *
 * Constants promoted directly from POC-5 verified framing (`src/scenes/poc-shorts.js`).
 */

const DEG2RAD = Math.PI / 180;

export const STAGE_SLOTS = Object.freeze({
  far_left:  Object.freeze({ x: -1.15, y: 0, z: -0.35 }),
  left:      Object.freeze({ x: -0.36, y: 0, z: 0.05 }),
  center:    Object.freeze({ x: 0.0,   y: 0, z: 0.0 }),
  right:     Object.freeze({ x: 0.48,  y: 0, z: -0.06 }),
  far_right: Object.freeze({ x: 1.15,  y: 0, z: -0.35 }),
  bg_center: Object.freeze({ x: 0.0,   y: 0, z: -1.52 }),
});

export const SHOT_GRAMMAR = Object.freeze({
  WS:   Object.freeze({ code: 'WS',   label: '와이드 2샷',     fov: 40, dist: 4.35, camY: 1.24, lookX: 0.02,  lookY: 1.02, yawRange: [-9, 3],  dollyDelta: -0.35 }),
  MS:   Object.freeze({ code: 'MS',   label: '미디엄 2샷',     fov: 37, dist: 3.10, camY: 1.22, lookX: -0.02, lookY: 1.15, yawRange: [5, 13],  dollyDelta: -0.22 }),
  CU:   Object.freeze({ code: 'CU',   label: '주인공 클로즈업', fov: 28, dist: 1.85, camY: 1.44, lookX: -0.36, lookY: 1.40, yawRange: [-5, 4],  dollyDelta: -0.15 }),
  ECU:  Object.freeze({ code: 'ECU',  label: '극클로즈업',     fov: 22, dist: 1.35, camY: 1.48, lookX: -0.36, lookY: 1.46, yawRange: [-3, 3],  dollyDelta: -0.08 }),
  OTS:  Object.freeze({ code: 'OTS',  label: '오버더숄더',     fov: 34, dist: 2.35, camY: 1.38, lookX: -0.18, lookY: 1.32, yawRange: [18, 24], dollyDelta: -0.12 }),
  LOW:  Object.freeze({ code: 'LOW',  label: '로우앵글 엔딩',   fov: 42, dist: 3.55, camY: 0.62, lookX: 0.02,  lookY: 1.32, yawRange: [-7, 7],  dollyDelta: 0.35 }),
  HIGH: Object.freeze({ code: 'HIGH', label: '하이앵글 부감',   fov: 40, dist: 3.85, camY: 2.35, lookX: 0.0,   lookY: 1.00, yawRange: [-6, 6],  dollyDelta: -0.20 }),
});

const FACING_YAW = Object.freeze({
  camera: 0.0,
  left: -0.65,
  right: 0.65,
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

function easeOutBack(x) {
  const t = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function resolveFacingYaw(facing, slotPos) {
  if (facing === 'partner') {
    return slotPos.x < 0 ? 0.38 : slotPos.x > 0 ? -0.38 : 0.0;
  }
  if (facing in FACING_YAW) return FACING_YAW[facing];
  // Gentle default inward turn toward camera center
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

  const actors = (shot.actors || []).map((entry) => {
    const slotPos = STAGE_SLOTS[entry.slot] || STAGE_SLOTS.center;
    return {
      actorId: entry.actorId,
      slot: entry.slot,
      position: [slotPos.x, 0, slotPos.z], // Invariant: always grounded at Y = 0
      rotationY: resolveFacingYaw(entry.facing || 'camera', slotPos),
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

  // Auto-focus lookX on the sole actor or speaking actor for CU / ECU shots
  let lookX = grammar.lookX;
  if ((shot.shotType === 'CU' || shot.shotType === 'ECU') && actors.length > 0) {
    const speakerId = shot.dialogue?.actorId;
    const focusActor = (speakerId && actors.find((a) => a.actorId === speakerId)) || actors[0];
    lookX = focusActor.position[0];
  }

  return {
    id: shot.id,
    start: shot.start,
    end: shot.start + duration,
    duration,
    storyboardId: shot.storyboardId || null,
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
      camY: grammar.camY,
      lookX,
      lookY: grammar.lookY,
      yawRange: [...grammar.yawRange],
      dollyDelta: grammar.dollyDelta,
    },
  };
}

/**
 * Evaluate deterministic camera transform for a compiled shot at local time `localT`.
 * Zero randomness — identical inputs always yield bit-identical outputs.
 * @param {object} compiledShot
 * @param {number} localT
 * @returns {{ pos: [number, number, number], lookAt: [number, number, number], fov: number, roll: number }}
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

  if (move === 'static') {
    yawDeg = (c.yawRange[0] + c.yawRange[1]) * 0.5;
    dist = c.dist;
  } else if (move === 'push_in') {
    dist = c.dist - Math.abs(c.dollyDelta || 0.32) * easeU;
  } else if (move === 'pull_out') {
    dist = c.dist + Math.abs(c.dollyDelta || 0.38) * easeU;
  } else if (move === 'zoom_punch') {
    const punch = easeOutBack(Math.min(1, localT / 0.28));
    fov = lerp(c.fov + 7, c.fov, punch);
    if (localT < 0.32) {
      const amp = (1 - localT / 0.32) * 0.03;
      shakeX = Math.sin(localT * 72) * amp;
      shakeY = shakeX * 0.5;
      roll = -0.018 + shakeX * 0.25;
    }
  } else if (move === 'pan_lr') {
    yawDeg = lerp(-12, 12, easeU);
  } else if (move === 'orbit') {
    yawDeg = lerp(-16, 16, easeU);
  } else if (move === 'shake') {
    const amp = 0.028 * Math.exp(-localT * 1.4);
    shakeX = Math.sin(localT * 62) * amp;
    shakeY = Math.cos(localT * 51) * amp * 0.7;
    roll = Math.sin(localT * 43) * amp * 0.5;
  }

  const yaw = yawDeg * DEG2RAD;
  return {
    pos: [c.lookX + Math.sin(yaw) * dist + shakeX, c.camY + shakeY, Math.cos(yaw) * dist],
    lookAt: [c.lookX, c.lookY, 0.02],
    fov,
    roll,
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
