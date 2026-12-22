import Delta from 'quill-delta';
import Editor from '../../../src/engine/core/editor.js';
import Block from '../../../src/engine/blots/block.js';
import { Range } from '../../../src/engine/core/selection.js';
import Scroll from '../../../src/engine/blots/scroll.js';
import { Registry } from 'parchment';
import Text from '../../../src/engine/blots/text.js';
import Emitter from '../../../src/engine/core/emitter.js';
import Break from '../../../src/engine/blots/break.js';
import { describe, expect, test } from 'vitest';
import { createRegistry } from '../__helpers__/factory.js';
import List, { ListContainer } from '../../../src/engine/formats/list.js';
import Bold from '../../../src/engine/formats/bold.js';
import Image from '@fixtures/image.js';
import Link from '../../../src/engine/formats/link.js';
import { FontClass } from '../../../src/engine/formats/font.js';
import Header from '../../../src/engine/formats/header.js';
import Italic from '../../../src/engine/formats/italic.js';
import { AlignClass } from '../../../src/engine/formats/align.js';
import Video from '@fixtures/video.js';
import Strike from '../../../src/engine/formats/strike.js';
import Underline from '../../../src/engine/formats/underline.js';
import CodeBlock, { CodeBlockContainer } from '../../../src/engine/formats/code.js';
import { SizeClass } from '../../../src/engine/formats/size.js';
import Blockquote from '../../../src/engine/formats/blockquote.js';
import IndentClass from '../../../src/engine/formats/indent.js';
import { ColorClass } from '../../../src/engine/formats/color.js';
import Quill from '../../../src/engine/core.js';
import { normalizeHTML } from '../__helpers__/utils.js';

const createEditor = (htmlOrContents: string | Delta) => {
  const container = document.createElement('div');
  if (typeof htmlOrContents === 'string') {
    container.innerHTML = normalizeHTML(htmlOrContents);
  }
  document.body.appendChild(container);
  const quill = new Quill(container, {
    registry: createRegistry([
      ListContainer,
      List,
      IndentClass,
      Bold,
      Image,
      ColorClass,
      Link,
      FontClass,
      Header,
      Italic,
      AlignClass,
      Video,
      Strike,
      Underline,
      CodeBlock,
      CodeBlockContainer,
      Blockquote,
      SizeClass,
    ]),
  });
  if (typeof htmlOrContents !== 'string') {
    quill.setContents(htmlOrContents);
  }
  return quill.editor;
};

describe('Editor', () => {
  describe('insert', () => {
    test('text', () => {
      const editor = createEditor('<p><strong>0123</strong></p>');
      editor.insertText(2, '!!');
      expect(editor.getDelta()).toEqual(
        new Delta().insert('01!!23', { bold: true }).insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p><strong>01!!23</strong></p>',
      );
    });

    test('embed', () => {
      const editor = createEditor('<p><strong>0123</strong></p>');
      editor.insertEmbed(2, 'image', '/assets/favicon.png');
      expect(editor.getDelta()).toEqual(
        new Delta()
          .insert('01', { bold: true })
          .insert({ image: '/assets/favicon.png' }, { bold: true })
          .insert('23', { bold: true })
          .insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p><strong>01<img src="/assets/favicon.png">23</strong></p>',
      );
    });

    test('on empty line', () => {
      const editor = createEditor('<p>0</p><p><br></p><p>3</p>');
      editor.insertText(2, '!');
      expect(editor.getDelta()).toEqual(new Delta().insert('0\n!\n3\n'));
      expect(editor.scroll.domNode).toEqualHTML('<p>0</p><p>!</p><p>3</p>');
    });

    test('end of document', () => {
      const editor = createEditor('<p>Hello</p>');
      editor.insertText(6, 'World!');
      expect(editor.getDelta()).toEqual(new Delta().insert('Hello\nWorld!\n'));
      expect(editor.scroll.domNode).toEqualHTML('<p>Hello</p><p>World!</p>');
    });

    test('end of document with newline', () => {
      const editor = createEditor('<p>Hello</p>');
      editor.insertText(6, 'World!\n');
      expect(editor.getDelta()).toEqual(new Delta().insert('Hello\nWorld!\n'));
      expect(editor.scroll.domNode).toEqualHTML('<p>Hello</p><p>World!</p>');
    });

    test('embed at end of document with newline', () => {
      const editor = createEditor('<p>Hello</p>');
      editor.insertEmbed(6, 'image', '/assets/favicon.png');
      expect(editor.getDelta()).toEqual(
        new Delta()
          .insert('Hello\n')
          .insert({ image: '/assets/favicon.png' })
          .insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>Hello</p><p><img src="/assets/favicon.png"></p>',
      );
    });

    test('newline splitting', () => {
      const editor = createEditor('<p><strong>0123</strong></p>');
      editor.insertText(2, '\n');
      expect(editor.getDelta()).toEqual(
        new Delta()
          .insert('01', { bold: true })
          .insert('\n')
          .insert('23', { bold: true })
          .insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML(`
        <p><strong>01</strong></p>
        <p><strong>23</strong></p>`);
    });

    test('prepend newline', () => {
      const editor = createEditor('<p><strong>0123</strong></p>');
      editor.insertText(0, '\n');
      expect(editor.getDelta()).toEqual(
        new Delta().insert('\n').insert('0123', { bold: true }).insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML(`
        <p><br></p>
        <p><strong>0123</strong></p>`);
    });

    test('append newline', () => {
      const editor = createEditor('<p><strong>0123</strong></p>');
      editor.insertText(4, '\n');
      expect(editor.getDelta()).toEqual(
        new Delta().insert('0123', { bold: true }).insert('\n\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML(`
        <p><strong>0123</strong></p>
        <p><br></p>`);
    });

    test('multiline text', () => {
      const editor = createEditor('<p><strong>0123</strong></p>');
      editor.insertText(2, '\n!!\n!!\n');
      expect(editor.getDelta()).toEqual(
        new Delta()
          .insert('01', { bold: true })
          .insert('\n')
          .insert('!!', { bold: true })
          .insert('\n')
          .insert('!!', { bold: true })
          .insert('\n')
          .insert('23', { bold: true })
          .insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML(`
        <p><strong>01</strong></p>
        <p><strong>!!</strong></p>
        <p><strong>!!</strong></p>
        <p><strong>23</strong></p>`);
    });

    test('multiple newlines', () => {
      const editor = createEditor('<p><strong>0123</strong></p>');
      editor.insertText(2, '\n\n');
      expect(editor.getDelta()).toEqual(
        new Delta()
          .insert('01', { bold: true })
          .insert('\n\n')
          .insert('23', { bold: true })
          .insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML(`
        <p><strong>01</strong></p>
        <p><br></p>
        <p><strong>23</strong></p>`);
    });

    test('text removing formatting', () => {
      const editor = createEditor('<p><s>01</s></p>');
      editor.insertText(2, '23', { bold: false, strike: false });
      expect(editor.getDelta()).toEqual(
        new Delta().insert('01', { strike: true }).insert('23\n'),
      );
    });
  });

  describe('delete', () => {
    test('inner node', () => {
      const editor = createEditor('<p><strong><em>0123</em></strong></p>');
      editor.deleteText(1, 2);
      expect(editor.getDelta()).toEqual(
        new Delta().insert('03', { bold: true, italic: true }).insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p><strong><em>03</em></strong></p>',
      );
    });

    test('parts of multiple lines', () => {
      const editor = createEditor('<p><em>0123</em></p><p><em>5678</em></p>');
      editor.deleteText(2, 5);
      expect(editor.getDelta()).toEqual(
        new Delta().insert('0178', { italic: true }).insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML('<p><em>0178</em></p>');
    });

    test('entire line keeping newline', () => {
      const editor = createEditor('<p><strong><em>0123</em></strong></p>');
      editor.deleteText(0, 4);
      expect(editor.getDelta()).toEqual(new Delta().insert('\n'));
      expect(editor.scroll.domNode).toEqualHTML('<p><br></p>');
    });

    test('newline', () => {
      const editor = createEditor('<p><em>0123</em></p><p><em>5678</em></p>');
      editor.deleteText(4, 1);
      expect(editor.getDelta()).toEqual(
        new Delta().insert('01235678', { italic: true }).insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML('<p><em>01235678</em></p>');
    });

    test('entire document', () => {
      const editor = createEditor('<p><strong><em>0123</em></strong></p>');
      editor.deleteText(0, 5);
      expect(editor.getDelta()).toEqual(new Delta().insert('\n'));
      expect(editor.scroll.domNode).toEqualHTML('<p><br></p>');
    });

    test('multiple complete lines', () => {
      const editor = createEditor(
        '<p><em>012</em></p><p><em>456</em></p><p><em>890</em></p>',
      );
      editor.deleteText(0, 8);
      expect(editor.getDelta()).toEqual(
        new Delta().insert('890', { italic: true }).insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML('<p><em>890</em></p>');
    });
  });

  describe('format', () => {
    test('line', () => {
      const editor = createEditor('<p>0123</p>');
      editor.formatLine(1, 1, { header: 1 });
      expect(editor.scroll.domNode).toEqualHTML('<h1>0123</h1>');
    });
  });

  describe('removeFormat', () => {
    test('unwrap', () => {
      const editor = createEditor('<p>0<em>12</em>3</p>');
      editor.removeFormat(1, 2);
      expect(editor.scroll.domNode).toEqualHTML('<p>0123</p>');
    });

    test('split inline', () => {
      const editor = createEditor('<p>0<strong><em>12</em></strong>3</p>');
      editor.removeFormat(1, 1);
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>01<strong><em>2</em></strong>3</p>',
      );
    });

    test('partial line', () => {
      const editor = createEditor(
        '<h1>01</h1><ol><li data-list="ordered">34</li></ol>',
      );
      editor.removeFormat(1, 3);
      expect(editor.scroll.domNode).toEqualHTML('<p>01</p><p>34</p>');
    });

    test('remove embed', () => {
      const editor = createEditor('<p>0<img src="/assets/favicon.png">2</p>');
      editor.removeFormat(1, 1);
      expect(editor.scroll.domNode).toEqualHTML('<p>02</p>');
    });

    test('combined', () => {
      const editor = createEditor(
        `
        <h1>01<img src="/assets/favicon.png">3</h1>
        <ol>
          <li data-list="ordered">5<strong>6<em>78</em>9</strong>0</li>
        </ol>
      `,
      );
      editor.removeFormat(1, 7);
      expect(editor.scroll.domNode).toEqualHTML(`
        <p>013</p>
        <p>567<strong><em>8</em>9</strong>0</p>
      `);
    });

    test('end of document', () => {
      const editor = createEditor(
        `
        <ol>
          <li data-list="ordered">0123</li>
          <li data-list="ordered">5678</li>
        </ol>
      `,
      );
      editor.removeFormat(0, 12);
      expect(editor.scroll.domNode).toEqualHTML(`
        <p>0123</p>
        <p>5678</p>
      `);
    });
  });

  describe('applyDelta', () => {
    test('insert', () => {
      const editor = createEditor('<p></p>');
      editor.applyDelta(new Delta().insert('01'));
      expect(editor.scroll.domNode).toEqualHTML('<p>01</p>');
    });

    test('attributed insert', () => {
      const editor = createEditor('<p>0123</p>');
      editor.applyDelta(new Delta().retain(2).insert('|', { bold: true }));
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>01<strong>|</strong>23</p>',
      );
    });

    test('format', () => {
      const editor = createEditor('<p>01</p>');
      editor.applyDelta(new Delta().retain(2, { bold: true }));
      expect(editor.scroll.domNode).toEqualHTML('<p><strong>01</strong></p>');
    });

    test('discontinuous formats', () => {
      const editor = createEditor('');
      const delta = new Delta()
        .insert('ab', { bold: true })
        .insert('23\n45')
        .insert('cd', { bold: true });
      editor.applyDelta(delta);
      expect(editor.scroll.domNode).toEqualHTML(
        '<p><strong>ab</strong>23</p><p>45<strong>cd</strong></p>',
      );
    });

    test('unformatted insert', () => {
      const editor = createEditor('<p><em>01</em></p>');
      editor.applyDelta(new Delta().retain(1).insert('|'));
      expect(editor.scroll.domNode).toEqualHTML('<p><em>0</em>|<em>1</em></p>');
    });

    test('insert at format boundary', () => {
      const editor = createEditor('<p><em>0</em><u>1</u></p>');
      editor.applyDelta(new Delta().retain(1).insert('|', { strike: true }));
      expect(editor.scroll.domNode).toEqualHTML(
        '<p><em>0</em><s>|</s><u>1</u></p>',
      );
    });

    test('unformatted newline', () => {
      const editor = createEditor('<h1>01</h1>');
      editor.applyDelta(new Delta().retain(2).insert('\n'));
      expect(editor.scroll.domNode).toEqualHTML('<p>01</p><h1><br></h1>');
    });

    test('formatted embed', () => {
      const editor = createEditor('');
      editor.applyDelta(
        new Delta().insert({ image: '/assets/favicon.png' }, { italic: true }),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p><em><img src="/assets/favicon.png"></em></p>',
      );
    });

    test('insert text before block embed', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(new Delta().retain(5).insert('5678'));
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123</p><p>5678</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
    });

    test('insert attributed text before block embed', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(new Delta().retain(5).insert('5678', { bold: true }));
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123</p><p><strong>5678</strong></p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
    });

    test('insert text with newline before block embed', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(new Delta().retain(5).insert('5678\n'));
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123</p><p>5678</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
    });

    test('insert formatted lines before block embed', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(
        new Delta().retain(5).insert('a\nb').insert('\n', { header: 1 }),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123</p><p>a</p><h1>b</h1><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
    });

    test('insert attributed text with newline before block embed', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(
        new Delta().retain(5).insert('5678', { bold: true }).insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123</p><p><strong>5678</strong></p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
    });

    test('multiple inserts and deletes', () => {
      const editor = createEditor('<p>0123</p>');
      editor.applyDelta(
        new Delta()
          .retain(1)
          .insert('a')
          .delete(2)
          .insert('cd')
          .delete(1)
          .insert('efg'),
      );
      expect(editor.scroll.domNode).toEqualHTML('<p>0acdefg</p>');
    });

    test('insert text with delete in existing block', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(
        new Delta()
          .retain(4)
          .insert('abc')
          // Retain newline at end of block being inserted into.
          .retain(1)
          .delete(1),
      );
      expect(editor.scroll.domNode).toEqualHTML('<p>0123abc</p>');
    });

    test('insert text with delete before block embed', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(
        new Delta()
          .retain(5)
          // Explicit newline required to maintain correct index calculation for the delete.
          .insert('abc\n')
          .delete(1),
      );
      expect(editor.scroll.domNode).toEqualHTML('<p>0123</p><p>abc</p>');
    });

    test('insert inline embed with delete in existing block', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(
        new Delta()
          .retain(4)
          .insert({ image: '/assets/favicon.png' })
          // Retain newline at end of block being inserted into.
          .retain(1)
          .delete(1),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123<img src="/assets/favicon.png"></p>',
      );
    });

    test('insert inline embed with delete before block embed', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(
        new Delta()
          .retain(5)
          .insert({ image: '/assets/favicon.png' })
          // Explicit newline required to maintain correct index calculation for the delete.
          .insert('\n')
          .delete(1),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123</p><p><img src="/assets/favicon.png"></p>',
      );
    });

    test('insert inline embed with delete before block embed using delete op first', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(
        new Delta()
          .retain(5)
          .delete(1)
          .insert({ image: '/assets/favicon.png' })
          // Explicit newline required to maintain correct index calculation for the delete.
          .insert('\n'),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123</p><p><img src="/assets/favicon.png"></p>',
      );
    });

    test('insert inline embed and text with delete before block embed', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(
        new Delta()
          .retain(5)
          .insert({ image: '/assets/favicon.png' })
          // Explicit newline required to maintain correct index calculation for the delete.
          .insert('abc\n')
          .delete(1),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123</p><p><img src="/assets/favicon.png">abc</p>',
      );
    });

    test('insert inline embed to the middle of formatted content', () => {
      const editor = createEditor('<p><strong>0123</strong></p>');
      editor.applyDelta(
        new Delta().retain(2).insert({ image: '/assets/favicon.png' }),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p><strong>01</strong><img src="/assets/favicon.png"><strong>23</strong></p>',
      );
    });

    test('insert inline embed between plain text and formatted content', () => {
      const editor = createEditor('<p>a<strong>b</strong></p>');
      editor.applyDelta(new Delta().retain(1).insert({ image: 'https://v.invalid/#' }));
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>a<img src="https://v.invalid/#"><strong>b</strong></p>',
      );
    });

    test('prepend inline embed to another inline embed with same attributes', () => {
      const editor = createEditor('<p><img src="https://v.invalid/#" alt="hi"/></p>');
      editor.applyDelta(new Delta().insert({ image: 'https://v.invalid/#' }, { alt: 'hi' }));
      expect(editor.scroll.domNode).toEqualHTML(
        '<p><img src="https://v.invalid/#" alt="hi"><img src="https://v.invalid/#" alt="hi"></p>',
      );
    });

    test('insert block embed with delete before block embed', () => {
      const editor = createEditor(
        '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
      editor.applyDelta(
        new Delta().retain(5).insert({ video: 'https://v.invalid/#changed' }).delete(1),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123</p><iframe src="https://v.invalid/#changed" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>',
      );
    });

    test('deletes block embed and appends text', () => {
      const editor = createEditor(
        `<p><br></p><iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe><p>b</p>`,
      );
      editor.applyDelta(new Delta().retain(1).insert('a').delete(1));
      expect(editor.scroll.domNode).toEqualHTML('<p><br></p><p>ab</p>');
    });

    test('multiple delete block embed and append texts', () => {
      const editor = createEditor(
        `<p><br></p><iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe><iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe><p>b</p>`,
      );
      editor.applyDelta(
        new Delta().retain(1).insert('a').delete(1).insert('!').delete(1),
      );
      expect(editor.scroll.domNode).toEqualHTML('<p><br></p><p>a!b</p>');
    });

    test('multiple nonconsecutive delete block embed and append texts', () => {
      const editor = createEditor(
        `<p><br></p>
         <iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe>
         <p>a</p>
         <iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe>
         <p>bb</p>
         <iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe>
         <p>ccc</p>
         <iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe>
         <p>dddd</p>`,
      );
      const old = editor.getDelta();
      const delta = new Delta()
        .retain(1)
        .insert('1')
        .delete(1)
        .retain(2)
        .insert('2')
        .delete(1)
        .retain(3)
        .insert('3')
        .delete(1)
        .retain(4)
        .insert('4')
        .delete(1);
      editor.applyDelta(delta);
      expect(editor.getDelta()).toEqual(old.compose(delta));
      expect(editor.scroll.domNode).toEqualHTML(
        '<p><br></p><p>1a</p><p>2bb</p><p>3ccc</p><p>4dddd</p>',
      );
    });

    describe('block embed', () => {
      test('improper block embed insert', () => {
        const editor = createEditor('<p>0123</p>');
        editor.applyDelta(new Delta().retain(2).insert({ video: 'https://v.invalid/#' }));
        expect(editor.scroll.domNode).toEqualHTML(
          '<p>01</p><iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe><p>23</p>',
        );
      });

      describe('insert and delete', () => {
        test('prepend', () => {
          const editor = createEditor('<p>0123</p>');
          editor.applyDelta(new Delta().insert({ video: 'https://v.invalid/#' }).delete(2));
          expect(editor.scroll.domNode).toEqualHTML(
            '<iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe><p>23</p>',
          );
        });

        test('insert to the middle of text', () => {
          const editor = createEditor(`<p>abc</p>`);
          editor.applyDelta(
            new Delta().retain(1).insert({ video: 'https://v.invalid/#' }).delete(2),
          );
          expect(editor.scroll.domNode).toEqualHTML(
            '<p>a</p><iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe><p><br></p>',
          );
        });

        test('insert after \\n', () => {
          const editor = createEditor(`<p>a</p><p>cda</p>`);
          editor.applyDelta(
            new Delta().retain(2).insert({ video: 'https://v.invalid/#' }).delete(2),
          );
          expect(editor.scroll.domNode).toEqualHTML(
            '<p>a</p><iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe><p>a</p>',
          );
        });

        test('insert after an inline embed', () => {
          const editor = createEditor(
            `<p><img src="/assets/favicon.png"></p><p>abc</p>`,
          );
          editor.applyDelta(
            new Delta().retain(1).insert({ video: 'https://v.invalid/#' }).delete(2),
          );
          expect(editor.scroll.domNode).toEqualHTML(
            '<p><img src="/assets/favicon.png"></p><iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe><p>bc</p>',
          );
        });

        test('insert after a block embed', () => {
          const editor = createEditor(
            `<iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe><p>abc</p>`,
          );
          editor.applyDelta(
            new Delta().retain(1).insert({ video: 'https://v.invalid/#' }).delete(2),
          );
          expect(editor.scroll.domNode).toEqualHTML(
            '<iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe><iframe class="ql-video" frameborder="0" allowfullscreen="true" src="https://v.invalid/#"></iframe><p>c</p>',
          );
        });
      });

      test('append formatted block embed', () => {
        const editor = createEditor('<p>0123</p><p><br></p>');
        editor.applyDelta(
          new Delta().retain(5).insert({ video: 'https://v.invalid/#' }, { align: 'right' }),
        );
        expect(editor.scroll.domNode).toEqualHTML(
          '<p>0123</p><iframe src="https://v.invalid/#" class="ql-video ql-align-right" frameborder="0" allowfullscreen="true"></iframe><p><br></p>',
        );
      });
    });

    test('append', () => {
      const editor = createEditor('<p>0123</p>');
      editor.applyDelta(new Delta().retain(5).insert('5678'));
      expect(editor.scroll.domNode).toEqualHTML('<p>0123</p><p>5678</p>');
    });

    test('append newline', () => {
      const editor = createEditor('<p>0123</p>');
      editor.applyDelta(new Delta().retain(5).insert('\n', { header: 2 }));
      expect(editor.scroll.domNode).toEqualHTML('<p>0123</p><h2><br></h2>');
    });

    test('append text with newline', () => {
      const editor = createEditor('<p>0123</p>');
      editor.applyDelta(
        new Delta().retain(5).insert('5678').insert('\n', { header: 2 }),
      );
      expect(editor.scroll.domNode).toEqualHTML('<p>0123</p><h2>5678</h2>');
    });

    test('append non-isolated newline', () => {
      const editor = createEditor('<p>0123</p>');
      editor.applyDelta(new Delta().retain(5).insert('5678\n', { header: 2 }));
      expect(editor.scroll.domNode).toEqualHTML('<p>0123</p><h2>5678</h2>');
    });

    test('eventual append', () => {
      const editor = createEditor('<p>0123</p>');
      editor.applyDelta(
        new Delta()
          .retain(2)
          .insert('ab\n', { header: 1 })
          .retain(3)
          .insert('cd\n', { header: 2 }),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<h1>01ab</h1><p>23</p><h2>cd</h2>',
      );
    });

    test('append text, embed and newline', () => {
      const editor = createEditor('<p>0123</p>');
      editor.applyDelta(
        new Delta()
          .retain(5)
          .insert('5678')
          .insert({ image: '/assets/favicon.png' })
          .insert('\n', { header: 2 }),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123</p><h2>5678<img src="/assets/favicon.png"></h2>',
      );
    });

    test('append multiple lines', () => {
      const editor = createEditor('<p>0123</p>');
      editor.applyDelta(
        new Delta()
          .retain(5)
          .insert('56')
          .insert('\n', { header: 1 })
          .insert('89')
          .insert('\n', { header: 2 }),
      );
      expect(editor.scroll.domNode).toEqualHTML(
        '<p>0123</p><h1>56</h1><h2>89</h2>',
      );
    });

    test('code block', () => {
      const editor = createEditor(
        '<p>0</p><div class="ql-code-block-container"><div class="ql-code-block">1</div><div class="ql-code-block">23</div></div><p><br></p>',
      );
      editor.applyDelta(new Delta().delete(4).retain(1).delete(2));
      expect(editor.scroll.domNode.innerHTML).toEqual('<p>2</p>');
    });

    test('prepending bold with a newline and unformatted text', () => {
      const editor = createEditor('<p><strong>a</strong></p>');
      editor.applyDelta(new Delta().insert('\n1'));
      expect(editor.scroll.domNode).toEqualHTML(
        '<p><br></p><p>1<strong>a</strong></p>',
      );
    });
  });

  describe('insertContents', () => {
    const video =
      '<iframe src="https://v.invalid/#" class="ql-video" frameborder="0" allowfullscreen="true"></iframe>';

    test('ignores empty delta', () => {
      const editor = createEditor('<p>1</p>');
      editor.insertContents(0, new Delta());
      expect(editor.getDelta().ops).toEqual([{ insert: '1\n' }]);

      editor.insertContents(0, new Delta().retain(100));
      expect(editor.getDelta().ops).toEqual([{ insert: '1\n' }]);
    });

    test('prepend to paragraph', () => {
      const editor = createEditor('<p>2</p>');
      editor.insertContents(0, new Delta().insert('1'));
      expect(editor.getDelta().ops).toEqual([{ insert: '12\n' }]);

      editor.insertContents(
        0,
        new Delta()
          .insert('a', { bold: true })
          .insert('\n', { header: 1 })
          .insert('b', { bold: true }),
      );

      expect(editor.getDelta().ops).toEqual([
        { insert: 'a', attributes: { bold: true } },
        { insert: '\n', attributes: { header: 1 } },
        { insert: 'b', attributes: { bold: true } },
        { insert: '12\n' },
      ]);
    });

    test('prepend to list item', () => {
      const editor = createEditor('<ol><li data-list="bullet">2</li></ol>');
      editor.insertContents(0, new Delta().insert('1'));
      expect(editor.getDelta().ops).toEqual([
        { insert: '12' },
        { insert: '\n', attributes: { list: 'bullet' } },
      ]);

      editor.insertContents(
        0,
        new Delta()
          .insert('a', { bold: true })
          .insert('\n', { header: 1 })
          .insert('b', { bold: true }),
      );

      expect(editor.getDelta().ops).toEqual([
        { insert: 'a', attributes: { bold: true } },
        { insert: '\n', attributes: { header: 1 } },
        { insert: 'b', attributes: { bold: true } },
        { insert: '12' },
        { insert: '\n', attributes: { list: 'bullet' } },
      ]);
    });

    test('insert before formatting', () => {
      class MyBlot extends Block {
        static className = 'my-blot';
        static blotName = 'my-blot';

        formatAt(index: number, length: number, name: string, value: string) {
          super.formatAt(index, length, name, value);
          if (name === 'test-style' && !!this.prev) {
            this.domNode.setAttribute('test-style', value);
          }
        }
      }

      const registry = new Registry();
      registry.register(MyBlot, Block, Break, Text);
      const editor = new Editor(
        new Scroll(registry, document.createElement('div'), {
          emitter: new Emitter(),
        }),
      );

      editor.insertContents(
        0,
        new Delta()
          .insert('\n')
          .insert('hi')
          .insert('\n', { 'my-blot': true, 'test-style': 'random' }),
      );
      expect(editor.scroll.domNode.innerHTML).toContain('test-style="random"');
    });

    describe('prepend to block embed', () => {
      test('without ending with \\n', () => {
        const editor = createEditor(`${video}`);
        editor.insertContents(0, new Delta().insert('a'));
        expect(editor.getDelta().ops).toEqual([
          { insert: 'a\n' },
          { insert: { video: 'https://v.invalid/#' } },
        ]);
      });

      test('empty first line', () => {
        const editor = createEditor(`<p></p>${video}`);
        editor.insertContents(1, new Delta().insert('\nworld\n'));
        expect(editor.getDelta().ops).toEqual([
          { insert: '\n\nworld\n' },
          { insert: { video: 'https://v.invalid/#' } },
        ]);
      });

      test('multiple lines', () => {
        const editor = createEditor(`${video}`);
        editor.insertContents(
          0,
          new Delta().insert('a').insert('\n', { header: 1 }),
        );
        expect(editor.getDelta().ops).toEqual([
          { insert: 'a' },
          { insert: '\n', attributes: { header: 1 } },
          { insert: { video: 'https://v.invalid/#' } },
        ]);
      });
    });

    describe('append', () => {
      test('appends to editor', () => {
        const editor = createEditor('<p>1</p>');
        editor.insertContents(2, new Delta().insert('a'));
        expect(editor.getDelta().ops).toEqual([{ insert: '1\na\n' }]);
        editor.insertContents(
          4,
          new Delta().insert('b').insert('\n', { header: 1 }),
        );
        expect(editor.getDelta().ops).toEqual([
          { insert: '1\na\nb' },
          { insert: '\n', attributes: { header: 1 } },
        ]);
      });

      test('appends to paragraph', () => {
        const editor = createEditor('<p>1</p><p>2</p>');
        editor.insertContents(2, new Delta().insert('a'));
        expect(editor.getDelta().ops).toEqual([{ insert: '1\na2\n' }]);
        editor.insertContents(
          2,
          new Delta().insert('b').insert('\n', { header: 1 }),
        );
        expect(editor.getDelta().ops).toEqual([
          { insert: '1\nb' },
          { insert: '\n', attributes: { header: 1 } },
          { insert: 'a2\n' },
        ]);
      });

      test('appends to block embed', () => {
        const editor = createEditor(`${video}<p>2</p>`);
        editor.insertContents(1, new Delta().insert('1'));
        expect(editor.getDelta().ops).toEqual([
          { insert: { video: 'https://v.invalid/#' } },
          { insert: '12\n' },
        ]);
        editor.insertContents(
          1,
          new Delta().insert('b').insert('\n', { header: 1 }),
        );
        expect(editor.getDelta().ops).toEqual([
          { insert: { video: 'https://v.invalid/#' } },
          { insert: 'b' },
          { insert: '\n', attributes: { header: 1 } },
          { insert: '12\n' },
        ]);
      });
    });

    test('prepends a formatted block embed', () => {
      const editor = createEditor(`<p></p>`);
      editor.insertContents(
        0,
        new Delta().insert({ video: 'https://v.invalid/#' }, { width: '300' }),
      );
      expect(editor.getDelta().ops).toEqual([
        { insert: { video: 'https://v.invalid/#' }, attributes: { width: '300' } },
        { insert: '\n' },
      ]);
    });

    test('prepends two formatted block embeds', () => {
      const editor = createEditor(`<p></p>`);
      editor.insertContents(
        0,
        new Delta()
          .insert({ video: 'https://v.invalid/#' }, { width: '300' })
          .insert({ video: 'https://v.invalid/#' }, { width: '600' }),
      );
      expect(editor.getDelta().ops).toEqual([
        { insert: { video: 'https://v.invalid/#' }, attributes: { width: '300' } },
        { insert: { video: 'https://v.invalid/#' }, attributes: { width: '600' } },
        { insert: '\n' },
      ]);
    });

    test('inserts formatted block embeds (styles)', () => {
      const editor = createEditor(`<p></p>`);
      editor.insertContents(
        0,
        new Delta()
          .insert('a\n')
          .insert({ video: 'https://v.invalid/#' }, { width: '300' })
          .insert({ video: 'https://v.invalid/#' }, { width: '300' })
          .insert('\nd'),
      );
      expect(editor.getDelta().ops).toEqual([
        { insert: 'a\n' },
        { insert: { video: 'https://v.invalid/#' }, attributes: { width: '300' } },
        { insert: { video: 'https://v.invalid/#' }, attributes: { width: '300' } },
        { insert: '\nd\n' },
      ]);
    });

    test('inserts formatted block embeds (attributor)', () => {
      const editor = createEditor(`<p></p>`);
      editor.insertContents(
        0,
        new Delta()
          .insert('a\n')
          .insert({ video: 'https://v.invalid/#' }, { align: 'center' })
          .insert({ video: 'https://v.invalid/#' }, { align: 'center' })
          .insert('\nd'),
      );
      expect(editor.getDelta().ops).toEqual([
        { insert: 'a\n' },
        { insert: { video: 'https://v.invalid/#' }, attributes: { align: 'center' } },
        { insert: { video: 'https://v.invalid/#' }, attributes: { align: 'center' } },
        { insert: '\nd\n' },
      ]);
    });

    test('inserts inline embeds to bold text', () => {
      const editor = createEditor(`<p><strong>ab</strong></p>`);
      editor.insertContents(1, new Delta().insert({ image: 'https://v.invalid/#' }));
      expect(editor.getDelta().ops).toEqual([
        { insert: 'a', attributes: { bold: true } },
        { insert: { image: 'https://v.invalid/#' } },
        { insert: 'b', attributes: { bold: true } },
        { insert: '\n' },
      ]);
    });

    test('inserts multiple lines to a container', () => {
      const editor = createEditor(`<ol><li data-list="ordered"></li></ol>`);
      editor.insertContents(
        0,
        new Delta()
          .insert('world', { font: 'monospace' })
          .insert('\n', { list: 'bullet' })
          .insert('\n'),
      );
      expect(editor.getDelta().ops).toEqual([
        { insert: 'world', attributes: { font: 'monospace' } },
        { insert: '\n', attributes: { list: 'bullet' } },
        { insert: '\n' },
        { insert: '\n', attributes: { list: 'ordered' } },
      ]);
    });

    describe('invalid delta', () => {
      const getEditorDelta = (modify: (editor: Editor) => void) => {
        const editor = createEditor(`<p></p>`);
        modify(editor);
        return editor.getDelta().ops;
      };

      test('conflict block formats', () => {
        const change = new Delta()
          .insert('a')
          .insert('\n', { header: 1, list: 'bullet' })
          .insert('b')
          .insert('\n', { header: 1, list: 'bullet' });

        expect(
          getEditorDelta((editor) => editor.insertContents(0, change)),
        ).toEqual(getEditorDelta((editor) => editor.applyDelta(change)));
      });

      test('block embeds with line formats', () => {
        const change = new Delta()
          .insert('a\n')
          .insert({ video: 'https://v.invalid/#' }, { header: 1 })
          .insert({ video: 'https://v.invalid/#' }, { header: 1 })
          .insert('\n', { header: 1 });

        expect(
          getEditorDelta((editor) => editor.insertContents(0, change)),
        ).toEqual(getEditorDelta((editor) => editor.applyDelta(change)));
      });

      test('missing \\n before block embeds', () => {
        const change = new Delta()
          .insert('a')
          .insert({ video: 'https://v.invalid/#' })
          .insert('b\n');

        expect(
          getEditorDelta((editor) => editor.insertContents(0, change)),
        ).toEqual(getEditorDelta((editor) => editor.applyDelta(change)));
      });
    });
  });

  describe('getFormat()', () => {
    test('unformatted', () => {
      const editor = createEditor('<p>0123</p>');
      expect(editor.getFormat(1)).toEqual({});
    });

    test('formatted', () => {
      const editor = createEditor('<h1><em>0123</em></h1>');
      expect(editor.getFormat(1)).toEqual({ header: 1, italic: true });
    });

    test('cursor', () => {
      const editor = createEditor(
        '<h1><strong><em>0123</em></strong></h1><h2><u>5678</u></h2>',
      );
      expect(editor.getFormat(2)).toEqual({
        bold: true,
        italic: true,
        header: 1,
      });
    });

    test('cursor with preformat', () => {
      const editor = createEditor('<h1><strong><em>0123</em></strong></h1>');
      const quill = Quill.find(editor.scroll.domNode.parentElement!) as Quill;
      quill.selection.setRange(new Range(2));
      quill.selection.format('underline', true);
      quill.selection.format('color', 'red');
      expect(editor.getFormat(2)).toEqual({
        bold: true,
        italic: true,
        header: 1,
        color: 'red',
        underline: true,
      });
    });

    test('across leaves', () => {
      const editor = createEditor(
        `
        <h1>
          <strong class="ql-size-small"><em>01</em></strong>
          <em class="ql-size-large"><u>23</u></em>
          <em class="ql-size-huge"><u>45</u></em>
        </h1>
      `,
      );
      expect(editor.getFormat(1, 4)).toEqual({
        italic: true,
        header: 1,
        size: ['small', 'large', 'huge'],
      });
    });

    test('across leaves repeated', () => {
      const editor = createEditor(
        `
        <h1>
          <strong class="ql-size-small"><em>01</em></strong>
          <em class="ql-size-large"><u>23</u></em>
          <em class="ql-size-huge"><u>45</u></em>
          <em class="ql-size-small"><u>45</u></em>
        </h1>
      `,
      );
      expect(editor.getFormat(1, 4)).toEqual({
        italic: true,
        header: 1,
        size: ['small', 'large', 'huge'],
      });
    });

    test('across lines repeated', () => {
      const editor = createEditor(
        `
        <h1 class="ql-align-right"><em>01</em></h1>
        <h1 class="ql-align-center"><em>34</em></h1>
        <h1 class="ql-align-right"><em>36</em></h1>
        <h1 class="ql-align-center"><em>33</em></h1>
      `,
      );
      expect(editor.getFormat(1, 3)).toEqual({
        italic: true,
        header: 1,
        align: ['right', 'center'],
      });
    });
    test('across lines', () => {
      const editor = createEditor(
        `
        <h1 class="ql-align-right"><em>01</em></h1>
        <h1 class="ql-align-center"><em>34</em></h1>
      `,
      );
      expect(editor.getFormat(1, 3)).toEqual({
        italic: true,
        header: 1,
        align: ['right', 'center'],
      });
    });
  });

});
