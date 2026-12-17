# Three.js Shorts Studio (`playground`)

Three.js, VRM 1.0, MediaPipe, Web Audio API로 YouTube Shorts(9:16 세로 영상) 실험을 만들고 GitHub Pages(`gh-pages` 브랜치)로 바로 확인할 수 있는 제로-빌드 스튜디오입니다.

## 주요 기능
- **경량 지연 로딩 포털 홈**: 첫 화면은 WebGL/모델을 로드하지 않고 가볍게 열리며, 선택한 씬만 동적 임포트
- **모바일 세로 최적화 9:16 스테이지**: `100dvh` + `ResizeObserver` 기반 잘림 없는 9:16 프리뷰(540×960 / 720×1280 / 1080×1920)
- **Shorts 안전 영역 가이드 & 타임라인**: 재생/일시정지(`Space`), 처음부터(`R`), 스크러빙, 집중 모드(`H`), 원클릭 1루프 WebM 녹화
- **캐릭터·모션·음성 실험 씬**: VRM 1.0 캐릭터 연출/프리비즈, MediaPipe 영상 모션캡처, 3인 GLB 상호작용 촌극, Web Audio 5모음 실시간 립싱크

## 로컬 실행
```bash
python3 -m http.server 8080
```
브라우저에서 `http://localhost:8080` 접속

## 검증 & 개발 워크플로우
이 저장소는 AI 협업 템플릿 기반(`.agents/`, `.claude/`, `.gemini/`, `doc/`, `scripts/dev`, GitHub Actions CI)으로 구성되어 있습니다.

```bash
# 변경된 파일 대상 자동 검증 / 전체 회귀 검증 (Node.js 18+)
./scripts/dev check --changed
./scripts/dev check --all

# 계약 테스트
./scripts/dev test contracts
```

## 새 씬 추가 방법
1. `src/scenes/<NN>-<slug>.js` 파일을 생성해 `{ create({ THREE, renderer, width, height }) }`를 기본 export합니다.
2. `src/scenes/catalog.js`의 `SCENE_CATALOG` 배열에 메타데이터와 동적 `loader`를 등록합니다.
3. `index.html`, `src/main.js`, `src/scenes/catalog.js`의 `?v=...` 캐시 버스팅 쿼리를 함께 갱신합니다.

## GitHub Pages 배포 (`gh-pages`)
```bash
git checkout gh-pages
git merge --ff-only main
git checkout main
git push origin main gh-pages
```

## 관련 문서
- [문서 인덱스 (On-Demand SSOT)](doc/index.md)
- [아키텍처 및 계약](doc/architecture.md)
- [현재 상태 스냅샷](doc/status.md)
- [로드맵 및 백로그](doc/todo.md)
