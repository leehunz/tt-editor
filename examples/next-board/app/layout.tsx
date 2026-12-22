import type { ReactNode } from 'react';
import '@tt-editor/core/style.css';
import './page.css';

export const metadata = { title: 'TT Editor 게시판 예제' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
