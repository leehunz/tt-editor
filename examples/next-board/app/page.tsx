import Link from 'next/link';

export default function Home() {
  return (
    <p>
      <Link href="/posts/first">첫 글 보기</Link>
    </p>
  );
}
