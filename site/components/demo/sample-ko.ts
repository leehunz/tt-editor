import { doc, line, rich, row, type Sample } from './sample';

const code = { 'code-block': true } as const;
const bullet = { list: 'bullet' } as const;

/** 이 에디터로 할 수 있는 일을 이 에디터로 쓴 글. */
export const korean: Sample = {
  post: doc([
    ...line('글을 쓰면서 둘러보세요', { header: 1 }),
    ...rich(
      '이 글은 바로 수정할 수 있습니다. ',
      ['굵게', { bold: true }],
      ', ',
      ['기울임', { italic: true }],
      ', ',
      ['밑줄', { underline: true }],
      ', ',
      ['취소선', { strike: true }],
      ', ',
      ['코드', { code: true }],
      '를 섞어 쓰고, 다 쓴 뒤에는 위의 ',
      ['저장 결과', { bold: true }],
      ' 탭에서 어떤 문서가 저장되는지 확인해 보세요.',
    ),
    ...line('조합 중인 글자도 지킵니다', { header: 2 }),
    ...line(
      '한글은 마지막 글자가 늘 조합 중입니다. 도구 모음을 누르거나 글을 보낼 때 그 글자를 먼저 확정하므로 끝 글자가 사라지거나 두 번 들어가지 않습니다.',
    ),
    {
      insert: { image: 'hangul' },
      attributes: { alt: 'ㅎ, 하, 한을 거쳐 글까지 이어지는 한글 조합 과정' },
    },
    { insert: '\n' },
    ...line('기능을 추가할 수 있습니다', { header: 2 }),
    ...rich(
      ['형광펜', { highlight: 'yellow' }],
      '과 ',
      ['가운데 정렬', { highlight: 'blue' }],
      '은 이 페이지에서 확장으로 추가한 기능입니다. 도구 모음 끝에서 써 보세요.',
    ),
    ...line('이 줄은 가운데에 있습니다', { align: 'center' }),
    ...line('글꼴을 골라 쓰세요', { header: 2 }),
    { insert: '나눔명조로 쓴 문장', attributes: { font: 'nanum-myeongjo' } },
    { insert: '\n', attributes: bullet },
    { insert: '고운돋움으로 쓴 문장', attributes: { font: 'gowun-dodum' } },
    { insert: '\n', attributes: bullet },
    { insert: '주아로 쓴 문장', attributes: { font: 'jua' } },
    { insert: '\n', attributes: bullet },
    ...line('표와 단축키', { header: 2 }),
    ...line(
      'Excel이나 Google Sheets에서 복사한 범위를 셀에 붙여넣으면 그 자리부터 채워집니다.',
    ),
    ...row('r1', '단축키', '기능'),
    ...row('r2', 'Ctrl+B, Ctrl+I, Ctrl+U', '굵게, 기울임, 밑줄'),
    ...row('r3', 'Ctrl+K', '링크 넣기'),
    ...row('r4', '표에서 Tab', '다음 셀로 가기'),
    ...line('페이지에 넣기', { header: 2 }),
    ...line("import { TTEditor } from '@tt-editor/react';", code),
    ...line('', code),
    ...line('<TTEditor preset="board" />', code),
  ]),
  messages: [
    {
      isMine: false,
      document: doc(line('회의실 바뀌었나요? 문 앞인데 아무도 없어요.')),
    },
    {
      isMine: true,
      document: doc(
        rich(
          '네, ',
          ['3층 302호', { bold: true }],
          '예요. 엘리베이터에서 내려 오른쪽입니다.',
        ),
      ),
    },
    { isMine: false, document: doc(line('감사합니다! 곧 갈게요.')) },
  ],
};
