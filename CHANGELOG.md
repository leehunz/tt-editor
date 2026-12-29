# Changelog

The SDK version and the document version are separate. When the document version goes up,
older SDKs cannot open new documents.

## 0.1.2

Document version 1

- Fixed the caret moving before the first Korean syllable typed right after an embed such as a
  mention, which reversed the text

## 0.1.1

Document version 1

- Fixed the focus border being hidden behind the toolbar, the scrollbar and images

## 0.1.0

Document version 1

- `createEditor()` and components for React 18 or later and Vue 3.3 or later
- `board` and `chat` presets with English and Korean text, and a configurable toolbar
- Text formats, fonts, links, headings, lists, quotes, code blocks, tables and image uploads
- `commonFonts`, a list of popular fonts
- Pasting from Word, Excel, Google Sheets and web pages
- Extensions with their own formats, commands, toolbar items and shortcuts
- `getSelection()`, `setSelection()`, `getContents()`, `getBounds()` and `applyDelta()` for
  editing from code
- `parseDocument()`, `renderHTML()` and `renderText()` for servers
- `fromQuillDelta()` for importing from Quill
