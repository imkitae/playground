# Storyboard-to-Three.js High-Throughput Video Factory Master Plan (`storyboard-to-threejs-pipeline`)

> **선행 필수 게이트**: 본 파이프라인 구축(Stage 1–3)은 [Risk-First Quality PoC (`storyboard-to-threejs-poc.md`)](storyboard-to-threejs-poc.md)의 `POC-1`~`POC-5` 검증 및 **`GATE-0 (GO)`** 판정 통과 후 착수한다.

## 1. Goal & Scope
- **Tier**: `T3` (New subsystem + core schema/runtime contracts + zero-GUI batch video pipeline)
- **Problem / Objective**:
  **사람의 수동 GUI 개입 0**을 전제로, 나노바나나3 스토리보드/배경 레이어 + 재사용 가능한 경량 3D 캐릭터(VRM/GLB)·모션 클립 풀·연출 템플릿을 조합해 **가성비 높은 9:16 YouTube Shorts 영상을 빠르고 대량으로 생산하는(High-Throughput) Three.js 파이프라인**을 구축한다.
- **핵심 운영 원칙**:
  1. **PoC-First**: 본격 파이프라인 개발 전 5대 품질 리스크를 모킹으로 먼저 검증·조율한다 (`storyboard-to-threejs-poc.md`).
  2. **Micro-Gating (초세분화)**: 한 단계에서 1개의 단일 책임만 구현하고, **[자동 검증 게이트(Auto Gate)] + [사용자 피드백 게이트(Review Gate)]**를 통과해야 다음 단계로 넘어간다.
  3. **토큰 최소화 & 결정적 실행**: LLM은 기획·이미지 생성·100줄짜리 `story.json` 작성에만 최소 개입하고, 3D 좌표 계산·모션 블렌딩·립싱크·자막·영상 렌더링은 100% 로컬 코드와 Three.js 엔진이 토큰 0으로 수행한다.
- **Out of Scope**:
  - 브라우저 내 수동 키프레임/카메라 디렉터 GUI 에디터 (사람 개입 0 원칙).
  - 브라우저(GitHub Pages)에 API 키 저장/노출.
  - 웹 Gemini 로그인 쿠키가 필요한 비공개 이미지 URL 무단 스크래핑.
  - 브라우저 런타임에 번들러(Webpack/Vite) 강제 도입 (`playground` 제로-빌드 ES Modules 유지).

---

## 2. No-API 이미지 수급 아키텍처 (나노바나나3 연동 전략)

별도 Gemini API 키가 없는 환경에서 수동 다운로드 피로를 없애는 **2-Track 이미지 수급 전략**을 사용한다.

1. **Primary Track — 채팅 내장 이미지 생성 + 로컬 자동 저장 (수동 다운로드 0회)**:
   - 이 대화 환경의 내장 이미지 생성 도구(`image_gen:generate_image`, 9:16 비율·투명 배경 PNG·멀티턴 레퍼런스 일관성 지원)로 캐릭터 시트, 컷별 스토리보드, 배경/전경 투명 레이어를 생성.
   - 생성 즉시 Cloud VM 최적화(WebP/PNG 압축, 크기 예산 검사) 후 연결된 Mac 로컬 폴더(`.tmp/stories/<id>/` → 승인 시 `assets/stories/<id>/`)로 자동 저장.
2. **Secondary Track — 웹 Gemini / Google Flow 수동 생성분 자동 인제스트 (`--from-dir`)**:
   - 웹 Gemini(`gemini.google.com`) 이미지 URL은 Google 로그인 세션 쿠키가 필요해 단순 `curl` 다운로드는 불가.
   - 대신 웹에서 다운로드(`~/Downloads`)하거나 `.tmp/stories/<id>/inbox/`에 넣으면 로컬 스크립트(`scripts/pipeline/ingest-media.mjs`)가 최신 파일 자동 분류·리네이밍(`shot-01.webp`, `layer-sky.webp`)·5MB 예산 최적화·`story.json` 연결을 자동 처리.

---

## 3. Extreme Self-Interview (`grill-me` 10대 핵심 설계 결정)

1. **에셋 4단계 사다리(Asset Strategy Ladder)**: 2D 이미지 1장에서 풀 리깅 3D 캐릭터를 바로 생성하려다 막히지 않도록 에셋을 분리한다.
   - **Tier A (2.5D Layered Cutout)**: 투명 배경 PNG 레이어를 Three.js Z-depth 평면으로 배치해 패럴랙스/심도 연출(원경·배경·이펙트에 최강, 화풍 100% 일치).
   - **Tier B (SVG-to-3D / Parametric Props)**: SVG 출력 또는 치수 명세 → `SVGLoader` + `ExtrudeGeometry` / 경량 로우폴리 GLB 소품(근경 입체감·광원 반응).
   - **Tier C (Rigged Actor Library + Reverse Anchor)**: 캐릭터는 고정 캐스팅된 경량 VRM 1.0(`assets/models/vrm-hero.vrm`, 추가 `.vrm`) 및 모캡 GLB(`RobotExpressive`, `Xbot`, `Michelle`) 풀에서 재사용. Three.js VRM 스냅샷을 나노바나나3 레퍼런스로 역입력(**Reverse Anchor**)해 2D 스토리보드↔3D 캐릭터 외형 일관성 확보.
   - **Tier D (장기 — Turnaround → Image-to-3D `.glb`)**: 정면/측면/후면 턴어라운드 시트 → 플러그인 어댑터(`mesh-adapter.mjs`)로 `.glb` 정적 소품 변환.
2. **3→4 공백(스토리보드 → 완성 영상) 해결책**: 러프한 스토리보드만으로 허접한 수학 포즈를 만들지 않는다. **재사용 모캡 클립 풀(`.vrma`/GLB 15~30종) + 2~3초 빠른 컷 전환(`WS/MS/CU`) + 줌펀치/쉐이크 + 5모음 립싱크 + 쇼츠 자막 + SFX**의 조합으로 가성비와 퀄리티를 동시에 잡는다.
3. **단일 중간 계약 (`StoryManifest v1`, `assets/stories/<id>/story.json`)**: 매 영상마다 JS 씬 코드를 새로 짜지 않고, 표준 JSON 1개만 범용 `StoryPlayer`에 넣으면 즉시 재생·녹화된다.
4. **엔진 선택 근거 (Three.js 메인 + `story.json` 엔진 독립성)**: 수동 GUI 개입 없이 가벼운 영상을 대량 생산할 때는 이미 구축된 Three.js(`playground`)가 렌더링 속도·경량성·모바일 즉시 확인 면에서 유리하다. `story.json`이 엔진 독립적이므로 추후 실사급 그림자/물리가 필요하면 Blender Headless(`bpy`) 백엔드만 어댑터로 추가할 수 있다.
5. **결정적 샷 문법 (Stage Slot + Shot Grammar)**: LLM이 임의의 3D 좌표 `(x,y,z)`를 추측해 컷 간 공간 연속성이 깨지는 것을 막기 위해 `Y=0` 바닥 기준 슬롯(`left/center/right/far_left/far_right/bg_center`) + 샷 타입(`WS/MS/CU/ECU/OTS/LOW/HIGH`) + 카메라 무브(`static/push_in/pull_out/zoom_punch/pan_lr/orbit/shake`)만 출력하게 제한하고, 순수 함수(`shot-compiler.js`)가 결정적 Three.js 키프레임으로 변환한다.
6. **구도 검수용 Storyboard Ghost Overlay**: 3D 캔버스 위에 원본 스토리보드 이미지를 `0~100%` 투명도로 겹쳐 구도 일치도를 즉시 확인한다.
7. **음성 포함 영상 출력**: 단기는 `ShortsRecorder`에 `AudioContext.createMediaStreamDestination()`을 결합한 **VP9+Opus WebM**, 장기는 Headless Chromium(Playwright) 프레임 고정 캡처 + `ffmpeg`로 프레임 드롭 0% **1080×1920 60fps H.264/AAC MP4**를 출력한다.
8. **2-Track 용량 & 보안 불변식**: 원본(2K/4K/8K, 무압축 WAV, 하이폴리 GLB)은 `.tmp/stories/<id>/`(gitignored)에만 보관하고, Git 추적 `assets/stories/<id>/`에는 스토리당 ≤ 5MB 예산(이미지 ≤ 200KB/장, 오디오 MP3 64kbps)을 통과한 파일만 승격한다. API 키는 0개(`hygiene-check.js`).
9. **하위 호환 & 포털 지연 로딩 유지**: 기존 9개 씬과 모바일 `100dvh` 레이아웃, 포털 홈 지연 로딩(WebGL 미로드) 불변식을 100% 유지한다. `ShortsRecorder`의 `audioStream`은 옵셔널이다.
10. **검증 가능성**: 그래픽스 외 데이터 계약(스키마 검증, 샷 컴파일러, 에셋 예산, `ffprobe` 출력 스펙)은 전부 자동화 단위/계약 테스트로 고정한다.

---

## 4. Reuse & Existing Touchpoints + Build vs. Vendor
- **재사용 모듈**:
  - `src/main.js`: 포털 지연 로딩, 9:16 `ResizeObserver`, 타임라인 스크러빙, 컨텍스트 패널 토글.
  - `src/recorder.js` (`ShortsRecorder`): `audioStream` 옵셔널 믹싱 확장.
  - `src/scenes/09-audio-lipsync-vrm.js`: 5모음 FFT 포먼트 분석 → `src/lib/vrm-lipsync.js` 추출 공용화.
  - `src/scenes/05-cinema-previs-vrm.js`: 컷 전환 및 카메라 프리셋 패턴.
  - `assets/models/*`: VRM 1.0(`vrm-hero.vrm`) + 모캡 GLB 3종(`RobotExpressive`, `Xbot`, `Michelle`).

### Build vs. Vendor Gate
| 영역 | 결정 | Interface & Internals | Performance & Resources | Extensibility & Lock-in | Maintenance & Compatibility |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **스토리보드·레이어 생성** | **Vendor** (채팅 내장 `image_gen` + 웹 Gemini 보조) | 수동 API 키 없이 생성 후 로컬 자동 저장 / `ingest-media.mjs` 수집. | 로컬 GPU 불필요, 이미지당 수 초. | 생성 모델 교체 시 `assets/stories/` 포맷 무영향. | 브라우저 런타임 의존성 0. |
| **`StoryManifest v1` & `StoryPlayer`** | **Build** (`src/pipeline/*`) | 순수 JSON 스키마 + 결정적 샷 컴파일러 + Three.js 플레이어. | 제로-빌드 ES 모듈 < 25KB, 프레임당 힙 할당 최소화. | 샷 문법·에셋 티어(A→D) 자유 확장, 외부 락인 0. | 자체 코드 + `tests/` 단위 테스트 고정. |
| **Image-to-3D / 고화질 백엔드 (장기)** | **Vendor behind Adapter** (`scripts/pipeline/mesh-adapter.mjs`) | 단일 어댑터 인터페이스 뒤에 Tripo/Meshy/Hunyuan3D 또는 Blender `bpy` 교체 가능. | 무거운 연산은 오프라인 CLI로 격리, 브라우저 부하 0. | `story.json` 수정 없이 백엔드 교체 가능. | 벤더 스펙 변경을 어댑터 1개 파일로 격리. |
| **무인 배치 MP4 인코딩 (장기)** | **Vendor** (Playwright + `ffmpeg`) | `?render=offline` 결정적 프레임 클록 + `ffmpeg` 파이프. | 프레임 드롭 0%, 1080×1920 60fps H.264/AAC 보장. | Dev-only CLI 도구로 런타임과 완전 분리. | 표준 도구, macOS Homebrew `ffmpeg` 기설치. |

---

## 5. 전체 단계별 로드맵 (Stage 0 PoC → Stage 1–3 본 파이프라인)

### Stage 0: Risk-First Quality PoC (`POC-1` – `POC-5` + `GATE-0`)
- 상세 계획: [storyboard-to-threejs-poc.md](storyboard-to-threejs-poc.md)
- **요약**: `POC-1`(2.5D+VRM 융합) → `POC-2`(모캡 클립+컷 리듬) → `POC-3`(립싱크+자막+SFX) → `POC-4`(음성포함 WebM 실측) → `POC-5`(스토리보드 구도 매칭) → **`GATE-0 (Go / Pivot / No-Go)`**.

---

### Stage 1: 핵심 계약 & 가성비 고퀄 엔진화 (`M01` – `M09`, GATE-0 통과 후 착수)
| Step | 단일 목표 | 생성/수정 파일 | Auto Gate (자동 검증) | Review Gate (사용자 피드백 포인트) |
| :--- | :--- | :--- | :--- | :--- |
| **M01** | `StoryManifest v1` JSON 스키마 & 검증기 | `src/pipeline/story-schema.js`, `tests/story-schema.test.js` | 정상/음수시간/미존재ID/잘못된Enum 네거티브 테스트 | PoC 검증 결과가 반영된 JSON 필드가 깔끔한지 확인 |
| **M02** | `Stage Slot` + `Shot Grammar` 결정적 컴파일러 | `src/pipeline/shot-compiler.js`, `tests/shot-compiler.test.js` | 샷별 카메라·줌펀치·쉐이크·슬롯 좌표 결정성 스냅샷 테스트 | `POC-2`/`POC-5`에서 튜닝된 샷 프리셋 테이블 확인 |
| **M03** | 로컬 미디어 최적화 & 웹 Gemini 다운로드 자동 수집 CLI | `scripts/pipeline/ingest-media.mjs` | `.tmp` 원본 → WebP/MP3 압축 및 5MB 예산 초과 시 에러 테스트 | 이미지·오디오 자동 정리/리네이밍 편의성 확인 |
| **M04** | `scripts/checks.js`에 파이프라인 검증 통합 | `scripts/checks.js`, `scripts/dev` | `./scripts/dev check --all` (docs + hygiene + contracts + story) | 로컬/CI 자동 검증 게이트 통과 확인 |
| **M05** | 9:16 컷 타임라인 `StoryPlayer` 뼈대 + 컷 전환(`cut`/`whip`/`fade`) | `src/scenes/10-storyboard-player.js`, `src/scenes/catalog.js` | 포털 지연 로딩 유지 + `?v=` 캐시버스팅 3곳 동기화 | 그레이박스 상태에서 컷 전환 템포·카메라 펀치감 확인 |
| **M06** | **Storyboard Ghost Overlay** (자동 검수용 0~100% 반투명 대조) | `src/scenes/10-storyboard-player.js`, `index.html`, `styles.css`, `src/main.js` | 모바일 `100dvh` 레이아웃 무결성 확인 | 원본 스토리보드 vs 3D 구도 대조 UX 확인 |
| **M07** | **Tier A 2.5D 배경/전경 레이어 빌더 + 무드 조명** | `src/pipeline/layer-builder.js`, `src/pipeline/mood-lighting.js` | 텍스처 누락 시 Graceful fallback + `dispose()` 해제 | 배경 깊이감·색온도·림라이트 피드백 |
| **M08** | **Tier C VRM/GLB 액터 캐스팅 & 모션 클립 크로스페이더** | `src/pipeline/actor-director.js`, `assets/motions/` | `Y=0` 접지 불변식 + 클립 크로스페이드 오류 0 | 모캡 클립 기반 연기 자연스러움 검수 |
| **M09** | **컷별 TTS 대사 + 5모음 립싱크 + SFX 오디오 디렉터** | `src/lib/vrm-lipsync.js`, `src/pipeline/audio-director.js` | 기존 `09-audio-lipsync-vrm.js` 무회귀 동작 확인 | 대사 싱크·입모양 강도·SFX 타이밍 피드백 |

### Stage 2: 자막 · 음성포함 출력 완주 & 에셋 라이브러리 확장 (`M10` – `M13`)
| Step | 단일 목표 | 생성/수정 파일 | Auto Gate (자동 검증) | Review Gate (사용자 피드백 포인트) |
| :--- | :--- | :--- | :--- | :--- |
| **M10** | **쇼츠 스타일 캔버스 자막 렌더러** (키워드 강조 + 안전영역) | `src/pipeline/caption-overlay.js` | 하단/우측 Shorts 안전영역 침범 없음 검증 | 폰트·외곽선·가독성·줄바꿈 피드백 |
| **M11** | **음성+SFX 포함 WebM 정식화** + 코드 0줄로 첫 데모 쇼츠 1편 완주 | `src/recorder.js`, `src/main.js`, `assets/stories/demo-01/` | 무음 씬 하위 호환 + VP9+Opus 폴백 테스트 | `story.json`만으로 생성된 첫 완성 쇼츠 `.webm` 최종 검수 (**단기 파이프라인 완료!**) |
| **M12** | **Tier B 재사용 경량 3D/SVG 소품 빌더** (근경 입체감 강화) | `src/pipeline/prop-builder.js`, `assets/props/` | 바운딩박스 정규화 + `Y=0` 접지 테스트 | 2.5D 배경 + 3D 소품 하이브리드 퀄리티 검수 |
| **M13** | **모션 클립 라이브러리 확장팩** (감정/일상/코미디 20~30종) | `assets/motions/catalog.json` | 전체 클립 로드·본 매핑 스모크 테스트 | 다양한 시나리오를 코드 수정 없이 소화하는지 확인 |

### Stage 3: 무인 대량 생산 & 고화질 백엔드 확장 (`M14` – `M16`)
| Step | 단일 목표 | 생성/수정 파일 | Auto Gate (자동 검증) | Review Gate (사용자 피드백 포인트) |
| :--- | :--- | :--- | :--- | :--- |
| **M14** | **결정적 오프라인 프레임 클록 (`?render=offline`)** | `src/pipeline/deterministic-clock.js` | 동일 시드 2회 렌더 프레임 타임스탬프 100% 일치 | 실시간 프리뷰와 오프라인 출력 동일성 확인 |
| **M15** | **무인 배치 MP4 렌더러 (`render-mp4.mjs`)** (Playwright + `ffmpeg`) | `scripts/pipeline/render-mp4.mjs` | `ffprobe` 검증 (1080×1920, 60fps, H.264+AAC) | 커맨드 1줄로 1~N편 쇼츠 MP4 무인 생산 확인 (**대량 생산 완성!**) |
| **M16** | **선택적 고화질 백엔드 어댑터** (Image-to-3D 소품 / Blender `bpy` 렌더) | `scripts/pipeline/mesh-adapter.mjs` | 동일 `story.json` 입력 호환 계약 테스트 | 가성비 Three.js vs 고화질 백엔드 품질/속도 비교 |

---

## 6. Design, Signatures & Invariants (`StoryManifest v1`)

### 6.1 `StoryManifest v1` JSON 계약 (`assets/stories/<id>/story.json`)
```json
{
  "schemaVersion": "1.0",
  "meta": {
    "id": "demo-01",
    "title": "옥상에서의 첫 만남",
    "aspect": "9:16",
    "fps": 60,
    "totalDuration": 12.0,
    "mood": "golden_hour"
  },
  "assets": {
    "actors": [
      { "id": "hero", "kind": "vrm", "src": "assets/models/vrm-hero.vrm", "scale": 1.0 }
    ],
    "layers": [
      { "id": "sky_bg", "kind": "layer25d", "src": "assets/stories/demo-01/layers/sky.webp", "z": -6.0, "width": 7.5, "height": 12.0 }
    ],
    "props": [
      { "id": "bench", "kind": "glb", "src": "assets/props/bench.glb", "scale": 1.0 }
    ],
    "storyboards": [
      { "id": "sb_01", "src": "assets/stories/demo-01/boards/shot-01.webp" }
    ],
    "audio": [
      { "id": "line_01", "src": "assets/stories/demo-01/audio/line-01.mp3" },
      { "id": "sfx_pop", "src": "assets/audio/sfx/pop.mp3" }
    ]
  },
  "shots": [
    {
      "id": "shot_01",
      "start": 0.0,
      "duration": 3.0,
      "storyboardId": "sb_01",
      "shotType": "WS",
      "cameraMove": "zoom_punch",
      "transition": "cut",
      "visibleLayers": ["sky_bg"],
      "actors": [
        { "actorId": "hero", "slot": "center", "facing": "camera", "motionClip": "talk_happy", "expression": "happy" }
      ],
      "dialogue": {
        "actorId": "hero",
        "audioId": "line_01",
        "text": "드디어 여기까지 왔구나!",
        "highlight": ["드디어"]
      },
      "sfx": [{ "audioId": "sfx_pop", "at": 0.2, "volume": 0.7 }]
    }
  ]
}
```

### 6.2 공개 시그니처 & 불변식
- `validateStoryManifest(manifest)` (`src/pipeline/story-schema.js`) → `{ ok: true, manifest } | { ok: false, errors: string[] }`
- `compileStoryTimeline(manifest)` (`src/pipeline/shot-compiler.js`) → 순수 함수(Three.js 의존성 0), `{ totalDuration, compiledShots }` 반환
- `ShortsRecorder.prototype.start({ fps = 60, filename = 'short.webm', audioStream = null, onFinish } = {})` (`src/recorder.js`) → `audioStream` 미전달 시 기존 무음 녹화 100% 하위 호환
- **불변식**: 모든 액터/바닥 소품 `Y = 0` 접지, `StoryPlayer.dispose()`의 완전한 메모리/오디오/스트림 해제, `assets/stories/<id>/` ≤ 5MB 예산, API 키 0개(`hygiene-check.js`).

---

## 7. 영상 1편 생산용 크리에이티브 게이트 (`P01` – `P08`, 파이프라인 완성 후 운영)
1. **P01 시놉시스 & 4~6컷 대본 확정** → *사용자 OK*
2. **P02 캐스팅(고정 VRM/GLB 풀) & Reverse Anchor 스냅샷** → *사용자 OK*
3. **P03 컷별 스토리보드 & 배경/전경 투명 레이어 생성(1~2컷씩 검수)** → *사용자 OK*
4. **P04 `story.json` 조립 + 컷별 TTS/SFX 생성** *(여기서 LLM 개입 종료)*
5. **P05 Ghost Overlay 구도 확인 & 모션 클립/표정 확인** *(토큰 0)*
6. **P06 자막 안전영역·립싱크·SFX 타이밍 확인** *(토큰 0)*
7. **P07 최종 영상 렌더링 (WebM / 1080×1920 60fps MP4)** *(토큰 0)*
8. **P08 모바일 실기 최종 확인 및 배포**

---

## 8. Edge Cases & Verification Plan
- **오류 계약**: 잘못된 `story.json`은 크래시 대신 스테이지에 구체적 `errors[]` 표시; 단일 레이어/오디오 로드 실패 시 해당 항목만 경고 후 나머지 컷 정상 재생; 자동재생 차단 시 상단 CTA 버튼으로 `AudioContext.resume()`; `vp9,opus` 미지원 브라우저는 `vp8,opus` → `vp9` → `video/webm` 폴백.
- **검증 커맨드**: `./scripts/dev check --changed` (각 Step 종료 시), `./scripts/dev check --all` (각 Stage 종료 시).
