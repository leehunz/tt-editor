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

### 0.1.0을 공개하기 전에

- [ ] GitHub 저장소의 **Settings → Advanced Security**에서 Private vulnerability reporting을 켠다.
      [SECURITY.md](../SECURITY.md)의 신고 링크가 이 기능을 쓴다.
- [ ] [사람이 하는 점검](./testing.md#사람이-하는-점검)을 Windows, macOS, iOS, Android에서 마친다.
- [ ] 스크린 리더(NVDA, VoiceOver)로 메뉴와 대화상자를 확인한다.
- [ ] Safari 실기기에서 입력 지연을 잰다.

### 순서

1. `npm test`, `npm run test:install`, `npm run test:perf`를 통과시킨다.
2. 세 `package.json`, 어댑터의 `@tt-editor/core` 의존성, `examples`와 `site`의 버전을 같은 값으로
   올린다.
3. [CHANGELOG.md](../CHANGELOG.md)에 SDK 버전과 문서 버전을 적는다.
4. `npm login`으로 로그인하고 core, react, vue 순서로 올린다. 어댑터가 코어를 쓰므로 순서를 지킨다.
   한 번 쓴 버전 번호는 배포를 취소해도 다시 쓸 수 없다.

   ```sh
   npm run build
   npm publish -w @tt-editor/core
   npm publish -w @tt-editor/react
   npm publish -w @tt-editor/vue
   ```

5. `v0.1.0`처럼 태그를 남긴다.
