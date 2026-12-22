import { doc, line, rich, row, type Sample } from './sample';

const code = { 'code-block': true } as const;
const bullet = { list: 'bullet' } as const;

export const english: Sample = {
  post: doc([
    ...line('Try editing this post', { header: 1 }),
    ...rich(
      'This post is live, so go ahead and change it. Mix ',
      ['bold', { bold: true }],
      ', ',
      ['italic', { italic: true }],
      ', ',
      ['underline', { underline: true }],
      ', ',
      ['strikethrough', { strike: true }],
      ' and ',
      ['code', { code: true }],
      '. Then open the ',
      ['Saved result', { bold: true }],
      ' tab to see the document your server would store.',
    ),
    ...line('Open it anywhere', { header: 2 }),
    ...line(
      'What you save is a document, not HTML. A post written in React opens unchanged in Vue, and your server can render it without a browser.',
    ),
    {
      insert: { image: 'portable' },
      attributes: {
        alt: 'A post written in React is saved as JSON and opened in Vue',
      },
    },
    { insert: '\n' },
    ...line('Add what you need', { header: 2 }),
    ...rich(
      'The ',
      ['highlighter', { highlight: 'yellow' }],
      ' and ',
      ['alignment', { highlight: 'blue' }],
      ' are extensions written for this page. Find them at the end of the toolbar.',
    ),
    ...line('This line is centered', { align: 'center' }),
    ...line('Choose a font', { header: 2 }),
    {
      insert: 'Set in Playfair Display',
      attributes: { font: 'playfair-display' },
    },
    { insert: '\n', attributes: bullet },
    { insert: 'Set in Merriweather', attributes: { font: 'merriweather' } },
    { insert: '\n', attributes: bullet },
    { insert: 'Set in JetBrains Mono', attributes: { font: 'jetbrains-mono' } },
    { insert: '\n', attributes: bullet },
    ...line('Tables and shortcuts', { header: 2 }),
    ...line(
      'Copy a range in Excel or Google Sheets and paste it into a cell. It fills the table from there.',
    ),
    ...row('r1', 'Key', 'Action'),
    ...row('r2', 'Ctrl+B, Ctrl+I, Ctrl+U', 'Bold, italic, underline'),
    ...row('r3', 'Ctrl+K', 'Insert a link'),
    ...row('r4', 'Tab in a table', 'Go to the next cell'),
    ...line('Add it to your app', { header: 2 }),
    ...line("import { TTEditor } from '@tt-editor/react';", code),
    ...line('', code),
    ...line('<TTEditor preset="board" />', code),
  ]),
  messages: [
    {
      isMine: false,
      document: doc(
        line('Did the meeting move? I am at the door and it is empty.'),
      ),
    },
    {
      isMine: true,
      document: doc(
        rich(
          'Yes, ',
          ['room 302', { bold: true }],
          '. Turn right out of the elevator.',
        ),
      ),
    },
    { isMine: false, document: doc(line('Thanks! On my way.')) },
  ],
};
