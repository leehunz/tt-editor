import type { Language } from './site';

interface Doc {
  slug: string;
  title: Record<Language, string>;
}

interface Section {
  title: Record<Language, string>;
  docs: Doc[];
}

const doc = (slug: string, en: string, ko: string): Doc => ({
  slug,
  title: { en, ko },
});

/** 옆 목록에 보이는 순서. 글은 content/<언어>/<slug>.mdx에 있다. */
export const SECTIONS: Section[] = [
  {
    title: { en: 'Start', ko: '시작' },
    docs: [
      doc('getting-started', 'Getting started', '시작하기'),
      doc('saving-and-rendering', 'Saving and rendering', '저장과 렌더링'),
      doc('presets-and-toolbar', 'Presets and toolbar', '프리셋과 도구 모음'),
    ],
  },
  {
    title: { en: 'Features', ko: '기능' },
    docs: [
      doc('images', 'Images', '이미지'),
      doc('tables-and-pasting', 'Tables and pasting', '표와 붙여넣기'),
      doc('fonts', 'Fonts', '글꼴'),
      doc('styling-and-text', 'Styling and languages', '스타일과 언어'),
    ],
  },
  {
    title: { en: 'Extend', ko: '확장' },
    docs: [doc('extensions', 'Writing extensions', '확장 만들기')],
  },
  {
    title: { en: 'Reference', ko: '참고' },
    docs: [
      doc('api', 'API reference', 'API'),
      doc('document-format', 'Document format', '문서 형식'),
      doc(
        'migrate-from-quill',
        'Migrating from Quill',
        'Quill에서 마이그레이션',
      ),
    ],
  },
];

export const DOCS = SECTIONS.flatMap(({ docs }) => docs);
export const FIRST_DOC = DOCS[0].slug;
