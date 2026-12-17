/**
 * Lightweight scene metadata catalog (NO Three.js / VRM imports here!).
 * Keeps the initial portal landing page ultra-fast.
 * Actual scene modules are dynamically imported only when selected.
 */
export const SCENE_CATALOG = [
  {
    id: 'story-player',
    title: '10. StoryPlayer (story.json 구동 공용 플레이어)',
    subtitle: '컷 연출 엔진(180도 시선·리액션 컷·트랜지션) · Mixamo/VRMA 리타게팅 · 음성 연동 연기 · 무드 조명 5종 · MSAA PostFX',
    duration: 19.63,
    tags: ['story.json', 'pipeline', 'cut-direction', 'retargeting', 'postfx'],
    accent: '#10b981',
    weight: 'JSON + VRM + GLB',
    badge: 'MAIN',
    loader: () => import('./10-storyboard-player.js?v=20261218-03'),
  },
  {
    id: 'audio-lipsync-vrm',
    title: '09. 음성 실시간 립싱크 (VRM 1.0)',
    subtitle: '한국어 데모 음성·내 MP3/WAV·마이크 소리를 FFT 포먼트 분석해 아·이·우·에·오 5모음 입 모양을 실시간 동기화',
    duration: 12.7,
    tags: ['lipsync', 'web-audio', 'vrm-1.0', 'voice'],
    accent: '#ec4899',
    weight: 'VRM 10MB + MP3',
    loader: () => import('./09-audio-lipsync-vrm.js?v=20261217-6'),
  },
  {
    id: 'video-mocap-vrm',
    title: '07. Video → VRM 모션 캡처',
    subtitle: '샘플 MP4 영상(또는 내 영상·웹캠)의 동작을 MediaPipe로 추적해 VRM 캐릭터가 실시간으로 따라합니다.',
    duration: 8,
    tags: ['mocap', 'mediapipe', 'vrm-1.0', 'video'],
    accent: '#22d3ee',
    weight: 'VRM 10MB + AI',
    loader: () => import('./07-video-mocap-vrm.js?v=20261217-5'),
  },
];
