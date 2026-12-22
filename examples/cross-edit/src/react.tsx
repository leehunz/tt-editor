import type { TTDocument, TTEditor as Editor } from '@tt-editor/core';
import '@tt-editor/core/style.css';
import { renderHTML } from '@tt-editor/core/render';
import { TTEditor } from '@tt-editor/react';
import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { fonts, loadWebFonts } from './fonts';
import { imageUrl, load, save, uploadImage } from './store';

function App() {
  const editorRef = useRef<Editor>(null);
  const [initial] = useState(load);
  const [saved, setSaved] = useState<TTDocument | null>(null);
  const [changes, setChanges] = useState(0);
  const [error, setError] = useState('');

  return (
    <>
      <h1>React</h1>
      <TTEditor
        ref={editorRef}
        preset="board"
        initialDocument={initial}
        ariaLabel="본문"
        placeholder="내용을 입력하세요"
        fonts={fonts}
        upload={uploadImage}
        imageUrl={imageUrl}
        onChange={() => setChanges((count) => count + 1)}
        onError={(e) => setError(e.message)}
      />
      <p>
        <button
          type="button"
          onClick={() => {
            if (!editorRef.current) return;
            if (editorRef.current.getUploads().length > 0) {
              setError('이미지를 모두 올리거나 제거한 뒤 저장하세요.');
              return;
            }
            setError('');
            const document = editorRef.current.getDocument();
            save(document);
            setSaved(document);
          }}
        >
          저장
        </button>{' '}
        변경 <output id="changes">{changes}</output>회
      </p>
      {error && <p role="alert">{error}</p>}
      {saved && (
        <section
          className="preview"
          aria-label="저장된 글"
          // renderHTML은 검증한 문서에서 허용된 태그만 만들고 값을 이스케이프한다.
          dangerouslySetInnerHTML={{
            __html: renderHTML(saved, { imageUrl, fonts }),
          }}
        />
      )}
    </>
  );
}

loadWebFonts();
createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
