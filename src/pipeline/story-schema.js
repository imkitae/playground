/**
 * StoryManifest v1 schema constants & validator (Stage 1 / M01).
 * Zero-dependency ES module — works identically in browser and Node.js.
 *
 * Animation architecture (locked at GATE-0):
 * - Base full-body acting: reusable motionClip library (VRMA / Mixamo GLB)
 * - Procedural code overlay: lookAt, 5-vowel lip-sync, decoupled eye/brow
 *   expressions, auto-blink/wink, subtle breathing, camera grammar, captions.
 */

export const STORY_SCHEMA_VERSION = '1.0';

export const VALID_ASPECTS = ['9:16', '16:9', '1:1'];
export const VALID_MOODS = ['golden_hour', 'daylight', 'sunset', 'night_neon', 'studio'];
export const VALID_ACTOR_KINDS = ['vrm', 'glb', 'spine2d'];
export const VALID_LAYER_KINDS = ['layer25d', 'sky_cylinder', 'billboard'];
export const VALID_PROP_KINDS = ['glb', 'billboard', 'primitive'];
export const VALID_SHOT_TYPES = ['WS', 'MS', 'CU', 'ECU', 'OTS', 'LOW', 'HIGH'];
export const VALID_CAMERA_MOVES = ['static', 'push_in', 'pull_out', 'zoom_punch', 'pan_lr', 'orbit', 'shake'];
export const VALID_TRANSITIONS = ['cut', 'whip', 'fade'];
export const VALID_SLOTS = ['far_left', 'left', 'center', 'right', 'far_right', 'bg_center'];
export const VALID_FACINGS = ['camera', 'left', 'right', 'away', 'partner'];
export const VALID_EXPRESSIONS = ['neutral', 'happy', 'angry', 'surprised', 'sad', 'relaxed'];

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function validateSafeAssetSrc(src, label, errors) {
  if (!isNonEmptyString(src)) {
    errors.push(`${label}.src must be a non-empty string`);
    return;
  }
  const norm = src.replace(/\\/g, '/').trim();
  if (norm.includes('..')) {
    errors.push(`${label}.src must not contain parent traversal ('..'): ${src}`);
  }
  if (/(^|\/)\.tmp(\/|$)/.test(norm)) {
    errors.push(`${label}.src must not reference gitignored .tmp/: ${src}`);
  }
}

function indexAssetList(list, sectionName, allowedKinds, errors) {
  const map = new Map();
  if (list === undefined) return map;
  if (!Array.isArray(list)) {
    errors.push(`assets.${sectionName} must be an array`);
    return map;
  }
  list.forEach((item, idx) => {
    const label = `assets.${sectionName}[${idx}]`;
    if (!isPlainObject(item)) {
      errors.push(`${label} must be an object`);
      return;
    }
    if (!isNonEmptyString(item.id)) {
      errors.push(`${label}.id must be a non-empty string`);
      return;
    }
    if (map.has(item.id)) {
      errors.push(`duplicate id '${item.id}' in assets.${sectionName}`);
      return;
    }
    if (allowedKinds && !allowedKinds.includes(item.kind)) {
      errors.push(`${label}.kind '${item.kind}' must be one of: ${allowedKinds.join(', ')}`);
    }
    validateSafeAssetSrc(item.src, label, errors);
    if (item.scale !== undefined && (!isFiniteNumber(item.scale) || item.scale <= 0)) {
      errors.push(`${label}.scale must be a positive finite number`);
    }
    map.set(item.id, item);
  });
  return map;
}

/**
 * Validate a StoryManifest v1 object.
 * @param {unknown} manifest
 * @returns {{ ok: true, manifest: object } | { ok: false, errors: string[] }}
 */
export function validateStoryManifest(manifest) {
  const errors = [];
  if (!isPlainObject(manifest)) {
    return { ok: false, errors: ['manifest must be a plain object'] };
  }

  if (manifest.schemaVersion !== STORY_SCHEMA_VERSION) {
    errors.push(`schemaVersion must be '${STORY_SCHEMA_VERSION}' (got ${JSON.stringify(manifest.schemaVersion)})`);
  }

  // meta
  const meta = manifest.meta;
  let totalDuration = 0;
  if (!isPlainObject(meta)) {
    errors.push('meta must be an object');
  } else {
    if (!isNonEmptyString(meta.id)) errors.push('meta.id must be a non-empty string');
    if (!isNonEmptyString(meta.title)) errors.push('meta.title must be a non-empty string');
    if (!VALID_ASPECTS.includes(meta.aspect)) {
      errors.push(`meta.aspect '${meta.aspect}' must be one of: ${VALID_ASPECTS.join(', ')}`);
    }
    if (!isFiniteNumber(meta.fps) || meta.fps < 1 || meta.fps > 120) {
      errors.push('meta.fps must be a finite number between 1 and 120');
    }
    if (!isFiniteNumber(meta.totalDuration) || meta.totalDuration <= 0) {
      errors.push('meta.totalDuration must be a positive finite number');
    } else {
      totalDuration = meta.totalDuration;
    }
    if (meta.mood !== undefined && !VALID_MOODS.includes(meta.mood)) {
      errors.push(`meta.mood '${meta.mood}' must be one of: ${VALID_MOODS.join(', ')}`);
    }
  }

  // assets
  const assets = manifest.assets;
  let actorIds = new Map();
  let layerIds = new Map();
  let propIds = new Map();
  let storyboardIds = new Map();
  let audioIds = new Map();

  if (!isPlainObject(assets)) {
    errors.push('assets must be an object');
  } else {
    actorIds = indexAssetList(assets.actors, 'actors', VALID_ACTOR_KINDS, errors);
    layerIds = indexAssetList(assets.layers, 'layers', VALID_LAYER_KINDS, errors);
    propIds = indexAssetList(assets.props, 'props', VALID_PROP_KINDS, errors);
    storyboardIds = indexAssetList(assets.storyboards, 'storyboards', null, errors);
    audioIds = indexAssetList(assets.audio, 'audio', null, errors);
  }

  // shots
  const shots = manifest.shots;
  if (!Array.isArray(shots) || shots.length === 0) {
    errors.push('shots must be a non-empty array');
  } else {
    const seenShotIds = new Set();
    shots.forEach((shot, idx) => {
      const label = `shots[${idx}]`;
      if (!isPlainObject(shot)) {
        errors.push(`${label} must be an object`);
        return;
      }
      if (!isNonEmptyString(shot.id)) {
        errors.push(`${label}.id must be a non-empty string`);
      } else if (seenShotIds.has(shot.id)) {
        errors.push(`duplicate shot id '${shot.id}'`);
      } else {
        seenShotIds.add(shot.id);
      }

      if (!isFiniteNumber(shot.start) || shot.start < 0) {
        errors.push(`${label}.start must be a finite number >= 0`);
      }
      if (!isFiniteNumber(shot.duration) || shot.duration <= 0) {
        errors.push(`${label}.duration must be a finite number > 0`);
      }
      if (isFiniteNumber(shot.start) && isFiniteNumber(shot.duration) && totalDuration > 0) {
        if (shot.start + shot.duration > totalDuration + 0.001) {
          errors.push(`${label} exceeds meta.totalDuration (${shot.start + shot.duration} > ${totalDuration})`);
        }
      }

      if (!VALID_SHOT_TYPES.includes(shot.shotType)) {
        errors.push(`${label}.shotType '${shot.shotType}' must be one of: ${VALID_SHOT_TYPES.join(', ')}`);
      }
      if (shot.cameraMove !== undefined && !VALID_CAMERA_MOVES.includes(shot.cameraMove)) {
        errors.push(`${label}.cameraMove '${shot.cameraMove}' must be one of: ${VALID_CAMERA_MOVES.join(', ')}`);
      }
      if (shot.transition !== undefined && !VALID_TRANSITIONS.includes(shot.transition)) {
        errors.push(`${label}.transition '${shot.transition}' must be one of: ${VALID_TRANSITIONS.join(', ')}`);
      }

      if (shot.storyboardId !== undefined && !storyboardIds.has(shot.storyboardId)) {
        errors.push(`${label}.storyboardId '${shot.storyboardId}' not found in assets.storyboards`);
      }
      if (shot.focusActorId !== undefined && !actorIds.has(shot.focusActorId)) {
        errors.push(`${label}.focusActorId '${shot.focusActorId}' not found in assets.actors`);
      }

      if (shot.visibleLayers !== undefined) {
        if (!Array.isArray(shot.visibleLayers)) {
          errors.push(`${label}.visibleLayers must be an array`);
        } else {
          shot.visibleLayers.forEach((lid) => {
            if (!layerIds.has(lid)) {
              errors.push(`${label}.visibleLayers references unknown layer '${lid}'`);
            }
          });
        }
      }

      if (shot.visibleProps !== undefined) {
        if (!Array.isArray(shot.visibleProps)) {
          errors.push(`${label}.visibleProps must be an array`);
        } else {
          shot.visibleProps.forEach((pid) => {
            if (!propIds.has(pid)) {
              errors.push(`${label}.visibleProps references unknown prop '${pid}'`);
            }
          });
        }
      }

      if (shot.actors !== undefined) {
        if (!Array.isArray(shot.actors)) {
          errors.push(`${label}.actors must be an array`);
        } else {
          shot.actors.forEach((entry, aIdx) => {
            const al = `${label}.actors[${aIdx}]`;
            if (!isPlainObject(entry)) {
              errors.push(`${al} must be an object`);
              return;
            }
            if (!actorIds.has(entry.actorId)) {
              errors.push(`${al}.actorId '${entry.actorId}' not found in assets.actors`);
            }
            if (!VALID_SLOTS.includes(entry.slot)) {
              errors.push(`${al}.slot '${entry.slot}' must be one of: ${VALID_SLOTS.join(', ')}`);
            }
            if (entry.facing !== undefined && !VALID_FACINGS.includes(entry.facing)) {
              errors.push(`${al}.facing '${entry.facing}' must be one of: ${VALID_FACINGS.join(', ')}`);
            }
            if (entry.expression !== undefined && !VALID_EXPRESSIONS.includes(entry.expression)) {
              errors.push(`${al}.expression '${entry.expression}' must be one of: ${VALID_EXPRESSIONS.join(', ')}`);
            }
            if (entry.motionClip !== undefined && !isNonEmptyString(entry.motionClip)) {
              errors.push(`${al}.motionClip must be a non-empty string when provided`);
            }
            if (entry.overlay !== undefined && !isPlainObject(entry.overlay)) {
              errors.push(`${al}.overlay must be an object when provided`);
            }
          });
        }
      }

      if (shot.dialogue !== undefined && shot.dialogue !== null) {
        const d = shot.dialogue;
        if (!isPlainObject(d)) {
          errors.push(`${label}.dialogue must be an object`);
        } else {
          if (d.actorId !== undefined && !actorIds.has(d.actorId)) {
            errors.push(`${label}.dialogue.actorId '${d.actorId}' not found in assets.actors`);
          }
          if (d.audioId !== undefined && !audioIds.has(d.audioId)) {
            errors.push(`${label}.dialogue.audioId '${d.audioId}' not found in assets.audio`);
          }
          if (!isNonEmptyString(d.text)) {
            errors.push(`${label}.dialogue.text must be a non-empty string`);
          }
          if (d.highlight !== undefined && (!Array.isArray(d.highlight) || !d.highlight.every(isNonEmptyString))) {
            errors.push(`${label}.dialogue.highlight must be an array of non-empty strings`);
          }
        }
      }

      if (shot.sfx !== undefined) {
        if (!Array.isArray(shot.sfx)) {
          errors.push(`${label}.sfx must be an array`);
        } else {
          shot.sfx.forEach((s, sIdx) => {
            const sl = `${label}.sfx[${sIdx}]`;
            if (!isPlainObject(s)) {
              errors.push(`${sl} must be an object`);
              return;
            }
            if (!audioIds.has(s.audioId)) {
              errors.push(`${sl}.audioId '${s.audioId}' not found in assets.audio`);
            }
            if (!isFiniteNumber(s.at) || s.at < 0 || (isFiniteNumber(shot.duration) && s.at > shot.duration + 0.001)) {
              errors.push(`${sl}.at must be between 0 and shot.duration`);
            }
            if (s.volume !== undefined && (!isFiniteNumber(s.volume) || s.volume < 0 || s.volume > 2)) {
              errors.push(`${sl}.volume must be a finite number between 0 and 2`);
            }
          });
        }
      }
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, manifest };
}
