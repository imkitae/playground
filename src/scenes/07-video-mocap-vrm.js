import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const MP_VISION_ESM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.mjs';
const MP_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm';
const MP_POSE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const SAMPLE_VIDEO_URL = './assets/videos/sample-motion.mp4';

// MediaPipe Pose landmark pairs for 2D PiP skeleton drawing
const POSE_EDGES = [
  [11, 12], [11, 23], [12, 24], [23, 24],
  [11, 13], [13, 15], [12, 14], [14, 16],
  [23, 25], [25, 27], [24, 26], [26, 28],
];

export default {
  id: 'video-mocap-vrm',
  title: '07. Video → VRM 모션 캡처',
  subtitle: '샘플 영상(또는 내 MP4·웹캠)의 동작을 MediaPipe로 추적해 VRM 모델에 실시간 리타게팅',
  duration: 8,
  tags: ['mocap', 'mediapipe', 'vrm-1.0', 'video'],
  accent: '#22d3ee',

  create({ THREE, width, height, onStatus, pipVideoEl, pipCanvasEl, onMocapStatus }) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090d1a');
    scene.fog = new THREE.FogExp2('#090d1a', 0.045);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    camera.position.set(0, 1.15, 3.35);
    camera.lookAt(0, 0.98, 0);

    const disposables = [];
    const track = (res) => {
      disposables.push(res);
      return res;
    };

    // Clean Studio Lighting for clear silhouette & motion readability
    scene.add(new THREE.HemisphereLight('#dbeafe', '#1e1b4b', 1.05));
    const keyLight = new THREE.DirectionalLight('#ffffff', 2.0);
    keyLight.position.set(2.2, 3.6, 3.0);
    scene.add(keyLight);

    const rimLeft = new THREE.DirectionalLight('#22d3ee', 1.7);
    rimLeft.position.set(-2.8, 2.0, -2.0);
    scene.add(rimLeft);

    const rimRight = new THREE.DirectionalLight('#f472b6', 1.4);
    rimRight.position.set(2.8, 1.8, -2.0);
    scene.add(rimRight);

    // Minimal studio stage floor + glowing ring
    const floor = new THREE.Mesh(
      track(new THREE.CircleGeometry(8, 48)),
      track(new THREE.MeshStandardMaterial({
        color: '#0e1424',
        roughness: 0.28,
        metalness: 0.6,
      }))
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const ring = new THREE.Mesh(
      track(new THREE.RingGeometry(0.95, 1.02, 48)),
      track(new THREE.MeshBasicMaterial({ color: '#22d3ee', side: THREE.DoubleSide }))
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(ring);

    const grid = new THREE.GridHelper(10, 20, '#1e3a5f', '#142038');
    grid.position.y = 0.002;
    scene.add(grid);

    // ------------------------------------------------------------------
    // 1. VRM 1.0 Character Loader
    // ------------------------------------------------------------------
    let activeVrm = null;
    let isDisposed = false;
    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0, 1.35, 3.0);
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

    // ------------------------------------------------------------------
    // 2. Source Video & MediaPipe PoseLandmarker Setup
    // ------------------------------------------------------------------
    let poseLandmarker = null;
    let webcamStream = null;
    let isWebcam = false;
    let lastVideoTime = -1;
    let lastInferMs = 0;

    const pipCtx = pipCanvasEl ? pipCanvasEl.getContext('2d') : null;

    function stopWebcam() {
      if (webcamStream) {
        webcamStream.getTracks().forEach((tr) => tr.stop());
        webcamStream = null;
      }
      isWebcam = false;
    }

    function setVideoSource(url, label = '샘플 모션 영상 (209KB)') {
      stopWebcam();
      if (!pipVideoEl) return;
      pipVideoEl.srcObject = null;
      pipVideoEl.src = url;
      pipVideoEl.loop = true;
      pipVideoEl.muted = true;
      pipVideoEl.playsInline = true;
      pipVideoEl.play().catch(() => {});
      lastVideoTime = -1;
      onMocapStatus?.(`타겟 영상: ${label}`);
    }

    async function enableWebcam() {
      if (!pipVideoEl || !navigator.mediaDevices?.getUserMedia) {
        onMocapStatus?.('이 브라우저는 웹캠을 지원하지 않습니다.');
        return;
      }
      try {
        stopWebcam();
        webcamStream = await navigator.mediaDevices.getUserMedia({
          video: { width: 480, height: 360, facingMode: 'user' },
          audio: false,
        });
        isWebcam = true;
        pipVideoEl.src = '';
        pipVideoEl.srcObject = webcamStream;
        await pipVideoEl.play();
        lastVideoTime = -1;
        onMocapStatus?.('실시간 웹캠 추적 중');
      } catch (err) {
        onMocapStatus?.(`웹캠 권한 오류: ${err.message}`);
      }
    }

    // Start playing the bundled lightweight sample video immediately
    setVideoSource(SAMPLE_VIDEO_URL, '샘플 운동 영상 (209KB)');

    // Dynamically load MediaPipe Tasks Vision (lazy — only when this scene opens!)
    (async () => {
      try {
        onMocapStatus?.('MediaPipe Pose 모델 로딩 중...');
        const visionMod = await import(MP_VISION_ESM);
        const { FilesetResolver, PoseLandmarker } = visionMod;
        const fileset = await FilesetResolver.forVisionTasks(MP_WASM_URL);
        if (isDisposed) return;

        try {
          poseLandmarker = await PoseLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MP_POSE_MODEL, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: 0.45,
            minPosePresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          });
        } catch {
          // Fallback to CPU delegate if WebGL delegate fails on certain mobile GPUs
          poseLandmarker = await PoseLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MP_POSE_MODEL, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numPoses: 1,
          });
        }

        if (isDisposed) {
          poseLandmarker?.close?.();
          return;
        }
        onMocapStatus?.('실시간 포즈 추적 활성 (MediaPipe Pose)');
      } catch (err) {
        console.error('MediaPipe init failed:', err);
        onMocapStatus?.(`MediaPipe 로드 실패: ${err.message || err}`);
      }
    })();

    // ------------------------------------------------------------------
    // 3. 3D Quaternion Pose Retargeting (MediaPipe World -> VRM 1.0 Bones)
    // ------------------------------------------------------------------
    // Mirroring: person on screen raises screen-right arm -> VRM facing viewer raises viewer-right (character's left) arm!
    function mpToVrmVec(lm) {
      return new THREE.Vector3(
        (lm.x || 0),
        -(lm.y || 0),
        -(lm.z || 0) * 0.55
      );
    }

    function dirBetween(a, b) {
      return mpToVrmVec(b).sub(mpToVrmVec(a)).normalize();
    }

    const REST_UP = new THREE.Vector3(0, 1, 0);
    const REST_DOWN = new THREE.Vector3(0, -1, 0);
    const REST_LEFT = new THREE.Vector3(1, 0, 0);   // VRM +X is character's left arm
    const REST_RIGHT = new THREE.Vector3(-1, 0, 0); // VRM -X is character's right arm

    const tmpQuat = new THREE.Quaternion();
    const tmpInv = new THREE.Quaternion();
    const tmpLocal = new THREE.Quaternion();

    function slerpBone(name, worldQuat, parentWorldQuat, alpha) {
      const bone = activeVrm?.humanoid?.getNormalizedBoneNode(name);
      if (!bone) return;
      if (parentWorldQuat) {
        tmpInv.copy(parentWorldQuat).invert();
        tmpLocal.copy(tmpInv).multiply(worldQuat);
      } else {
        tmpLocal.copy(worldQuat);
      }
      bone.quaternion.slerp(tmpLocal, alpha);
    }

    // Persistent smoothed quaternions & hip position
    const qSpine = new THREE.Quaternion();
    const qHead = new THREE.Quaternion();
    const qLUA = new THREE.Quaternion();
    const qLLA = new THREE.Quaternion();
    const qRUA = new THREE.Quaternion();
    const qRLA = new THREE.Quaternion();
    const qLUL = new THREE.Quaternion();
    const qLLL = new THREE.Quaternion();
    const qRUL = new THREE.Quaternion();
    const qRLL = new THREE.Quaternion();
    const smoothedHipsPos = new THREE.Vector3(0, 0, 0);
    let hasTracking = false;

    function drawPipSkeleton(lms2d) {
      if (!pipCtx || !pipCanvasEl) return;
      const cw = pipCanvasEl.width;
      const ch = pipCanvasEl.height;
      pipCtx.clearRect(0, 0, cw, ch);
      if (!lms2d) return;

      pipCtx.lineWidth = 2.5;
      pipCtx.strokeStyle = '#22d3ee';
      for (const [a, b] of POSE_EDGES) {
        const pa = lms2d[a];
        const pb = lms2d[b];
        if (!pa || !pb || (pa.visibility ?? 1) < 0.35 || (pb.visibility ?? 1) < 0.35) continue;
        pipCtx.beginPath();
        pipCtx.moveTo(pa.x * cw, pa.y * ch);
        pipCtx.lineTo(pb.x * cw, pb.y * ch);
        pipCtx.stroke();
      }

      pipCtx.fillStyle = '#fef08a';
      for (const idx of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
        const p = lms2d[idx];
        if (!p || (p.visibility ?? 1) < 0.35) continue;
        pipCtx.beginPath();
        pipCtx.arc(p.x * cw, p.y * ch, 3.2, 0, Math.PI * 2);
        pipCtx.fill();
      }
    }

    function solvePoseFromLandmarks(wlm, lm2d) {
      // Midpoints for hips & shoulders
      const hipMid = {
        x: (wlm[23].x + wlm[24].x) * 0.5,
        y: (wlm[23].y + wlm[24].y) * 0.5,
        z: (wlm[23].z + wlm[24].z) * 0.5,
      };
      const shMid = {
        x: (wlm[11].x + wlm[12].x) * 0.5,
        y: (wlm[11].y + wlm[12].y) * 0.5,
        z: (wlm[11].z + wlm[12].z) * 0.5,
      };

      // Spine tilt
      const spineDir = dirBetween(hipMid, shMid);
      qSpine.setFromUnitVectors(REST_UP, spineDir);

      // Head orientation from shoulder midpoint to nose
      const headDir = dirBetween(shMid, wlm[0]);
      qHead.setFromUnitVectors(REST_UP, headDir);
      // Damp head tilt so it looks natural
      qHead.slerp(qSpine, 0.55);

      // Mirror left/right so viewer sees natural mirror match with video:
      // Person's right arm (12->14->16, on viewer's left) -> VRM right arm (-X, on viewer's left)
      // Person's left arm (11->13->15, on viewer's right) -> VRM left arm (+X, on viewer's right)
      const leftUpperDir = dirBetween(wlm[11], wlm[13]);
      const leftLowerDir = dirBetween(wlm[13], wlm[15]);
      qLUA.setFromUnitVectors(REST_LEFT, leftUpperDir);
      qLLA.setFromUnitVectors(REST_LEFT, leftLowerDir);

      const rightUpperDir = dirBetween(wlm[12], wlm[14]);
      const rightLowerDir = dirBetween(wlm[14], wlm[16]);
      qRUA.setFromUnitVectors(REST_RIGHT, rightUpperDir);
      qRLA.setFromUnitVectors(REST_RIGHT, rightLowerDir);

      // Legs (upper & lower)
      const leftThighDir = dirBetween(wlm[23], wlm[25]);
      const leftShinDir = dirBetween(wlm[25], wlm[27]);
      qLUL.setFromUnitVectors(REST_DOWN, leftThighDir);
      qLLL.setFromUnitVectors(REST_DOWN, leftShinDir);

      const rightThighDir = dirBetween(wlm[24], wlm[26]);
      const rightShinDir = dirBetween(wlm[26], wlm[28]);
      qRUL.setFromUnitVectors(REST_DOWN, rightThighDir);
      qRLL.setFromUnitVectors(REST_DOWN, rightShinDir);

      // Lateral & vertical body shift from 2D hip center
      if (lm2d && lm2d[23] && lm2d[24]) {
        const cx = (lm2d[23].x + lm2d[24].x) * 0.5;
        const cy = (lm2d[23].y + lm2d[24].y) * 0.5;
        const targetX = (cx - 0.5) * 1.15;
        const targetY = Math.max(-0.32, Math.min(0.14, (0.52 - cy) * 0.85));
        smoothedHipsPos.x += (targetX - smoothedHipsPos.x) * 0.18;
        smoothedHipsPos.y += (targetY - smoothedHipsPos.y) * 0.18;
      }

      hasTracking = true;
    }

    return {
      scene,
      camera,
      supportsMocap: true,
      loadCustomVrm(blobUrl, filename) {
        loadVrmFromUrl(blobUrl, filename);
      },
      loadCustomVideo(blobUrl, filename) {
        setVideoSource(blobUrl, filename);
      },
      resetSampleVideo() {
        setVideoSource(SAMPLE_VIDEO_URL, '샘플 운동 영상 (209KB)');
      },
      toggleWebcam() {
        if (isWebcam) {
          setVideoSource(SAMPLE_VIDEO_URL, '샘플 운동 영상 (209KB)');
          return false;
        }
        enableWebcam();
        return true;
      },
      syncPlayback(isPlaying, elapsed) {
        if (!pipVideoEl || isWebcam) return;
        if (isPlaying && pipVideoEl.paused) {
          pipVideoEl.play().catch(() => {});
        } else if (!isPlaying && !pipVideoEl.paused) {
          pipVideoEl.pause();
        }
        if (typeof elapsed === 'number' && Number.isFinite(pipVideoEl.duration) && pipVideoEl.duration > 0) {
          const targetTime = elapsed % pipVideoEl.duration;
          if (Math.abs(pipVideoEl.currentTime - targetTime) > 0.35) {
            pipVideoEl.currentTime = targetTime;
          }
        }
      },
      update(t, dt) {
        // Run MediaPipe PoseLandmarker on new video frames (~30Hz cap for smooth mobile perf)
        if (
          poseLandmarker &&
          pipVideoEl &&
          pipVideoEl.readyState >= 2 &&
          pipVideoEl.videoWidth > 0
        ) {
          const nowMs = performance.now();
          const videoChanged = isWebcam || pipVideoEl.currentTime !== lastVideoTime;
          if (videoChanged && nowMs - lastInferMs >= 30) {
            lastVideoTime = pipVideoEl.currentTime;
            lastInferMs = nowMs;
            try {
              const res = poseLandmarker.detectForVideo(pipVideoEl, nowMs);
              if (res.worldLandmarks?.[0] && res.landmarks?.[0]) {
                solvePoseFromLandmarks(res.worldLandmarks[0], res.landmarks[0]);
                drawPipSkeleton(res.landmarks[0]);
              }
            } catch {
              // Ignore transient timestamp mismatch on video seek/loop
            }
          }
        }

        if (!activeVrm) return;

        const alpha = Math.min(1, dt * 14);
        if (hasTracking) {
          const identity = tmpQuat.identity();
          slerpBone('spine', qSpine, identity, alpha * 0.7);
          slerpBone('head', qHead, qSpine, alpha * 0.8);

          slerpBone('leftUpperArm', qLUA, qSpine, alpha);
          slerpBone('leftLowerArm', qLLA, qLUA, alpha);
          slerpBone('rightUpperArm', qRUA, qSpine, alpha);
          slerpBone('rightLowerArm', qRLA, qRUA, alpha);

          slerpBone('leftUpperLeg', qLUL, identity, alpha * 0.85);
          slerpBone('leftLowerLeg', qLLL, qLUL, alpha * 0.85);
          slerpBone('rightUpperLeg', qRUL, identity, alpha * 0.85);
          slerpBone('rightLowerLeg', qRLL, qRUL, alpha * 0.85);

          activeVrm.scene.position.x = smoothedHipsPos.x;
          activeVrm.scene.position.y = smoothedHipsPos.y;
        }

        // Lively auto-blink & light smile
        const em = activeVrm.expressionManager;
        if (em) {
          const blinkPhase = t % 3.2;
          const blink = blinkPhase > 3.06 ? Math.sin(((blinkPhase - 3.06) / 0.14) * Math.PI) : 0;
          em.setValue('blink', blink);
          em.setValue('happy', 0.25);
        }

        activeVrm.update(dt);
      },
      resize(w, h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      },
      dispose() {
        isDisposed = true;
        stopWebcam();
        if (pipVideoEl) {
          pipVideoEl.pause();
          pipVideoEl.removeAttribute('src');
          pipVideoEl.srcObject = null;
          pipVideoEl.load();
        }
        if (pipCtx && pipCanvasEl) {
          pipCtx.clearRect(0, 0, pipCanvasEl.width, pipCanvasEl.height);
        }
        poseLandmarker?.close?.();
        poseLandmarker = null;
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
