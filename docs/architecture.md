# 구조

코드를 고치기 전에 읽는 문서다. 쓰는 방법은 사이트의 문서([site/content](../site/content))에
있고, 여기에는 왜 이렇게 나눴는지와 고칠 때 지켜야 할 것을 적는다.

## 전체 흐름

```text
저장된 JSON ─ parseDocument ─▶ TTDocument ─▶ 엔진(Delta, DOM) ─▶ 화면
                                   ▲              │
                                   └─ normalizeOps ◀┘  getDocument()

TTDocument ─▶ renderHTML / renderText        편집기 없이, 서버에서도
```

- 저장하는 것은 `TTDocument`뿐이다. 엔진의 Delta와 DOM은 밖으로 나가지 않는다.
- 들어오는 길(불러오기, `applyDelta()`)과 나가는 길(`getDocument()`)이 모두 `normalizeOps()`를
  거친다. 규칙을 한곳에만 두기 위해서다.
- 해석하지 못하는 문서는 일부만 열지 않고 통째로 거절한다. 빈 화면이나 빠진 채로 연 글을
  저장하면 원본이 사라진다.

## 폴더

| 위치                             | 하는 일                                    | 불러와도 되는 것                   |
| -------------------------------- | ------------------------------------------ | ---------------------------------- |
| `packages/core/src/model`        | 문서 타입, 검사, 정규화, 확장 서식의 정의  | 없음                               |
| `packages/core/src/render`       | 문서를 HTML과 텍스트로 출력                | `model`                            |
| `packages/core/src/engine`       | 고친 Quill 2.0.3. [engine.md](./engine.md) | 없음                               |
| `packages/core/src/core`         | `createEditor()`, 명령, 표, 이미지, 확장   | `model`, `render`, `engine`, `ui`  |
| `packages/core/src/ui`           | 도구 모음, 메뉴, 대화상자, 문구            | `model`, `core`의 공개 타입과 상수 |
| `packages/react`, `packages/vue` | 수명과 속성만 잇는 얇은 어댑터             | `@tt-editor/core`                  |
| `site`                           | 소개 페이지와 사용 문서(Next.js)           | 세 패키지의 공개 API               |

지켜야 할 경계:

- `model`과 `render`는 **서버에서 실행된다.** `document`, `window`, `Node`를 쓰지 않는다. 다른
  폴더도 `import`만으로 DOM을 만지면 안 된다. `tests/unit/server-import.test.ts`가 확인한다.
- **공개 타입에 엔진과 Parchment의 타입을 넣지 않는다.** 공개 타입은 `core/editor-types.ts`,
  `core/extension.ts`, `core/command-types.ts`, `model`에 모아 두었다. 엔진 타입이 섞이면 엔진을
  고칠 때마다 사용자의 코드가 깨진다.
- `ui`는 엔진을 직접 만지지 않고 `TTEditor`의 공개 메서드와 `createUi()`가 받은 값만 쓴다.
  그래서 내장 도구 모음으로 할 수 있는 일은 사용자가 만든 도구 모음으로도 할 수 있다.
- 어댑터에 편집 기능을 넣지 않는다. 코어에 넣어야 React와 Vue가 같이 동작한다.

## 확장

기능을 더하는 길은 확장 하나다. 확장은 클래스가 아닌 평범한 객체이고, 두 부분으로 나뉜다.

- `DocumentExtension`(`model/extension.ts`): `formats`. 문서의 뜻에 관여하므로 서버에서도 쓴다.
- `Extension`(`core/extension.ts`): 위에 `commands`, `toolbar`, `shortcuts`, `setup`을 더한 것.

`formats`의 정의 하나로 다음이 모두 만들어진다. 서식마다 여러 곳을 고치지 않게 하려는 것이다.

| 쓰는 곳          | 코드                                                        |
| ---------------- | ----------------------------------------------------------- |
| 검사와 정규화    | `model/schema.ts`의 `Schema`, `parse()`                     |
| 편집 화면        | `core/formats.ts`가 Parchment blot을 만들어 등록            |
| HTML 출력        | `render/render.ts`. 편집 화면과 같은 `model/html.ts`를 쓴다 |
| 복사와 붙여넣기  | `class="tt-format-<이름>"`과 `data-tt-<이름>`을 다시 읽는다 |
| 서식을 켜는 명령 | `core/commands.ts`의 `formatCommands()`                     |

- `schemaOf(extensions)`는 목록마다 `Schema`를 한 번만 만든다. 서버가 글마다 같은 목록을 넘겨도
  다시 만들지 않는다.
- 서식은 편집기마다 따로 둔 등록부에 넣는다. 한 페이지의 편집기들이 서로 다른 확장을 쓸 수 있다.
- 이름은 문서의 속성 이름이 된다. 기본 서식이나 엔진이 이미 쓰는 이름은 `schema.ts`의
  `RESERVED_NAMES`가 막는다.
- 확장이 만든 태그와 속성은 `model/html.ts`를 거친다. 태그 이름과 속성 이름은 확장 작성자가
  정하므로 위험하면 오류를 던지고, 값에는 문서 내용이 섞이므로 위험하면 그 속성만 뺀다.
- 확장과 호스트의 함수가 던진 오류는 `guard()`가 페이지에 알리고 편집기는 계속 동작한다.
  만드는 중의 오류만 그대로 던진다.

기본 기능도 확장으로 옮기지는 않았다. 기본 서식은 문서 버전에 묶여 있고 표와 이미지는 엔진의
입력 처리와 얽혀 있어, 나눠도 빼거나 바꿔 끼울 수 없기 때문이다.

### 기본 서식을 더할 때

확장으로 충분하면 확장으로 만든다. 기본 서식은 문서 규격을 바꾸므로 문서 버전을 올려야 한다.

1. `model/types.ts`의 타입과 `model/schema.ts`의 `BUILT_IN`
2. `core/engine.ts`에 blot 등록, `core/commands.ts`와 `core/command-types.ts`에 명령
3. `render/render.ts`의 출력, `core/clipboard.ts`와 `core/office-html.ts`의 붙여넣기
4. `ui/toolbar.ts`의 도구와 `ui/messages.ts`의 한국어·영어 문구, `style.css`
5. `site/content/{en,ko}`의 `document-format.mdx`, `api.mdx`

## 한글 조합

한글은 마지막 글자가 거의 언제나 조합 중이다. 조합 중에 DOM을 바꾸면 브라우저가 확정한 글자를
엉뚱한 곳에 넣거나 두 번 넣는다. 그래서 다음 규칙을 지킨다.

- 조합 중에 들어온 명령은 거절하지 않는다. `afterComposition()`이 포커스를 빼서 조합을 확정시킨
  뒤 실행한다. 문서나 선택을 바꾸는 코드를 새로 넣을 때도 이 함수를 거친다.
- 조합 중의 `setDocument()`는 `deferred`를 돌려주고 미룬다. 확정된 글자 때문에 초안이 바뀌었으면
  덮어쓰지 않고 `conflict`를 알린다.
- 엔진의 선택은 문서에 아직 없는 조합 글자까지 센다. 밖으로는 조합을 시작한 자리를 알린다.
- 단축키는 `key`가 아니라 자판의 위치로 읽는다. 한글 자판에서는 Ctrl+B의 `key`가 `ㅠ`다.
- 조합을 확정하는 Enter는 브라우저마다 이벤트가 다르다. 구별은 `core/enter.ts`에만 둔다.

## 문서 위치와 엔진 위치

올리는 중인 이미지는 화면에는 있지만 문서에는 없다. 그래서 같은 글자의 위치가 둘로 갈린다.

- 공개 API의 위치는 모두 문서 위치다. 엔진에 넘기기 전에 `toEngineRange()`, `toEngineDelta()`로
  바꾸고, 돌려줄 때는 `images.toDocumentIndex()`로 바꾼다.
- 올라간 뒤에도 엔진 안의 값은 임시 번호 그대로 둔다. 바꾸면 실행 취소가 올리는 중이던 상태를
  되살린다. 문서로 내보낼 때만 자산 ID로 옮긴다.

## 표

셀은 `table: { id, row }`를 가진 한 줄이고, `<table>`과 `<tr>`은 셀에서 만들어 낸다.

- 표 전체를 삽입 요소 하나로 두면 셀 안의 입력, 조합, 실행 취소를 따로 만들어야 한다. 줄로 두면
  엔진의 것을 그대로 쓴다. 대신 셀에는 한 단락만 들어간다.
- 원본 Quill은 행 ID만 저장해서 이어진 두 표가 하나로 합쳐진다. 그래서 표 ID를 함께 저장한다.
- 셀 사이의 줄바꿈이 지워지면 뒤쪽 셀이 한 칸씩 밀린다. 지우는 일은 모두
  `Keyboard#deleteRange()`를 거치게 했고 `core/table.ts`가 셀의 경계를 지킨다. 새 삭제 경로를
  만들지 않는다.

## 붙여넣기와 출력의 안전

- 붙여넣은 HTML은 스크립트가 실행되지 않는 별도 문서에서 읽어 Delta로 바꾸고, 규격에 있는 서식만
  남긴다. 편집 DOM에 직접 넣지 않는다.
- HTML을 만드는 곳은 `render/render.ts`와 `model/html.ts`뿐이다. 엔진의 HTML 출력은 지웠다.
- 문서의 값은 CSS나 URL로 해석되지 않게 한다. 글꼴은 ID만, 이미지는 자산 ID만 저장하고 링크는
  정해 둔 스킴만 받는다.

## 상태와 이벤트

- `revision`은 문서가 바뀔 때마다 오르는 편집기 안의 번호다. 저장과 비우기 사이에 이어 쓴 글을
  지우지 않도록 `expectedRevision`과 비교한다.
- `change`는 바로, `statechange`는 마이크로태스크로 모아서 한 번 보낸다. 엔진은 입력 한 번에
  이벤트를 여러 번 보낸다.
- `getDocument()`는 문서 전체를 읽는다. 입력마다 부르는 코드를 넣지 않는다. 5만 자 문서에서
  입력 지연이 생긴다([testing.md](./testing.md#성능)).

## 사이트의 언어

모든 페이지는 `/en`이나 `/ko`로 시작한다. 언어가 없는 `/`로 왔을 때만 나눈다. 순서는 머리글에서 고른
언어(`language` 쿠키), 브라우저의 첫 번째 언어, 영어다. 언어가 있는 주소는 다른 언어로 보내지 않는다.
그래야 문서 링크를 주고받을 수 있다. 규칙은 [site/next.config.mjs](../site/next.config.mjs)에 있다.
