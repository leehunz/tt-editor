# 편집 엔진 (Quill 2.0.3 포크)

[Quill](https://github.com/slab/quill) `v2.0.3`
(`522fd7ee0682498516df7389bacb6f7eb6e92b77`)의 `packages/quill/src`에서 필요한
파일만 가져왔다. 라이선스는 같은 폴더의 [LICENSE](./LICENSE)다. 포크한 이유는
[docs/engine.md](../../../../docs/engine.md)에 있다.

원본과의 전체 차이는 [UPSTREAM.patch](./UPSTREAM.patch)로 관리한다. 포맷·이름
정리는 하지 않고, 바꾼 곳에는 아래 번호를 주석으로 남긴다.

| 번호 | 변경 | 이유 |
| --- | --- | --- |
| TT-P01 | 모듈을 읽을 때 `document`, `Node`, `navigator`를 쓰지 않는다 | 원본은 서버에서 import만 해도 `document is not defined`로 실패한다 |
| TT-P02 | document 리스너를 인스턴스마다 소유하고 `Quill#destroy()`를 추가했다 | 원본에는 해제 수단이 없어 떼어 낸 인스턴스도 계속 동작한다 |
| TT-P03 | 목록의 `ql-ui` 요소, `uiNode` 모듈, 체크리스트 토글을 뺐다 | 캐럿이 그 앞에 놓이면 Firefox에서 입력이 사라진다. 표시는 CSS로 그린다 |
| TT-P04 | `getSemanticHTML()`과 blot별 `html()`을 뺐다 | HTML은 `src/render`에서만 만든다. 원본 경로에는 CVE-2025-15056이 있다 |
| TT-P05 | Word 정규화가 붙여넣은 문서 안에서 노드를 만든다 | 예방 조치. 원본도 시험한 입력에서는 실행되지 않았다 |
| TT-P06 | 버전 상수와 최신 DOM 타입에 맞춘 수정 | 원본의 Babel 치환과 옛 타입에 의존하지 않기 위해서다 |
| TT-P07 | 선택 영역 삭제를 `Keyboard#deleteRange()` 한곳으로 모았다 | 키 입력, 조합, 잘라내기가 셀의 경계를 지우지 않도록 `src/core/table.ts`가 재정의한다 |
| TT-P08 | 선택을 지울 때 실제로 남는 줄의 서식을 첫 줄에 맞춘다 | 원본은 선택이 목록 줄 맨 앞에서 끝나면 앞줄을 기준으로 삼아 인용 등에 들여쓰기가 남는다 |
| TT-P09 | 빈 줄의 `<br>` 뒤에 놓인 커서를 그 줄의 위치로 읽는다 | 원본은 다음 줄로 읽어서 Tab이나 단락 서식이 엉뚱한 줄에 들어간다 |
| TT-P10 | 삽입 요소 옆 글자를 이미 옮겼으면 커서 위치를 다시 정하지 않는다 | 원본은 삽입 요소 바로 뒤에서 조합한 글자를 확정할 때 커서를 글자 앞으로 되돌려 순서가 뒤집힌다 |

가져오지 않은 것: 테마, 툴바, `formula`·`video`·`image`·`script` 서식, 표 모듈,
구문 강조. 이미지와 표는 문서 형식이 원본과 달라 `src/core`에 새로 만들었다.

## 패치 파일 갱신

`src/engine`을 고쳤으면 원본을 받아 다시 만든다.

```sh
git clone --depth 1 --branch v2.0.3 https://github.com/slab/quill.git /tmp/quill
diff -ru -x README.md -x LICENSE -x tsconfig.json -x UPSTREAM.patch \
  /tmp/quill/packages/quill/src packages/core/src/engine | grep -v '^Only in'
```

원본의 단위 테스트는 `packages/core/test/engine`에 옮겨 두었고 `npm run test:engine`으로
세 브라우저에서 실행한다. 뺀 기능의 테스트는 제외했고, 기대값을 바꾼 곳에는 같은
번호를 적었다.

테스트의 동영상 주소는 `https://v.invalid/`로 바꿨다. 원본의 `#`는 iframe이 테스트
페이지 자신을 다시 불러와 vitest가 오류로 끝난다.
