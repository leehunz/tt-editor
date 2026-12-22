import { docMetadata, docParams, DocPage } from '@/components/doc-page';
import type { Language } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = docParams;

interface Props {
  params: Promise<{ language: string; slug: string }>;
}

export async function generateMetadata({ params }: Props) {
  const { language, slug } = await params;
  return docMetadata(language as Language, slug);
}

export default async function Page({ params }: Props) {
  const { language, slug } = await params;
  return <DocPage language={language as Language} slug={slug} />;
}
