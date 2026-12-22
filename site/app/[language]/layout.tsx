import type { ReactNode } from 'react';
import { Document } from '@/components/document';
import { siteMetadata } from '@/lib/metadata';
import { type Language, LANGUAGES } from '@/lib/site';

// `/`는 next.config.mjs의 redirects가 브라우저의 언어에 맞춰 보낸다.
export const dynamicParams = false;
export const generateStaticParams = () =>
  LANGUAGES.map((language) => ({ language }));

type Params = Promise<{ language: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  return siteMetadata((await params).language as Language);
}

export default async function Layout({
  children,
  params,
}: {
  children: ReactNode;
  params: Params;
}) {
  const language = (await params).language as Language;
  return <Document language={language}>{children}</Document>;
}
