# AGENTS.md

이 저장소에서 작업하는 코딩 에이전트와 기여자를 위한 지침이다. 우선순위는 사용자의 직접 지시,
이 파일 순이다.

TT Editor는 웹 서비스에 설치해 쓰는 리치 텍스트 에디터 SDK다. 프레임워크와 무관한 TypeScript 코어,
React와 Vue 어댑터, 소개 사이트로 이루어진 npm workspaces 저장소이며 BSD-3-Clause로 공개한다.

## 저장소

| 위치                                        | 내용                                                                         |
| ------------------------------------------- | ---------------------------------------------------------------------------- |
| `packages/core`                             | 편집기. `src/model`과 `src/render`는 서버에서도 실행된다                     |
| `packages/core/src/engine`                  | Quill 2.0.3을 고친 것. 고치기 전에 [docs/engine.md](docs/engine.md)를 읽는다 |
| `packages/react`, `packages/vue`            | 얇은 어댑터. 편집 기능은 코어에 넣는다                                       |
| `site`                                      | 소개 페이지와 사용 문서(Next.js). `main`에 푸시하면 Vercel에 배포된다        |
| `examples/cross-edit`                       | React·Vue 예제이자 `tests/e2e`가 여는 페이지                                 |
| `examples/next-board`, `examples/nuxt-chat` | 배포한 패키지를 쓰는 앱. 워크스페이스에 넣지 않는다                          |
| `docs`                                      | 구조, 엔진, 테스트, 배포. 코드만 보고 알 수 없는 이유와 주의사항             |

구조가 걸린 변경은 [docs/architecture.md](docs/architecture.md)를 먼저 읽는다.

## 명령

```sh
npm run dev          # 예제
npm run dev:site     # 사이트
npm run build        # 세 패키지. 예제, 테스트, 사이트는 dist를 읽는다
npm run typecheck
npm run test:unit
npm run test:engine
npm run test:e2e     # 일부만: npx playwright test table --project=chromium
npm run test:site
npm test             # 사이트, 설치, 성능을 뺀 전부
npx prettier --write <고친 파일>
```

## 지켜야 할 것

- `model`과 `render`에서 DOM을 쓰지 않는다. 어느 패키지든 `import`만으로 DOM을 만지지 않는다.
- 공개 타입에 엔진과 Parchment의 타입을 넣지 않는다.
- 문서나 선택을 바꾸는 코드는 한글 조합 중에도 불린다. `afterComposition()`을 거친다.
- 저장된 글을 잃는 길을 만들지 않는다. 해석하지 못하는 문서는 거절하고, 초안이 바뀌었으면
  `conflict`를 알린다.
- 문서 형식이 바뀌면 문서 버전에 영향이 있는지 먼저 정한다. 기본 서식보다 확장으로 만들 수 있는지
  먼저 본다.
- HTML은 `render/render.ts`와 `model/html.ts`에서만 만든다.
- 엔진은 포맷하지 않는다. 고쳤으면 패치 번호, 엔진 README의 표, `UPSTREAM.patch`를 함께 고친다.
- 의존성은 정확한 버전으로 고정한다. 배포 패키지에 의존성을 더하려면 먼저 묻는다.
- 색은 `--tt-*` 변수를 쓰고 밝은 화면과 어두운 화면을 모두 확인한다. 도구는 키보드로 쓸 수 있고
  이름이 있어야 한다.

## 일하는 방식

- 스스로 진행한다. 되돌리기 어렵거나(데이터 손실, 공개 API와 문서 형식의 파괴적 변경) 설계 방향이
  크게 갈릴 때만 먼저 묻는다.
- 확실하지 않은 것은 코드나 실행 결과로 확인한다. 문서와 코드가 다르면 코드를 따르고 문서를 고친다.
- 버그 수정은 관련된 부분만 고치고 재현하는 테스트를 더한다. 하는 중에 찾은 다른 문제는 실제
  버그이거나 데이터와 보안에 영향이 있을 때만 알린다.
- 당장 필요하지 않은 추상화, 옵션, 의존성을 더하지 않는다. 오류 처리는 외부 입력과 네트워크 같은
  경계에 둔다.
- 테스트를 통과시키려고 테스트를 약하게 하거나 건너뛰지 않는다. 타입 오류를 `@ts-ignore`나
  `as any`로 덮지 않는다.
- 같은 원인으로 거듭 실패하면 우회하지 말고 멈춰서 알린다.

## 검증

바꾼 곳에 맞는 검사부터 돌리고 필요하면 넓힌다.

| 바꾼 곳                      | 돌릴 것                                                      |
| ---------------------------- | ------------------------------------------------------------ |
| `model`, `render`            | 빌드, `typecheck`, `test:unit`                               |
| 엔진                         | 위에 더해 `test:engine`, `test:e2e`, 무작위 검사의 시드 추가 |
| 편집, 표, 이미지, 확장, 화면 | `typecheck`, `test:e2e`                                      |
| 패키지의 `exports`나 의존성  | `test:install`                                               |
| `site`                       | `test:site`                                                  |

`test:install`과 `test:site`는 `dist`를 다시 만들므로 다른 테스트와 동시에 돌리지 않는다. 자세한
내용은 [docs/testing.md](docs/testing.md)에 있다.

## 글과 언어

| 한국어                                  | 영어                                                         |
| --------------------------------------- | ------------------------------------------------------------ |
| 내부 주석, `docs`, 이 파일, 테스트 이름 | 공개 API의 JSDoc, 오류 메시지, 패키지 README, `CHANGELOG.md` |

- `README.md`와 `site/content`는 영어와 한국어를 함께 고친다. 영어가 기준이다.
- 화면 문구는 `ui/messages.ts`에 두 언어를 모두 넣는다.
- 주석에는 코드가 하는 일이 아니라 그렇게 한 이유와 제약을 적는다.
- 사용법이나 API가 바뀌면 `site/content`와 `CHANGELOG.md`를, 구조나 제약이 바뀌면 `docs`를 고친다.
  같은 내용을 두 곳에 적지 않는다. 작업 일지는 저장소에 넣지 않는다.

## Git과 보고

- `main`에 바로 커밋하지 않는다. 브랜치에서 작업해 커밋하고 푸시한 뒤 PR을 연다.
- PR을 합치는 것과 `v*` 태그를 푸시하는 것은 사용자가 요청할 때만 한다. 합치면 사이트가 바뀌고,
  태그를 푸시하면 npm에 배포된다.
- `git reset --hard`, `git checkout --`, `git clean`처럼 변경을 잃을 수 있는 명령은 지시 없이 쓰지
  않는다.
- `.private/`는 공개하지 않는 기록이다. 그 내용을 다른 파일로 옮겨 적지 않는다.
- 사용자의 언어로 답하며 기본은 한국어다. 무엇을 바꿨고 어떻게 확인했는지 짧게 적는다. 위험이나
  제안은 모르면 실제 문제를 겪을 것만 적고, 돌리지 못한 검증은 그렇다고 밝힌다.
