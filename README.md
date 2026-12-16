# Three.js Shorts Studio (`playground`)

Three.js로 YouTube Shorts(9:16 세로 영상) 실험을 만들고 GitHub Pages(`gh-pages` 브랜치)로 바로 확인할 수 있는 제로-빌드 스튜디오입니다.

## 주요 기능
- **9:16 세로 프리뷰 스테이지**: YouTube Shorts 비율(540×960 / 720×1280 / 1080×1920) 전환
- **Shorts 안전 영역 가이드**: 우측 액션 버튼과 하단 자막 영역 오버레이 토글
- **타임라인 & 루프 컨트롤**: 재생/일시정지(`Space`), 처음부터(`R`), 스크러빙, 집중 모드(`H`)
- **원클릭 WebM 녹화**: 선택한 씬을 0초부터 끝까지 1루프 WebM 영상으로 자동 저장
- **씬별 공유 URL**: `#neon-tunnel`, `#kinetic-waves`, `#crystal-monolith`, `#celestial-pendulum`

## 로컬 실행
```bash
python3 -m http.server 8080
```
브라우저에서 `http://localhost:8080` 접속

## 새 영상(씬) 추가 방법
1. `src/scenes/05-my-scene.js` 파일을 생성하고 아래 형식으로 export합니다:
   ```js
   export default {
     id: 'my-scene',
     title: '05. My Scene',
     subtitle: '간단한 설명',
     duration: 12,
     tags: ['threejs', 'shorts'],
     accent: '#38bdf8',
     create({ THREE, width, height }) {
       const scene = new THREE.Scene();
       const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
       // ...
       return {
         scene,
         camera,
         update(t, dt, progress) {},
         resize(w, h) {
           camera.aspect = w / h;
           camera.updateProjectionMatrix();
         },
         dispose() {},
       };
     },
   };
   ```
2. `src/scenes/registry.js`의 `SCENES` 배열에 추가합니다.

## GitHub Pages 배포 (`gh-pages`)
```bash
git checkout gh-pages
git merge main
git push origin gh-pages
```
