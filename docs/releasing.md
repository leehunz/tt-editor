# 배포

## 사이트 (Vercel)

사이트는 `site` 폴더의 Next.js 앱이다. 저장소의 패키지 소스를 바로 빌드해서 쓰므로 npm에 공개하기
전에도 배포할 수 있다.

### 처음 한 번

1. Vercel에서 **Add New → Project**로 GitHub 저장소 `leehunz/tt-editor`를 가져온다.
2. **Root Directory**를 `site`로 정한다. 프레임워크는 Next.js로 잡히고 나머지는 기본값으로 둔다.
3. **Settings → Build and Deployment → Root Directory**에서 Root Directory 밖의 파일을 빌드에
   포함하는 설정이 켜져 있는지 확인한다. 꺼져 있으면 `packages`를 찾지 못해 빌드가 실패한다.

환경 변수는 필요 없다. 설치 명령은 `site/vercel.json`이 정한다. Vercel의 기본 설치는 `site`의 의존성만
받는데, 사이트 빌드는 세 패키지도 컴파일하므로 루트에서 전부 설치해야 한다.

### 그 뒤

- `main`에 푸시하면 운영 사이트가 바뀌고, PR을 열면 미리보기 주소가 생긴다.
- 사이트에 영향을 주는 파일(`site`, `packages`, 빌드 설정)이 바뀌지 않은 푸시는 배포하지 않는다.
  규칙은 [site/vercel.json](../site/vercel.json)의 `ignoreCommand`에 있다. 0으로 끝나면 건너뛴다.
- 도메인을 붙이거나 바꾸면 다시 배포한다. 공유 미리보기의 주소는 빌드할 때 정해진다.
- 방문 통계(Analytics)와 속도 측정(Speed Insights)은 Vercel 프로젝트에서 켠 뒤 다시 배포해야 모인다.
  로컬 빌드에는 들어가지 않는다.

사이트를 다른 저장소로 나누지 않은 것은 API가 바뀌는 커밋에서 문서와 데모도 함께 고치고, 문서와
맞지 않는 코드가 있으면 빌드에서 알기 위해서다.

## npm 패키지

세 패키지는 같은 버전으로 올린다. 문서 버전은 따로 센다. 문서 버전이 오르면 이전 SDK는 새 글을
열지 못한다.

### 아직 하지 않은 점검

- [ ] [사람이 하는 점검](./testing.md#사람이-하는-점검)을 Windows, macOS, iOS, Android에서 마친다.
- [ ] 스크린 리더(NVDA, VoiceOver)로 메뉴와 대화상자를 확인한다.
- [ ] Safari 실기기에서 입력 지연을 잰다.

### 순서

1. 브랜치에서 세 `package.json`, 어댑터의 `@tt-editor/core` 의존성, `examples`와 `site`의 버전을 같은
   값으로 올리고 `npm install --package-lock-only`를 실행한다.
2. [CHANGELOG.md](../CHANGELOG.md)에 `## 0.1.2`처럼 버전을 제목으로 적고 문서 버전과 바뀐 점을 쓴다.
   이 내용이 GitHub 릴리스의 본문이 된다.
3. `npm run test:perf`를 돌린다. 공용 서버에서는 값이 흔들려 자동 검사에 넣지 않았다.
4. PR을 열어 검사가 통과하면 합친다.
5. 합친 커밋에 태그를 붙여 푸시한다.

   ```sh
   git switch main && git pull
   git tag -a v0.1.2 -m "v0.1.2"
   git push origin v0.1.2
   ```

태그를 푸시하면 [release.yml](../.github/workflows/release.yml)이 전체 테스트를 다시 돌리고 core, react,
vue 순서로 npm에 올린 뒤 GitHub 릴리스를 만든다. 한 번 쓴 버전 번호는 배포를 취소해도 다시 쓸 수
없다. npm이 자동 검토를 하므로 올린 뒤 공개되기까지 몇 분 걸린다.

중간에 실패하면 Actions에서 실패한 작업만 다시 실행한다. 이미 올라간 패키지는 건너뛴다. 코드를 고쳐야
하면 태그를 옮기지 말고 버전을 올린다.

### 배포 권한

npm 토큰을 저장소에 두지 않는다. 패키지마다 npm의 **Settings → Trusted publishing**에 이 저장소의
`release.yml`을 아래처럼 등록해 두면 그 워크플로가 토큰 없이 배포한다. 워크플로 파일의 이름을 바꾸면
다시 등록한다. 등록한 뒤 2일 안에 한 번 배포하지 않으면 등록이 만료된다.

| 항목                 | 값                   |
| -------------------- | -------------------- |
| Publisher            | GitHub Actions       |
| Organization or user | `leehunz`            |
| Repository           | `tt-editor`          |
| Workflow filename    | `release.yml`        |
| Environment name     | 비워 둔다            |
| Allowed actions      | `npm publish`를 켠다 |
