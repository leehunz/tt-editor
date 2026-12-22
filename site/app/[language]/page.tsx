import { Home } from '@/components/home';
import type { Language } from '@/lib/site';

export default async function Page({
  params,
}: {
  params: Promise<{ language: string }>;
}) {
  return <Home language={(await params).language as Language} />;
}
