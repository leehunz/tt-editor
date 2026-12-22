'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FIRST_DOC } from '@/lib/docs';
import { GITHUB, type Language, pathOf, textOf } from '@/lib/site';
import { Logo } from './logo';

function toggleTheme() {
  const { dataset } = document.documentElement;
  const isDark = dataset.theme
    ? dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  dataset.theme = isDark ? 'light' : 'dark';
  try {
    localStorage.setItem('theme', dataset.theme);
  } catch {
    // 저장을 막은 브라우저에서는 이 화면에서만 바뀐다.
  }
}

/** 다음에 `/`로 오면 브라우저의 언어 대신 고른 언어로 보낸다(next.config.mjs). */
function rememberLanguage(language: Language) {
  document.cookie = `language=${language}; path=/; max-age=31536000; samesite=lax`;
}

export function Header({ language }: { language: Language }) {
  const text = textOf(language);
  const path = usePathname().slice(pathOf(language).length);
  const other = language === 'en' ? 'ko' : 'en';
  return (
    <header className="top">
      <Link className="brand" href={pathOf(language)}>
        <Logo title={text.title} />
      </Link>
      <nav>
        <Link
          href={pathOf(language, `/docs/${FIRST_DOC}`)}
          aria-current={path.startsWith('/docs') || undefined}
        >
          {text.docs}
        </Link>
        <a href={GITHUB}>GitHub</a>
        {/* `<html lang>`까지 바뀌도록 페이지를 새로 불러온다. */}
        <a
          href={pathOf(other, path)}
          lang={other}
          onClick={() => rememberLanguage(other)}
        >
          {text.language}
        </a>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={text.dark}
          title={text.dark}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="8" />
            <path d="M12 4a8 8 0 0 1 0 16z" />
          </svg>
        </button>
      </nav>
    </header>
  );
}
