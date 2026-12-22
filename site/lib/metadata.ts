import type { Metadata } from 'next';
import { type Language, pathOf, textOf } from './site';

// Vercel이 배포한 주소. 검색 엔진과 공유 미리보기에 쓰는 전체 주소를 만든다.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export function siteMetadata(language: Language): Metadata {
  const { title, tagline, description } = textOf(language);
  const heading = `${title}: ${tagline}`;
  return {
    metadataBase: new URL(host ? `https://${host}` : 'http://localhost:3000'),
    title: { default: heading, template: `%s | ${title}` },
    description,
    alternates: {
      canonical: pathOf(language),
      languages: { en: pathOf('en'), ko: pathOf('ko'), 'x-default': '/' },
    },
    openGraph: {
      title: heading,
      description,
      siteName: title,
      type: 'website',
      images: language === 'en' ? '/screenshot.png' : '/screenshot-ko.png',
    },
  };
}
