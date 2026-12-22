'use client';

import {
  createEmptyDocument,
  type TTDocument,
  type TTEditor as Editor,
} from '@tt-editor/core';
import '@tt-editor/core/style.css';
import { commonFonts } from '@tt-editor/core/model';
import { renderHTML } from '@tt-editor/core/render';
import { TTEditor } from '@tt-editor/react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import type { Language } from '@/lib/site';
import { EXTENSIONS } from './extensions';
import { loadWebFonts } from './fonts';
import type { Sample } from './sample';
import { english } from './sample-en';
import { korean } from './sample-ko';

const SAMPLES: Record<Language, Sample> = { en: english, ko: korean };

const TEXT = {
  en: {
    tabs: { board: 'Post', chat: 'Chat', saved: 'Saved result' },
    label: 'Demo',
    body: 'Post',
    bodyPlaceholder: 'Write something',
    toolbarHint: 'Press Alt+F10 to go to the toolbar',
    count: (all: string, visible: string) =>
      `${all} characters, ${visible} without spaces`,
    messages: 'Messages',
    message: 'Message',
    messagePlaceholder: 'Type a message',
    chatHint: 'Enter sends, Shift+Enter starts a new line',
    view: 'What readers see',
    json: 'What you store',
  },
  ko: {
    tabs: { board: '게시판', chat: '채팅', saved: '저장 결과' },
    label: '데모 종류',
    body: '본문',
    bodyPlaceholder: '내용을 입력하세요',
    toolbarHint: 'Alt+F10을 누르면 도구 모음으로 이동합니다',
    count: (all: string, visible: string) => `${all}자, 공백 제외 ${visible}자`,
    messages: '메시지',
    message: '메시지 입력',
    messagePlaceholder: '메시지를 입력하세요',
    chatHint: 'Enter로 보내고 Shift+Enter로 줄을 바꿉니다',
    view: '글 보기 화면',
    json: '저장되는 문서',
  },
};

// 데모에서 올린 이미지는 이 탭에만 있고 새로 고치면 사라진다.
const images = new Map([
  ['hangul', '/hangul.svg'],
  ['portable', '/portable.svg'],
]);
const imageUrl = (assetId: string) => images.get(assetId) ?? null;
async function upload(file: File) {
  const assetId = crypto.randomUUID();
  images.set(assetId, URL.createObjectURL(file));
  return { assetId };
}

type Tab = 'board' | 'chat' | 'saved';
const TABS: Tab[] = ['board', 'chat', 'saved'];

/** renderHTML은 검증한 문서에서 허용된 태그만 만들고 값을 이스케이프한다. */
const html = (document: TTDocument, language: Language) => ({
  __html: renderHTML(document, {
    fonts: commonFonts,
    imageUrl,
    extensions: EXTENSIONS[language],
  }),
});

function Chat({ language }: { language: Language }) {
  const text = TEXT[language];
  const list = useRef<HTMLUListElement>(null);
  const [messages, setMessages] = useState(SAMPLES[language].messages);
  useEffect(() => {
    list.current!.scrollTop = list.current!.scrollHeight;
  }, [messages]);
  return (
    <>
      <ul
        className="messages"
        ref={list}
        aria-label={text.messages}
        aria-live="polite"
      >
        {messages.map(({ document, isMine }, i) => (
          <li
            key={i}
            className={isMine ? 'mine' : undefined}
            dangerouslySetInnerHTML={html(document, language)}
          />
        ))}
      </ul>
      <TTEditor
        className="chat-editor"
        preset="chat"
        locale={language}
        ariaLabel={text.message}
        placeholder={text.messagePlaceholder}
        onSubmit={({ document, isEmpty, revision }, editor) => {
          if (isEmpty) return;
          setMessages((all) => [...all, { document, isMine: true }]);
          editor.setDocument(createEmptyDocument(), {
            expectedRevision: revision,
          });
        }}
      />
      <footer className="status">{text.chatHint}</footer>
    </>
  );
}

export function Demo({ language }: { language: Language }) {
  const text = TEXT[language];
  const { post } = SAMPLES[language];
  const [tab, setTab] = useState<Tab>('board');
  const [saved, setSaved] = useState(post);
  const [count, setCount] = useState('');
  const board = useRef<Editor>(null);

  const updateCount = (editor: Editor) => {
    const body = editor.getText().replace(/\n/g, '');
    const format = (value: string) =>
      [...value].length.toLocaleString(language);
    setCount(text.count(format(body), format(body.replace(/\s/g, ''))));
  };
  useEffect(() => {
    loadWebFonts();
    updateCount(board.current!);
  }, []);

  const select = (next: Tab) => {
    if (next === 'saved') setSaved(board.current!.getDocument());
    setTab(next);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: TABS.length - 1 }[event.key];
    if (step === undefined) return;
    const next = TABS[(TABS.indexOf(tab) + step) % TABS.length];
    select(next);
    document.getElementById(`tab-${next}`)!.focus();
  };
  const panel = (name: Tab) => ({
    id: name,
    role: 'tabpanel',
    'aria-labelledby': `tab-${name}`,
    hidden: tab !== name,
  });

  return (
    <>
      <div className="tabs" role="tablist" aria-label={text.label}>
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`tab-${name}`}
            aria-controls={name}
            aria-selected={tab === name}
            tabIndex={tab === name ? 0 : -1}
            onClick={() => select(name)}
            onKeyDown={onKeyDown}
          >
            {text.tabs[name]}
          </button>
        ))}
      </div>
      <div className="stage">
        <section className="card" {...panel('board')}>
          <TTEditor
            ref={board}
            className="board-editor"
            preset="board"
            locale={language}
            initialDocument={post}
            extensions={EXTENSIONS[language]}
            fonts={commonFonts}
            ariaLabel={text.body}
            placeholder={text.bodyPlaceholder}
            upload={upload}
            imageUrl={imageUrl}
            onChange={(_event, editor) => updateCount(editor)}
          />
          <footer className="status">
            <span>{text.toolbarHint}</span>
            <span>{count}</span>
          </footer>
        </section>
        <section className="card" {...panel('chat')}>
          <Chat language={language} />
        </section>
        <section className="card saved" {...panel('saved')}>
          <div>
            <h2>{text.view}</h2>
            <div
              className="preview"
              tabIndex={0}
              role="region"
              aria-label={text.view}
              dangerouslySetInnerHTML={html(saved, language)}
            />
          </div>
          <div>
            <h2>{text.json}</h2>
            <pre
              className="json"
              tabIndex={0}
              role="region"
              aria-label={text.json}
            >
              {JSON.stringify(saved, null, 2)}
            </pre>
          </div>
        </section>
      </div>
    </>
  );
}
