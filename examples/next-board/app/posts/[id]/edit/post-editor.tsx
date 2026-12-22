'use client';

import type { TTDocument, TTEditor as Editor } from '@tt-editor/core';
import { TTEditor } from '@tt-editor/react';
import { useEffect, useRef, useState } from 'react';
import { fonts, imageUrl } from '../../../../lib/options';
import type { Post } from '../../../../lib/store';

type Status = 'clean' | 'dirty' | 'saving' | 'saved' | 'failed' | 'conflict';

const STATUS_TEXT: Record<Status, string> = {
  clean: '',
  dirty: '저장하지 않은 변경이 있습니다.',
  saving: '저장하는 중',
  saved: '저장했습니다.',
  failed: '저장하지 못했습니다. 쓴 내용은 이 브라우저에 남아 있습니다.',
  conflict:
    '다른 곳에서 이 글을 먼저 저장했습니다. 쓴 내용은 그대로 있습니다. 어느 글을 남길지 고르세요.',
};

async function uploadImage(file: File, signal: AbortSignal) {
  const response = await fetch('/api/images', {
    method: 'POST',
    body: file,
    signal,
  });
  if (!response.ok) throw new Error(await response.text());
  return (await response.json()) as { assetId: string };
}

/** 저장하지 못한 글. 새로 고치거나 브라우저가 닫혀도 남는다. */
const draftKey = (id: string) => `draft-${id}`;

export function PostEditor({ id, post }: { id: string; post: Post }) {
  const editorRef = useRef<Editor>(null);
  const [title, setTitle] = useState(post.title);
  const [status, setStatus] = useState<Status>('clean');
  const [message, setMessage] = useState('');
  /** 이 초안이 바탕으로 삼은 서버의 글. */
  const baseRevision = useRef(post.revision);
  /** 충돌했을 때 서버에 있던 글. */
  const serverPost = useRef<Post>(null);
  const latestTitle = useRef(title);
  const isSaving = useRef(false);

  const keepDraft = () => {
    const document = editorRef.current?.getDocument();
    if (!document) return;
    const draft: Post = {
      title: latestTitle.current,
      document,
      revision: baseRevision.current,
    };
    try {
      localStorage.setItem(draftKey(id), JSON.stringify(draft));
    } catch {
      // 저장 공간이 없어도 화면의 글은 그대로이고 저장도 계속할 수 있다.
    }
  };

  const changeTitle = (value: string) => {
    latestTitle.current = value;
    setTitle(value);
  };

  /** 글자마다 전체 문서를 읽지 않도록 잠시 멈췄을 때 초안을 남긴다. */
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const markDirty = () => {
    setStatus((old) => (old === 'conflict' ? old : 'dirty'));
    clearTimeout(timer.current);
    timer.current = setTimeout(keepDraft, 300);
  };

  useEffect(() => {
    const saved = localStorage.getItem(draftKey(id));
    if (!saved) return;
    const draft = JSON.parse(saved) as Post;
    // 어댑터는 문서를 다시 검증하므로 손상된 초안이면 서버의 글이 그대로 남는다.
    if (editorRef.current?.setDocument(draft.document).status !== 'applied') {
      return;
    }
    baseRevision.current = draft.revision;
    changeTitle(draft.title);
    setStatus('dirty');
    setMessage('저장하지 못한 초안을 불러왔습니다.');
  }, [id]);

  const save = async () => {
    const editor = editorRef.current;
    // 한 번에 하나만 보내면 먼저 보낸 저장이 늦게 도착해 새 글을 덮는 일이 없다.
    if (!editor || isSaving.current) return;
    if (editor.getUploads().length > 0) {
      setMessage('이미지를 모두 올리거나 제거한 뒤 저장하세요.');
      return;
    }
    clearTimeout(timer.current);
    keepDraft();
    setMessage('');
    setStatus('saving');
    isSaving.current = true;
    const revision = editor.getRevision();
    const sent = { title: latestTitle.current, document: editor.getDocument() };
    try {
      const response = await fetch(`/api/posts/${id}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...sent, baseRevision: baseRevision.current }),
      });
      if (response.status === 409) {
        serverPost.current = await response.json();
        setStatus('conflict');
        return;
      }
      if (!response.ok) throw new Error(await response.text());
      baseRevision.current = (await response.json()).revision;
      const isLatest =
        editor.getRevision() === revision && latestTitle.current === sent.title;
      if (isLatest) localStorage.removeItem(draftKey(id));
      else keepDraft();
      // 저장하는 사이에 이어 쓴 글은 아직 저장되지 않았다.
      setStatus(isLatest ? 'saved' : 'dirty');
    } catch {
      setStatus('failed');
    } finally {
      isSaving.current = false;
    }
  };

  const keepMine = () => {
    baseRevision.current = serverPost.current!.revision;
    void save();
  };

  const takeServer = () => {
    const { title: next, document, revision } = serverPost.current!;
    editorRef.current?.setDocument(document as TTDocument);
    changeTitle(next);
    baseRevision.current = revision;
    clearTimeout(timer.current);
    localStorage.removeItem(draftKey(id));
    setMessage('');
    setStatus('clean');
  };

  return (
    <>
      <input
        className="title"
        aria-label="제목"
        placeholder="제목"
        value={title}
        onChange={(event) => {
          changeTitle(event.target.value);
          markDirty();
        }}
      />
      <TTEditor
        ref={editorRef}
        preset="board"
        initialDocument={post.document}
        ariaLabel="본문"
        placeholder="내용을 입력하세요"
        fonts={fonts}
        upload={uploadImage}
        imageUrl={imageUrl}
        onChange={(event) => event.source !== 'load' && markDirty()}
        onError={(error) => setMessage(error.message)}
      />
      <p>
        <button
          type="button"
          onClick={() => void save()}
          disabled={status === 'saving' || status === 'conflict'}
        >
          저장
        </button>{' '}
        <a href={`/posts/${id}`}>글 보기</a>
      </p>
      <p role="status">{message || STATUS_TEXT[status]}</p>
      {status === 'conflict' && (
        <p>
          <button type="button" onClick={keepMine}>
            내 글로 저장
          </button>{' '}
          <button type="button" onClick={takeServer}>
            서버의 글 불러오기
          </button>
        </p>
      )}
    </>
  );
}
