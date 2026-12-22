import Link from 'next/link';
import { FIRST_DOC } from '@/lib/docs';
import { GITHUB, type Language, pathOf, textOf } from '@/lib/site';
import { Demo } from './demo/demo';
import { EnglishHeadline } from './demo/headline-en';
import { KoreanHeadline } from './demo/headline-ko';

const TEXT = {
  en: {
    lead: 'Open source, for React, Vue or plain JavaScript. Posts are saved as JSON documents your server can validate and render.',
    start: 'Get started',
    source: 'View on GitHub',
  },
  ko: {
    lead: '게시판과 채팅에 넣는 오픈소스 에디터입니다. React, Vue와 함께 쓰거나 프레임워크 없이 쓸 수 있습니다.',
    start: '시작하기',
    source: 'GitHub에서 보기',
  },
};

export async function Home({ language }: { language: Language }) {
  const text = TEXT[language];
  const { default: Features } = await import(`@/content/${language}/home.mdx`);
  return (
    <>
      <main id="content" className="home">
        {language === 'en' ? <EnglishHeadline /> : <KoreanHeadline />}
        <p className="lead">{text.lead}</p>
        <p className="actions">
          <Link
            className="primary"
            href={pathOf(language, `/docs/${FIRST_DOC}`)}
          >
            {text.start}
          </Link>
          <a href={GITHUB}>{text.source}</a>
        </p>
        <Demo language={language} />
        <Features />
      </main>
      <footer className="bottom">
        <span>TT Editor</span>
        <a href={`${GITHUB}/blob/main/LICENSE`}>{textOf(language).license}</a>
      </footer>
    </>
  );
}
