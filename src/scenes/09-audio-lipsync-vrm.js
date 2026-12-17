import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const DEFAULT_AUDIO_URL = './assets/audio/lipsync-demo-ko.mp3';

export default {
  id: 'audio-lipsync-vrm',
  title: '09. 음성 실시간 립싱크 (VRM 1.0)',
  subtitle: 'Web Audio FFT 포먼트 분석으로 한국어 데모 음성·내 오디오·마이크에 맞춰 5모음(아·이·우·에·오) 실시간 립싱크',
  duration: 12.7,
  tags: ['lipsync', 'web-audio', 'vrm-1.0', 'voice'],
  accent: '#ec4899',

  create({ THREE, width, height, onStatus, onAudioStatus, onAudioPlayState }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#dfe4ec');

    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 60);
    camera.position.set(0, 1.44, 1.38);
    camera.lookAt(0, 1.41, 0);
    scene.add(camera);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // Clean, even portrait studio lighting (clear mouth & expression visibility)
    scene.add(new THREE.HemisphereLight('#ffffff', '#c5cedb', 1.35));
    const keyLight = new THREE.DirectionalLight('#ffffff', 0.95);
    keyLight.position.set(1.5, 2.5, 2.8);
    scene.add(keyLight);

    // Subtle minimal studio backdrop geometry
    const floor = new THREE.Mesh(
      track(new THREE.PlaneGeometry(16, 16)),
      track(new THREE.MeshLambertMaterial({ color: '#cfd6e2' }))
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const grid = new THREE.GridHelper(12, 12, '#94a3b8', '#cbd5e1');
    grid.position.y = 0.002;
    scene.add(grid);

    // ------------------------------------------------------------------
    // 1. Live 5-Vowel + Waveform HUD Overlay (Attached to Camera Bottom)
    // ------------------------------------------------------------------
    const hudCanvas = document.createElement('canvas');
    hudCanvas.width = 640;
    hudCanvas.height = 170;
    const hctx = hudCanvas.getContext('2d');
    const hudTex = track(new THREE.CanvasTexture(hudCanvas));
    hudTex.colorSpace = THREE.SRGBColorSpace;

    const hudMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.0, 0.265)),
      track(new THREE.MeshBasicMaterial({
        map: hudTex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }))
    );
    hudMesh.renderOrder = 30;
    camera.add(hudMesh);

    function layoutHud() {
      const dist = 1.2;
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * dist;
      const halfW = halfH * camera.aspect;
      const scale = (halfW * 1.84) / 1.0;
      hudMesh.scale.setScalar(scale);
      hudMesh.position.set(0, -halfH * 0.72, -dist);
    }
    layoutHud();

    const VOWEL_META = [
      { key: 'aa', label: '아 (aa)', color: '#f43f5e' },
      { key: 'ih', label: '이 (ih)', color: '#38bdf8' },
      { key: 'ou', label: '우 (ou)', color: '#a855f7' },
      { key: 'ee', label: '에 (ee)', color: '#10b981' },
      { key: 'oh', label: '오 (oh)', color: '#f59e0b' },
    ];

    function drawVowelHud(weights, rms, activeLabel) {
      const w = hudCanvas.width;
      const h = hudCanvas.height;
      hctx.clearRect(0, 0, w, h);

      hctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      hctx.beginPath();
      hctx.roundRect(8, 8, w - 16, h - 16, 18);
      hctx.fill();

      // Header status + RMS energy bar
      hctx.fillStyle = '#e2e8f0';
      hctx.font = '700 22px "Pretendard", sans-serif';
      hctx.textAlign = 'left';
      hctx.textBaseline = 'middle';
      hctx.fillText(activeLabel, 26, 36);

      // Volume indicator pill
      hctx.fillStyle = 'rgba(255,255,255,0.12)';
      hctx.beginPath();
      hctx.roundRect(w - 170, 26, 140, 18, 9);
      hctx.fill();
      hctx.fillStyle = rms > 0.04 ? '#ec4899' : '#64748b';
      hctx.beginPath();
      hctx.roundRect(w - 170, 26, Math.max(8, Math.min(140, rms * 420)), 18, 9);
      hctx.fill();

      // 5 Vowel bars
      const colW = (w - 56) / 5;
      VOWEL_META.forEach((v, i) => {
        const val = Math.max(0, Math.min(1, weights[v.key] || 0));
        const x = 28 + i * colW;
        const barMaxH = 68;
        const barH = Math.max(4, val * barMaxH);

        // Background track
        hctx.fillStyle = 'rgba(255,255,255,0.08)';
        hctx.beginPath();
        hctx.roundRect(x + 12, 60, colW - 24, barMaxH, 8);
        hctx.fill();

        // Active fill
        hctx.fillStyle = v.color;
        hctx.beginPath();
        hctx.roundRect(x + 12, 60 + (barMaxH - barH), colW - 24, barH, 8);
        hctx.fill();

        // Label
        hctx.fillStyle = val > 0.25 ? '#ffffff' : '#94a3b8';
        hctx.font = '700 19px "Pretendard", sans-serif';
        hctx.textAlign = 'center';
        hctx.fillText(v.label, x + colW * 0.5, 145);
      });

      hudTex.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    // 2. Web Audio API FFT Formant Analyzer (Audio File + Live Mic)
    // ------------------------------------------------------------------
    let audioCtx = null;
    let analyser = null;
    let mediaElSource = null;
    let micStream = null;
    let micSource = null;
    let freqData = null;
    let timeData = null;
    let isMicMode = false;
    let currentSourceLabel = '데모 한국어 음성 (재생 버튼 클릭)';

    const audioEl = new Audio();
    audioEl.crossOrigin = 'anonymous';
    audioEl.loop = true;
    audioEl.preload = 'auto';
    audioEl.src = DEFAULT_AUDIO_URL;

    function ensureAudioGraph() {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctx();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.45;
        freqData = new Uint8Array(analyser.frequencyBinCount);
        timeData = new Uint8Array(analyser.fftSize);
      }
      if (!mediaElSource) {
        mediaElSource = audioCtx.createMediaElementSource(audioEl);
        mediaElSource.connect(analyser);
        analyser.connect(audioCtx.destination);
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
    }

    function stopMic() {
      if (micSource) {
        try { micSource.disconnect(); } catch {}
        micSource = null;
      }
      if (micStream) {
        micStream.getTracks().forEach((tr) => tr.stop());
        micStream = null;
      }
      isMicMode = false;
    }

    async function toggleAudioPlay() {
      ensureAudioGraph();
      if (isMicMode) {
        stopMic();
        mediaElSource.connect(analyser);
        analyser.connect(audioCtx.destination);
      }
      if (audioEl.paused) {
        try {
          await audioEl.play();
          currentSourceLabel = '🔊 음성 재생 중 · 실시간 립싱크';
          onAudioStatus?.(currentSourceLabel);
          onAudioPlayState?.(true);
          return true;
        } catch (err) {
          onAudioStatus?.(`재생 오류: ${err.message}`);
          return false;
        }
      } else {
        audioEl.pause();
        currentSourceLabel = '⏸ 일시정지됨 (소리 켜기 클릭)';
        onAudioStatus?.(currentSourceLabel);
        onAudioPlayState?.(false);
        return false;
      }
    }

    function loadCustomAudio(blobUrl, filename) {
      stopMic();
      ensureAudioGraph();
      try { mediaElSource.connect(analyser); } catch {}
      try { analyser.connect(audioCtx.destination); } catch {}
      audioEl.src = blobUrl;
      audioEl.currentTime = 0;
      audioEl.play().then(() => {
        currentSourceLabel = `🔊 ${filename}`;
        onAudioStatus?.(currentSourceLabel);
        onAudioPlayState?.(true);
      }).catch(() => {
        currentSourceLabel = `로드 완료: ${filename} (재생 클릭)`;
        onAudioStatus?.(currentSourceLabel);
        onAudioPlayState?.(false);
      });
    }

    function resetSampleAudio() {
      loadCustomAudio(DEFAULT_AUDIO_URL, '한국어 데모 음성 (12.7s)');
    }

    async function toggleMic() {
      if (isMicMode) {
        stopMic();
        ensureAudioGraph();
        try { mediaElSource.connect(analyser); } catch {}
        try { analyser.connect(audioCtx.destination); } catch {}
        currentSourceLabel = '데모 음성 모드 (재생 클릭)';
        onAudioStatus?.(currentSourceLabel);
        onAudioPlayState?.(false);
        return false;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        onAudioStatus?.('이 브라우저는 마이크 입력을 지원하지 않습니다.');
        return false;
      }
      try {
        audioEl.pause();
        ensureAudioGraph();
        // Disconnect destination during mic mode to avoid speaker feedback!
        try { analyser.disconnect(audioCtx.destination); } catch {}
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        micSource = audioCtx.createMediaStreamSource(micStream);
        micSource.connect(analyser);
        isMicMode = true;
        currentSourceLabel = '🎙️ 실시간 마이크 립싱크 중';
        onAudioStatus?.(currentSourceLabel);
        onAudioPlayState?.(true);
        return true;
      } catch (err) {
        onAudioStatus?.(`마이크 권한 오류: ${err.message}`);
        return false;
      }
    }

    // Spectral formant estimator -> maps voice frequency bands to VRM 5 vowels
    const smoothedVowels = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
    let smoothedRms = 0;

    function analyzeSpeech(dt) {
      if (!analyser || !freqData || !timeData || (!isMicMode && audioEl.paused)) {
        const decay = Math.max(0, 1 - dt * 16);
        for (const k of Object.keys(smoothedVowels)) smoothedVowels[k] *= decay;
        smoothedRms *= decay;
        return;
      }

      analyser.getByteTimeDomainData(timeData);
      analyser.getByteFrequencyData(freqData);

      // Compute RMS loudness
      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const v = (timeData[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / timeData.length);
      smoothedRms += (rms - smoothedRms) * Math.min(1, dt * 18);

      // Helper: average energy in Hz range
      const binHz = audioCtx.sampleRate / analyser.fftSize;
      const bandAvg = (fMin, fMax) => {
        const i0 = Math.max(1, Math.floor(fMin / binHz));
        const i1 = Math.min(freqData.length - 1, Math.ceil(fMax / binHz));
        let acc = 0;
        let cnt = 0;
        for (let i = i0; i <= i1; i++) {
          acc += freqData[i] / 255;
          cnt++;
        }
        return cnt > 0 ? acc / cnt : 0;
      };

      // Formant-inspired energy bands for Korean/Japanese vowels:
      // Low (180-450Hz: 우/오), Mid-Low (450-1000Hz: 아/오), Mid-High (1000-2200Hz: 에/아), High (2200-4200Hz: 이/에)
      const eLow = bandAvg(180, 480);
      const eMidLow = bandAvg(480, 1050);
      const eMidHigh = bandAvg(1050, 2200);
      const eHigh = bandAvg(2200, 4200);

      const gate = Math.max(0, Math.min(1, (rms - 0.015) * 9.5));

      let rawAa = eMidLow * 1.35 + eMidHigh * 0.4 - eLow * 0.25;
      let rawOh = eLow * 0.85 + eMidLow * 0.85 - eHigh * 0.55;
      let rawOu = eLow * 1.35 - eMidHigh * 0.45 - eHigh * 0.45;
      let rawEe = eMidHigh * 1.15 + eHigh * 0.6 - eLow * 0.4;
      let rawIh = eHigh * 1.5 + eMidHigh * 0.35 - eMidLow * 0.55;

      const targets = {
        aa: Math.max(0, rawAa),
        ih: Math.max(0, rawIh),
        ou: Math.max(0, rawOu),
        ee: Math.max(0, rawEe),
        oh: Math.max(0, rawOh),
      };

      // Normalize dominant vowel so mouth opening is crisp and articulate (not muddy!)
      const maxVal = Math.max(0.001, ...Object.values(targets));
      const lerpAlpha = Math.min(1, dt * 22);
      for (const k of Object.keys(smoothedVowels)) {
        // Sharpen contrast between dominant vowel and secondary vowels
        const norm = Math.pow(targets[k] / maxVal, 1.8) * gate;
        smoothedVowels[k] += (norm - smoothedVowels[k]) * lerpAlpha;
      }
    }

    // ------------------------------------------------------------------
    // 3. VRM 1.0 Character Loader (+ Custom .vrm Swap)
    // ------------------------------------------------------------------
    let activeVrm = null;
    let isDisposed = false;
    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0, 1.44, 1.8);
    scene.add(lookAtTarget);

    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    function loadVrmFromUrl(url, label = 'VRM 1.0 기본 캐릭터') {
      onStatus?.(`VRM 로딩 중: ${label}...`);
      loader.load(
        url,
        (gltf) => {
          if (isDisposed) return;
          const vrm = gltf.userData.vrm;
          if (!vrm) return;

          if (activeVrm) {
            scene.remove(activeVrm.scene);
            VRMUtils.deepDispose(activeVrm.scene);
          }

          VRMUtils.removeUnnecessaryVertices(gltf.scene);
          VRMUtils.combineSkeletons(gltf.scene);
          VRMUtils.combineMorphs(vrm);
          VRMUtils.rotateVRM0(vrm);

          vrm.scene.traverse((obj) => {
            obj.frustumCulled = false;
          });
          if (vrm.lookAt) vrm.lookAt.target = lookAtTarget;

          scene.add(vrm.scene);
          activeVrm = vrm;
          onStatus?.(`VRM 준비 완료: ${label}`);
        },
        undefined,
        (err) => {
          console.error(err);
          onStatus?.(`VRM 로드 실패: ${err.message || err}`);
        }
      );
    }

    loadVrmFromUrl('./assets/models/vrm-hero.vrm', 'VRM1_Constraint_Twist_Sample.vrm');

    function setBone(name, rx = 0, ry = 0, rz = 0) {
      const b = activeVrm?.humanoid?.getNormalizedBoneNode(name);
      if (b) b.rotation.set(rx, ry, rz);
    }

    // Initial HUD paint
    drawVowelHud(smoothedVowels, 0, currentSourceLabel);

    return {
      scene,
      camera,
      supportsAudioLipsync: true,
      loadCustomVrm(blobUrl, filename) {
        loadVrmFromUrl(blobUrl, filename);
      },
      toggleAudioPlay,
      loadCustomAudio,
      resetSampleAudio,
      toggleMic,
      syncPlayback(isPlaying, elapsed) {
        if (isMicMode) return;
        if (typeof elapsed === 'number' && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          audioEl.currentTime = elapsed % audioEl.duration;
        }
        if (!isPlaying && !audioEl.paused) {
          audioEl.pause();
          onAudioPlayState?.(false);
        }
      },
      update(t, dt) {
        analyzeSpeech(dt);
        drawVowelHud(smoothedVowels, smoothedRms, currentSourceLabel);

        // Subtle handheld portrait camera breathing
        camera.position.x = Math.sin(t * 0.7) * 0.03;
        camera.position.y = 1.44 + Math.cos(t * 0.9) * 0.012;
        camera.lookAt(0, 1.41, 0);

        if (!activeVrm) return;

        // Natural relaxed idle posture + speech-energy head nod & emphasis!
        const speakBoost = Math.min(1, smoothedRms * 5.5);
        setBone('spine', Math.sin(t * 1.4) * 0.02, Math.sin(t * 0.8) * 0.03, 0);
        setBone(
          'head',
          -0.02 + Math.sin(t * 7.5) * 0.045 * speakBoost,
          Math.sin(t * 1.1) * 0.06,
          Math.sin(t * 2.2) * 0.05 + Math.cos(t * 5.2) * 0.035 * speakBoost
        );
        setBone('leftUpperArm', -0.08, 0, -1.2);
        setBone('rightUpperArm', -0.08, 0, 1.2);
        setBone('leftLowerArm', 0, 0.25 + speakBoost * 0.12, 0);
        setBone('rightLowerArm', 0, -0.25 - speakBoost * 0.12, 0);

        // Apply 5 vowel lip-sync blendshapes + lively auto-blink + slight happy emphasis
        const em = activeVrm.expressionManager;
        if (em) {
          em.setValue('aa', smoothedVowels.aa);
          em.setValue('ih', smoothedVowels.ih);
          em.setValue('ou', smoothedVowels.ou);
          em.setValue('ee', smoothedVowels.ee);
          em.setValue('oh', smoothedVowels.oh);

          const blinkPhase = t % 3.2;
          const blink = blinkPhase > 3.06 ? Math.sin(((blinkPhase - 3.06) / 0.14) * Math.PI) : 0;
          em.setValue('blink', blink);
          em.setValue('happy', 0.18 + speakBoost * 0.22);
        }

        activeVrm.update(dt);
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        layoutHud();
      },
      dispose() {
        isDisposed = true;
        stopMic();
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
        if (audioCtx && audioCtx.state !== 'closed') {
          audioCtx.close().catch(() => {});
        }
        if (activeVrm) {
          scene.remove(activeVrm.scene);
          VRMUtils.deepDispose(activeVrm.scene);
          activeVrm = null;
        }
        disposables.forEach((d) => d.dispose?.());
      },
    };
  },
};
