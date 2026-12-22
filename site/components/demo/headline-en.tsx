/** 두 단어를 각각 편집 중인 글과 보낸 메시지의 모습으로 보인다. 움직임은 CSS에 있다. */
export function EnglishHeadline() {
  return (
    <h1 className="statement">
      One editor for <span className="selected">posts</span> and{' '}
      <span className="sent">chat</span>
    </h1>
  );
}
