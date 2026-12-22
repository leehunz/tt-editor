// Excel, Word, Google Sheets, VS Code가 클립보드에 넣는 HTML의 구조를 본떠 직접 만든
// 예제다. 실제 문서의 내용은 들어 있지 않다.

export const excel3x3 = `<html xmlns:v="urn:schemas-microsoft-com:vml"
xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:x="urn:schemas-microsoft-com:office:excel"
xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta http-equiv=Content-Type content="text/html; charset=utf-8">
<meta name=ProgId content=Excel.Sheet>
<style>
<!--table {mso-displayed-decimal-separator:"\\."; }
.xl65 {font-weight:700; text-align:center;}
-->
</style>
</head>
<body link="#0563C1" vlink="#954F72">
<table border=0 cellpadding=0 cellspacing=0 width=216 style='border-collapse:
 collapse;width:162pt'>
<!--StartFragment-->
 <col width=72 span=3 style='width:54pt'>
 <tr height=22 style='height:16.5pt'>
  <td height=22 class=xl65 width=72 style='height:16.5pt;width:54pt'>항목</td>
  <td class=xl65 width=72 style='width:54pt'>1월</td>
  <td class=xl65 width=72 style='width:54pt'>2월</td>
 </tr>
 <tr height=22 style='height:16.5pt'>
  <td height=22 style='height:16.5pt'>인건<span style='mso-spacerun:yes'>&nbsp;
  </span>비</td>
  <td align=right>1,200</td>
  <td></td>
 </tr>
 <tr height=22 style='height:16.5pt'>
  <td height=22 style='height:16.5pt'>여러<br>
    줄</td>
  <td colspan=2 style='mso-ignore:colspan'>옆 칸으로 넘친 글</td>
 </tr>
<!--EndFragment-->
</table>
</body>
</html>`;

export const excelCell = `<html xmlns:x="urn:schemas-microsoft-com:office:excel">
<body><table border=0><!--StartFragment--><tr height=22>
  <td height=22 width=72>셀 하나</td>
 </tr><!--EndFragment--></table></body></html>`;

export const word = `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns="http://www.w3.org/TR/REC-html40">
<head><meta name=ProgId content=Word.Document>
<style><!--
 p.MsoNormal {margin:0cm; font-family:"맑은 고딕";}
 @list l0:level1 {mso-level-number-format:bullet; mso-level-text:;}
 @list l0:level2 {mso-level-number-format:decimal;}
--></style></head>
<body lang=KO style='tab-interval:40.0pt'>
<!--StartFragment-->
<h1><span lang=EN-US>주간</span> 보고<span lang=EN-US><o:p></o:p></span></h1>
<p class=MsoNormal><b>굵게</b>, <i>기울임</i>, <u>밑줄</u>과 <span
style='color:red'>빨간 글자</span><o:p></o:p></p>
<p class=MsoNormal><span lang=EN-US><o:p>&nbsp;</o:p></span></p>
<p class=MsoListParagraph style='margin-left:38.0pt;mso-list:l0 level1 lfo1'><![if !supportLists]><span
style='font-family:Wingdings'><span style='mso-list:Ignore'>l<span
style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp; </span></span></span><![endif]>첫
항목<o:p></o:p></p>
<p class=MsoListParagraph style='margin-left:58.0pt;mso-list:l0 level2 lfo1'><![if !supportLists]><span
style='mso-list:Ignore'>1.<span style='font:7.0pt "Times New Roman"'>&nbsp;</span></span><![endif]>하위
항목<o:p></o:p></p>
<table class=MsoTableGrid border=1 cellspacing=0 cellpadding=0>
 <tr style='mso-yfti-irow:0;mso-yfti-firstrow:yes'>
  <td width=300 valign=top><p class=MsoNormal><b>담당<o:p></o:p></b></p></td>
  <td width=300 valign=top><p class=MsoNormal>내용<o:p></o:p></p></td>
 </tr>
 <tr style='mso-yfti-irow:1;mso-yfti-lastrow:yes'>
  <td width=300 valign=top><p class=MsoNormal><span lang=EN-US><o:p>&nbsp;</o:p></span></p></td>
  <td width=300 valign=top><p class=MsoNormal>첫 단락<o:p></o:p></p>
  <p class=MsoNormal>둘째 단락<o:p></o:p></p></td>
 </tr>
</table>
<p class=MsoNormal>표 아래<o:p></o:p></p>
<!--EndFragment-->
</body></html>`;

export const googleSheets = `<meta charset='utf-8'><google-sheets-html-origin>
<style type="text/css"><!--td {border: 1px solid #cccccc;}br {mso-data-placement:same-cell;}--></style>
<table xmlns="http://www.w3.org/1999/xhtml" cellspacing="0" cellpadding="0" dir="ltr" border="1">
<colgroup><col width="100"/><col width="100"/></colgroup><tbody>
<tr style="height:21px;"><td style="font-weight:bold;" data-sheets-value="{&quot;1&quot;:2}">이름</td><td>수량</td></tr>
<tr style="height:21px;"><td>연필</td><td style="text-align:right;">3</td></tr>
</tbody></table>`;

export const vsCode = `<meta charset='utf-8'><div style="color: #d4d4d4;background-color: #1e1e1e;font-family: Consolas, 'Courier New', monospace;font-weight: normal;font-size: 14px;line-height: 19px;white-space: pre;"><div><span style="color: #c586c0;">if</span><span style="color: #d4d4d4;"> (a &lt; b) {</span></div><br><div><span style="color: #d4d4d4;">    return "x";</span></div><div>}</div></div>`;

/** 줄마다 요소로 나뉘지 않은 코드. 채팅 앱이나 문서 사이트에서 복사하면 이렇게 온다. */
export const inlineCode =
  '<div style="font-family:monospace;white-space:pre-wrap">npm <b>install</b> foo</div>';
