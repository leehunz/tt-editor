import { expect, test } from '@playwright/test';
import Delta from 'quill-delta';
import { type InsertOp, parseDocument } from '@tt-editor/core/model';
import {
  doc,
  fullDocument,
  mediaDocument,
  normalized,
} from '../fixtures/documents';
import { extensions } from '../../examples/cross-edit/src/extensions';
import { openCore } from './helpers';

const initial = normalized(...fullDocument.ops, ...mediaDocument.ops);

// 실패를 좁혀 찾을 때는 SEEDS로 다른 값을 넣어 돌린다.
const seeds = (process.env.SEEDS ?? '7,2026').split(',').map(Number);

for (const seed of seeds) {
  test(`표와 이미지를 섞어 무작위로 고쳐도 문서와 변경 기록이 맞는다 (${seed})`, async ({
    page,
  }) => {
    await openCore(page);
    const result = await page.evaluate(
      async ([start, document_]) => {
        let state = start;
        const random = (n: number) => {
          state = (state * 48271) % 2147483647;
          return state % n;
        };
        const pick = <T>(items: readonly T[]) => items[random(items.length)];
        const errors: string[] = [];
        console.error = (...args) => errors.push(JSON.stringify(args));
        window.addEventListener('error', (e) => errors.push(e.message));

        const calls: { finish(): void; fail(): void }[] = [];
        window.editor.destroy();
        const editor = window.tt.createEditor(document.querySelector('#a')!, {
          document: document_,
          extensions: window.extensions,
          fonts: ['a', 'b', 'myeongjo'].map((id) => ({
            id,
            label: id,
            family: 'serif',
          })),
          imageUrl: () => 'data:,',
          upload: () =>
            new Promise((resolve, reject) => {
              const assetId = `asset-${calls.length}`;
              calls.push({
                finish: () => resolve({ assetId }),
                fail: () => reject(new Error('실패')),
              });
            }),
        });
        window.editor = editor;
        const changes: unknown[][] = [];
        editor.on('change', ({ changeDelta }) => changes.push(changeDelta.ops));

        const root = document.querySelector<HTMLElement>(
          '#a [contenteditable]',
        )!;
        root.focus();
        const point = (): [Node, number] => {
          const nodes = [
            ...root.querySelectorAll(
              'p, td, li, h1, h2, h3, blockquote, .ql-code-block',
            ),
          ];
          const texts: Node[] = [];
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) texts.push(walker.currentNode);
          const node =
            random(3) || texts.length === 0 ? pick(nodes) : pick(texts);
          const length =
            node instanceof Text ? node.length : node.childNodes.length;
          return [node, random(length + 1)];
        };
        const paste = (html: string) => {
          const event = new Event('paste', { bubbles: true, cancelable: true });
          Object.defineProperty(event, 'clipboardData', {
            value: {
              files: [],
              getData: (type: string) => (type === 'text/html' ? html : ''),
            },
          });
          root.dispatchEvent(event);
        };
        const commands: [string, ...unknown[]][] = [
          ['bold'],
          ['link', 'https://example.com'],
          ['link', 'https://example.com', '글자'],
          ['font', 'a'],
          ['font', 'b'],
          ['font', null],
          ['header', 1],
          ['list', 'bullet'],
          ['blockquote'],
          ['codeBlock'],
          ['indent'],
          ['clearFormat'],
          ['highlight', 'yellow'],
          ['highlight', 'pink'],
          ['highlight', null],
          ['align', 'center'],
          ['align', 'right'],
          ['align', null],
          ['mention', { id: 'u1', name: '김하나' }],
          ['insertText', '가'],
          ['insertText', 'a\nb'],
          ['insertImage', 'asset', { alt: '그림', width: 20 }],
          ['updateImage', { alt: '', width: null }],
          ['insertTable', 2, 2],
          ['insertRow', 'above'],
          ['insertRow', 'below'],
          ['insertColumn', 'before'],
          ['insertColumn', 'after'],
          ['deleteRow'],
          ['deleteRow'],
          ['deleteColumn'],
          ['deleteColumn'],
          ['deleteTable'],
          ['undo'],
          ['undo'],
          ['redo'],
        ];
        const keys = ['Backspace', 'Delete', 'Enter', 'Tab', 'ArrowUp'];
        const snapshots: string[] = [];
        const log: string[] = [];
        /** 실패한 조작 직전의 상태. */
        let context = {};
        const describe = (node: Node) =>
          node instanceof Element ? node.outerHTML : `#${node.textContent}`;
        for (let i = 0; i < 600 && errors.length === 0; i += 1) {
          const from = point();
          const to = random(3) ? from : point();
          document.getSelection()!.setBaseAndExtent(...from, ...to);
          const range = [from[1], to[1]];
          const before = root.innerHTML;
          const kind = random(12);
          let action: unknown;
          if (kind < 4) {
            const key = pick(keys);
            const shiftKey = random(4) === 0;
            action = [key, shiftKey];
            root.dispatchEvent(
              new KeyboardEvent('keydown', {
                key,
                shiftKey,
                bubbles: true,
                cancelable: true,
              }),
            );
          } else if (kind === 4) {
            const html = pick([
              '<table><tr><td>1<td>2<tr><td colspan=2>3</table>',
              '<p>한 줄</p><p>두 줄</p>',
              '<p>앞</p><table><tr><td>1<td>2</table>',
              '<p style="text-align:center">가 <mark>나</mark></p><p>다</p>',
              `<h2 class="tt-format-align" data-tt-align="right" style="text-align: right">가<span class="tt-format-mention" data-tt-mention='{"id":"u1","name":"나"}'><span>@나</span></span></h2><p>다</p>`,
            ]);
            action = html;
            paste(html);
          } else if (kind === 5) {
            action = 'upload';
            editor.uploadImages([
              new File(['x'], 'a.png', { type: 'image/png' }),
            ]);
          } else if (kind === 6 && calls.length > 0) {
            action = 'settle';
            const call = pick(calls);
            if (random(4)) call.finish();
            else call.fail();
            for (let n = 0; n < 6; n += 1) await Promise.resolve();
          } else {
            const command = pick(commands);
            action = command;
            (editor.execute as any)(...command);
          }
          log.push(JSON.stringify(action));
          context = { before, range, ends: [from[0], to[0]].map(describe) };
          // 엔진은 임시 커서를 뺀 줄에 <br>을 다음 마이크로태스크에서 채운다.
          await Promise.resolve();
          // 비어 있는 줄에 <br>이 없으면 커서를 둘 수 없다.
          const hollow = root.querySelector(
            ':is(p, td, li, h1, h2, h3, blockquote, .ql-code-block):empty',
          );
          if (hollow) errors.push(`빈 요소: ${hollow.outerHTML}`);
          const current = editor.getDocument();
          const parsed = window.tt.parseDocument(current, {
            extensions: window.extensions,
          });
          if (!parsed.ok) errors.push(JSON.stringify(parsed.issues));
          else if (
            JSON.stringify(parsed.document) !== JSON.stringify(current)
          ) {
            errors.push('정규형이 아니다');
          }
          if (i % 40 === 0) {
            const host = document.createElement('div');
            document.body.append(host);
            const copy = window.tt.createEditor(host, {
              document: current,
              extensions: window.extensions,
            });
            if (
              JSON.stringify(copy.getDocument()) !== JSON.stringify(current)
            ) {
              errors.push('다시 열면 달라진다');
            }
            copy.destroy();
            host.remove();
          }
          snapshots.push(JSON.stringify(current.ops));
        }
        return {
          errors,
          context: errors.length > 0 && [...log.slice(-4), context],
          steps: log.length,
          changes,
          last: snapshots.at(-1)!,
        };
      },
      [seed, initial] as const,
    );
    expect(result.errors, JSON.stringify(result.context, null, 1)).toEqual([]);
    expect(result.steps).toBe(600);
    // 변경 이벤트만 이어 붙여도 같은 문서가 되어야 한다. 이미지의 글자 서식처럼
    // 저장할 때 빼는 것이 있으므로 정규형으로 비교한다.
    const composed = result.changes.reduce<Delta>(
      (document, ops) => document.compose(new Delta(ops as Delta['ops'])),
      new Delta(initial.ops as Delta['ops']),
    );
    const { ops } = composed as { ops: InsertOp[] };
    expect(parseDocument(doc(...ops), { extensions })).toEqual({
      ok: true,
      document: doc(...JSON.parse(result.last)),
    });
  });
}
