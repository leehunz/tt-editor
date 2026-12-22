import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import type { ReactNode } from 'react';
import { type Language, textOf } from '@/lib/site';
import { Header } from './header';
import './site.css';

/** 화면이 그려지기 전에 고른 색을 적용해 깜박이지 않게 한다. */
const THEME = `try{const t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch{}`;

const FONT =
  'https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css';

export function Document({
  language,
  children,
}: {
  language: Language;
  children: ReactNode;
}) {
  return (
    <html lang={language} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
        <link rel="stylesheet" href={FONT} precedence="default" />
      </head>
      <body>
        <a className="skip" href="#content">
          {textOf(language).skip}
        </a>
        <Header language={language} />
        {children}
        {/* 수집 스크립트는 Vercel이 배포한 곳에만 있다. */}
        {process.env.VERCEL && (
          <>
            <Analytics />
            <SpeedInsights />
          </>
        )}
      </body>
    </html>
  );
}
