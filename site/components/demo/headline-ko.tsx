'use client';

import { useEffect, useRef } from 'react';

const ROWS = {
  wide: ['한글이 끊기지 않는 에디터'],
  narrow: ['한글이 끊기지', '않는 에디터'],
};

const INITIALS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];

/** 한글 음절이 조합되는 과정. `한`이면 `ㅎ`, `하`, `한`이다. */
function steps(char: string): string[] {
  const code = char.charCodeAt(0) - 0xac00;
  if (code < 0 || code >= 11172) return [char];
  const final = code % 28;
  const open = String.fromCharCode(0xac00 + code - final);
  const initial = INITIALS[Math.floor(code / 588)];
  return final ? [initial, open, char] : [initial, open];
}

/** 제목을 원고지 칸에 한 글자씩, 자판으로 치듯 조합해 보인다. */
async function write(cells: HTMLElement[], signal: AbortSignal) {
  const texts = cells.map((cell) => cell.textContent ?? '');
  signal.addEventListener('abort', () => {
    cells.forEach((cell, i) => (cell.textContent = texts[i]));
  });
  for (const cell of cells) cell.textContent = '';
  for (const [i, cell] of cells.entries()) {
    cell.classList.add('composing');
    for (const step of steps(texts[i])) {
      if (signal.aborted) return;
      cell.textContent = step;
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    cell.classList.remove('composing');
  }
}

export function KoreanHeadline() {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const controller = new AbortController();
    for (const block of ref.current!.querySelectorAll('.rows')) {
      const cells = [...block.querySelectorAll<HTMLElement>('i')];
      void write(cells, controller.signal);
    }
    return () => controller.abort();
  }, []);

  return (
    <h1 className="paper" ref={ref}>
      {/* 스크린 리더에는 완성된 문장만 읽힌다. */}
      <span className="visually-hidden">{ROWS.wide.join(' ')}</span>
      {(['wide', 'narrow'] as const).map((size) => (
        <span key={size} className={`rows ${size}`} aria-hidden="true">
          {ROWS[size].map((text) => (
            <span key={text} className="row">
              {[...text].map((char, i) => (
                <i key={i}>{char}</i>
              ))}
            </span>
          ))}
        </span>
      ))}
    </h1>
  );
}
