/**
 * Post-Processing Pipeline (`three@0.186.1` verified).
 *
 * Follows `threejs-postprocessing` best practices:
 * - MSAA HalfFloatType WebGLRenderTarget (`samples: 4`) passed to EffectComposer.
 * - Pass chain: RenderPass -> UnrealBloomPass -> ShaderPass(VignetteShader) -> OutputPass.
 * - OutputPass handles toneMapping + SRGBColorSpace conversion once at the end.
 * - Resize calls ONLY `composer.setSize(w, h)` (never manual pass resizing).
 * - Never calls `renderer.render()` after `composer.render()`.
 * - Clean disposal of renderTarget, composer, and every pass.
 */

import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';

const MOOD_POSTFX = Object.freeze({
  golden_hour: { bloomStrength: 0.22, bloomRadius: 0.45, bloomThreshold: 0.88, vignetteDarkness: 0.95, vignetteOffset: 1.05 },
  daylight:    { bloomStrength: 0.14, bloomRadius: 0.35, bloomThreshold: 0.92, vignetteDarkness: 0.82, vignetteOffset: 1.08 },
  sunset:      { bloomStrength: 0.28, bloomRadius: 0.50, bloomThreshold: 0.84, vignetteDarkness: 1.05, vignetteOffset: 1.02 },
  night_neon:  { bloomStrength: 0.42, bloomRadius: 0.55, bloomThreshold: 0.72, vignetteDarkness: 1.25, vignetteOffset: 0.98 },
  studio:      { bloomStrength: 0.12, bloomRadius: 0.30, bloomThreshold: 0.92, vignetteDarkness: 0.88, vignetteOffset: 1.05 },
});

/**
 * Create an EffectComposer post-processing pipeline with MSAA + Bloom + Vignette + OutputPass.
 * @param {{ THREE: any, renderer: any, scene: any, camera: any, width: number, height: number }} params
 */
export function createPostFX({ THREE, renderer, scene, camera, width, height }) {
  const safeW = Math.max(1, Math.floor(width || 720));
  const safeH = Math.max(1, Math.floor(height || 1280));

  const renderTarget = new THREE.WebGLRenderTarget(safeW, safeH, {
    type: THREE.HalfFloatType,
    samples: 4,
  });

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(1);
  composer.setSize(safeW, safeH);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(safeW, safeH),
    0.22,
    0.45,
    0.88
  );
  composer.addPass(bloomPass);

  const vignettePass = new ShaderPass(VignetteShader);
  vignettePass.uniforms.offset.value = 1.05;
  vignettePass.uniforms.darkness.value = 0.95;
  composer.addPass(vignettePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  let enabled = true;

  function applyMood(moodName) {
    const p = MOOD_POSTFX[moodName] || MOOD_POSTFX.golden_hour;
    bloomPass.strength = p.bloomStrength;
    bloomPass.radius = p.bloomRadius;
    bloomPass.threshold = p.bloomThreshold;
    vignettePass.uniforms.darkness.value = p.vignetteDarkness;
    vignettePass.uniforms.offset.value = p.vignetteOffset;
  }

  function setSize(w, h) {
    const nextW = Math.max(1, Math.floor(w || 720));
    const nextH = Math.max(1, Math.floor(h || 1280));
    composer.setSize(nextW, nextH);
  }

  function setEnabled(next) {
    enabled = Boolean(next);
  }

  function render() {
    if (enabled) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  function dispose() {
    try {
      bloomPass.dispose?.();
      vignettePass.dispose?.();
      outputPass.dispose?.();
      renderPass.dispose?.();
      composer.dispose?.();
      renderTarget.dispose?.();
    } catch {
      // Ignore cleanup errors on lost WebGL context
    }
  }

  return {
    applyMood,
    setSize,
    setEnabled,
    isEnabled: () => enabled,
    render,
    dispose,
  };
}
