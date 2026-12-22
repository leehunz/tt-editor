<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg" />
    <img src="docs/images/logo-light.svg" alt="TT Editor" width="320" />
  </picture>
</h1>

<p align="center">
  게시판과 채팅에 넣는 리치 텍스트 에디터 SDK. 한글이 끊기지 않습니다.
</p>

<p align="center">
  <a href="#빠른-시작">빠른 시작</a> ·
  <a href="#문서">문서</a> ·
  <a href="CHANGELOG.md">변경 이력</a> ·
  <a href="README.md">English</a>
</p>

![도구 모음과 제목, 서식 있는 글, 이미지가 보이는 TT Editor](site/public/screenshot-ko.png)

> [!NOTE]
> 아직 0.x 버전입니다. 마이너 버전이 오를 때 API가 바뀔 수 있습니다.

## 특징

- **React, Vue, 그리고 프레임워크 없이.** 컴포넌트는 TypeScript 코어 하나를 얇게 감싼 것입니다.
  한쪽에서 쓴 글이 다른 쪽에서 그대로 열립니다.
- **바로 쓸 수 있는 UI.** `board` 프리셋에는 전체 도구 모음이, `chat` 프리셋에는 Enter로 보내는
  작은 입력창이 있습니다. 도구 모음을 직접 만들 수도 있습니다.
- **끊기지 않는 한글.** 마지막 글자를 조합하는 중에 저장하거나 보내거나 서식을 바꿔도 글자가
  빠지거나 두 번 들어가지 않습니다.
- **HTML이 아니라 문서로 저장.** 글은 버전 정보가 포함된 JSON입니다. 서버에서 브라우저 없이 검증하고
  안전한 HTML로 변환합니다.
- **표, 이미지, 글꼴.** Word, Excel, Google Sheets에서 붙여넣고, 이미지는 직접 정한 저장소에 올리고,
  많이 쓰는 글꼴 목록에서 고를 수 있습니다.
- **확장.** 서식을 한 번 정의하면 편집 화면, HTML 렌더링, 복사와 붙여넣기, 문서 검증에서 모두 동작합니다.
- **접근성과 스타일.** 모든 도구를 키보드로 쓸 수 있습니다. 색상은 CSS 변수로 바꾸고 다크 모드는
  페이지 설정을 따릅니다. 한국어와 영어 문구를 기본 제공합니다.

## 빠른 시작

```sh
npm install @tt-editor/react   # 또는 @tt-editor/vue, @tt-editor/core
```

```tsx
import type { TTEditor as Editor } from '@tt-editor/core';
import '@tt-editor/core/style.css';
import { TTEditor } from '@tt-editor/react';
import { useRef } from 'react';

export function PostForm({ post }) {
  const editor = useRef<Editor>(null);
  return (
    <>
      <TTEditor
        ref={editor}
        preset="board"
        initialDocument={post.body}
        ariaLabel="본문"
      />
      <button onClick={() => save(editor.current!.getDocument())}>저장</button>
    </>
  );
}
```

서버에서는 받은 문서를 검증하고, 조회 화면은 에디터 없이 렌더링합니다.

```ts
import { parseDocument } from '@tt-editor/core/model';
import { renderHTML } from '@tt-editor/core/render';

const result = parseDocument(input, { maxLength: 50_000 });
if (!result.ok) return badRequest(result.issues);

const html = renderHTML(result.document);
```

[Vue 및 프레임워크 없는 환경의 예제](site/content/ko/getting-started.mdx)

## 패키지

| 패키지                   | 내용                                     | 서버 지원     |
| ------------------------ | ---------------------------------------- | ------------- |
| `@tt-editor/core`        | `createEditor()`와 UI                    | import만 가능 |
| `@tt-editor/core/model`  | 문서 타입, 유효성 검증, Quill Delta 변환 | 가능          |
| `@tt-editor/core/render` | HTML 및 텍스트 렌더링                    | 가능          |
| `@tt-editor/react`       | React 18 이상 컴포넌트                   | import만 가능 |
| `@tt-editor/vue`         | Vue 3.3 이상 컴포넌트                    | import만 가능 |

Vite, Next.js, Nuxt 같은 빌드 도구와 프레임워크에서 쓰는 ES 모듈입니다.

## 확장

확장은 일반 객체입니다. 형광펜과 도구 모음 버튼, 단축키를 추가하는 예제입니다.

```ts
import type { Extension } from '@tt-editor/core';

declare module '@tt-editor/core' {
  interface CommandPayloads {
    highlight: [enabled?: boolean];
  }
}

export const highlight: Extension = {
  formats: {
    highlight: {
      type: 'inline',
      tag: 'mark',
      parse: (value) => (value === true ? value : null),
    },
  },
  toolbar: [
    {
      name: 'highlight',
      label: '형광펜',
      icon: 'M4 21h16M7 14l8-9 4 4-9 8H7z',
      isActive: (editor) => !!editor.getActiveFormats().highlight,
      run: (editor) => editor.execute('highlight'),
    },
  ],
  shortcuts: {
    'Mod+Shift+H': (editor) => editor.execute('highlight'),
  },
};
```

단락 서식, 멘션 같은 삽입 요소, 명령, 이벤트 처리도 추가할 수 있습니다.
[확장 만들기](site/content/ko/extensions.mdx)를 참고하세요.

## 문서

- [시작하기](site/content/ko/getting-started.mdx)
- [저장과 렌더링](site/content/ko/saving-and-rendering.mdx)
- [프리셋과 도구 모음](site/content/ko/presets-and-toolbar.mdx)
- [이미지](site/content/ko/images.mdx), [표와 붙여넣기](site/content/ko/tables-and-pasting.mdx),
  [글꼴](site/content/ko/fonts.mdx), [스타일과 언어](site/content/ko/styling-and-text.mdx)
- [확장 만들기](site/content/ko/extensions.mdx)
- [API](site/content/ko/api.mdx), [문서 형식](site/content/ko/document-format.mdx)
- [Quill에서 마이그레이션](site/content/ko/migrate-from-quill.mdx)

예제: 저장 충돌 처리와 초안 복구 기능이 있는 [Next.js 게시판](examples/next-board), 첨부 기능이 있는
[Nuxt 채팅](examples/nuxt-chat), [React와 Vue에서 같은 글 편집하기](examples/cross-edit)

## 개발

Node.js 22.12 이상이 필요합니다.

```sh
git clone https://github.com/leehunz/tt-editor.git
cd tt-editor
npm install
npm run dev:site   # 데모가 있는 소개 페이지와 문서
npm run dev        # React와 Vue 예제
```

테스트는 다음과 같이 실행합니다.

```sh
npx playwright install chromium firefox webkit
npm test
```

기여하기 전에 [CONTRIBUTING.md](CONTRIBUTING.md)와 [구조](docs/architecture.md), [편집 엔진](docs/engine.md),
[테스트](docs/testing.md), [배포](docs/releasing.md)를 읽어 주세요.

## 라이선스

[BSD-3-Clause](LICENSE), © 2026 Hunjoo Lee. 상업용 제품에도 쓸 수 있습니다. 편집 엔진은 [Quill](https://github.com/slab/quill) 2.0.3의 일부를 수정한
것입니다. [서드파티 라이선스 고지](packages/core/THIRD_PARTY_NOTICES.md)를 참고하세요.
