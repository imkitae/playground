import assert from 'node:assert/strict';
import { validateStoryManifest } from '../src/pipeline/story-schema.js';
import {
  STAGE_SLOTS,
  SHOT_GRAMMAR,
  compileStoryTimeline,
  evaluateCameraAt,
} from '../src/pipeline/shot-compiler.js';

function makeValidManifest() {
  return {
    schemaVersion: '1.0',
    meta: {
      id: 'demo-01',
      title: '옥상 다이어트 결심',
      aspect: '9:16',
      fps: 60,
      totalDuration: 6.0,
      mood: 'golden_hour',
    },
    assets: {
      actors: [
        { id: 'hero', kind: 'vrm', src: 'assets/models/vrm-hero.vrm', scale: 1.0 },
        { id: 'bot', kind: 'glb', src: 'assets/models/RobotExpressive.glb', scale: 1.0 },
      ],
      layers: [
        { id: 'sky_bg', kind: 'sky_cylinder', src: 'assets/poc/poc-sky-horizon.webp' },
      ],
      props: [
        { id: 'vending', kind: 'billboard', src: 'assets/poc/poc-prop-vending.webp' },
      ],
      storyboards: [
        { id: 'sb_01', src: 'assets/poc/poc5-sb-cut1.webp' },
      ],
      audio: [
        { id: 'line_01', src: 'assets/poc/poc3-diet-ko.mp3' },
        { id: 'sfx_pop', src: 'assets/audio/sfx/pop.mp3' },
      ],
    },
    shots: [
      {
        id: 'shot_01',
        start: 0.0,
        duration: 3.0,
        storyboardId: 'sb_01',
        shotType: 'WS',
        cameraMove: 'push_in',
        transition: 'cut',
        visibleLayers: ['sky_bg'],
        visibleProps: ['vending'],
        actors: [
          { actorId: 'hero', slot: 'left', facing: 'partner', motionClip: 'idle', expression: 'happy' },
          { actorId: 'bot', slot: 'right', facing: 'partner', motionClip: 'Wave', expression: 'neutral' },
        ],
        dialogue: {
          actorId: 'hero',
          audioId: 'line_01',
          text: '오늘부터 진짜 다이어트야!',
          highlight: ['다이어트'],
        },
        sfx: [{ audioId: 'sfx_pop', at: 0.25, volume: 0.75 }],
      },
      {
        id: 'shot_02',
        start: 3.0,
        duration: 3.0,
        shotType: 'CU',
        cameraMove: 'zoom_punch',
        transition: 'whip',
        actors: [
          { actorId: 'hero', slot: 'left', facing: 'camera', motionClip: 'talk_shock', expression: 'surprised' },
        ],
      },
    ],
  };
}

// 1. Valid manifest passes
{
  const m = makeValidManifest();
  const res = validateStoryManifest(m);
  assert.equal(res.ok, true, `expected valid manifest, got errors: ${JSON.stringify(res.errors)}`);
}

// 2. Negative schema cases
{
  const badVer = makeValidManifest();
  badVer.schemaVersion = '2.0';
  assert.equal(validateStoryManifest(badVer).ok, false);

  const negDur = makeValidManifest();
  negDur.shots[0].duration = -1;
  assert.equal(validateStoryManifest(negDur).ok, false);

  const overflow = makeValidManifest();
  overflow.shots[1].duration = 5.0;
  assert.equal(validateStoryManifest(overflow).ok, false);

  const missingActor = makeValidManifest();
  missingActor.shots[0].actors[0].actorId = 'ghost';
  assert.equal(validateStoryManifest(missingActor).ok, false);

  const badEnum = makeValidManifest();
  badEnum.shots[0].shotType = 'MEGA_ULTRA';
  assert.equal(validateStoryManifest(badEnum).ok, false);

  const tmpRef = makeValidManifest();
  tmpRef.assets.layers[0].src = '.tmp/secret/sky.webp';
  assert.equal(validateStoryManifest(tmpRef).ok, false);

  const dupShot = makeValidManifest();
  dupShot.shots[1].id = 'shot_01';
  assert.equal(validateStoryManifest(dupShot).ok, false);
}

// 3. Stage slots strictly grounded at Y = 0
for (const [name, pos] of Object.entries(STAGE_SLOTS)) {
  assert.equal(pos.y, 0, `STAGE_SLOTS.${name} must sit on Y=0`);
}

// 4. Compiler determinism & CU auto-focus
{
  const m = makeValidManifest();
  const t1 = compileStoryTimeline(m);
  const t2 = compileStoryTimeline(m);
  assert.deepEqual(t1, t2, 'compileStoryTimeline must be strictly deterministic');

  const cuShot = t1.compiledShots[1];
  assert.equal(cuShot.shotType, 'CU');
  assert.equal(cuShot.camera.lookX, STAGE_SLOTS.left.x, 'CU should auto-focus hero X');
  assert.equal(cuShot.actors[0].position[1], 0, 'actor Y must remain 0');

  const camA = evaluateCameraAt(cuShot, 0.12);
  const camB = evaluateCameraAt(cuShot, 0.12);
  assert.deepEqual(camA, camB, 'evaluateCameraAt must be bit-deterministic');
  assert.ok(camA.fov >= SHOT_GRAMMAR.CU.fov - 5 && camA.fov <= SHOT_GRAMMAR.CU.fov + 12);
}

console.log('story-pipeline tests: ALL PASSED');
