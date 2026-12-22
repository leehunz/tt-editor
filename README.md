<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg" />
    <img src="docs/images/logo-light.svg" alt="TT Editor" width="320" />
  </picture>
</h1>

<p align="center">
  One rich text editor for posts and chat, in React, Vue or plain JavaScript.
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="README.ko.md">한국어</a>
</p>

![TT Editor with its toolbar, a post with headings and formatted text, and an image](site/public/screenshot.png)

> [!NOTE]
> TT Editor is at version 0.x. APIs may still change between minor versions.

## Features

- **React, Vue or neither.** The components are thin wrappers around one TypeScript core. A
  post written in one framework opens unchanged in the other.
- **Ready to use.** The `board` preset has a full toolbar, and the `chat` preset has a compact
  one where Enter sends. You can also hide the toolbar and build your own.
- **Reliable Hangul input.** Saving, sending and formatting work even while a syllable is still
  being composed. Nothing is lost or typed twice.
- **Documents, not HTML.** Posts are stored as versioned JSON. The server validates them and
  renders safe HTML without a browser.
- **Tables, images and fonts.** Paste from Word, Excel and Google Sheets, upload images to your
  own storage, and choose from a list of popular fonts.
- **Extensible.** Define a format once, and it works in the editor, in HTML output, in copy and
  paste, and in validation.
- **Accessible and themeable.** Every tool works from the keyboard. Colors are CSS variables,
  and dark mode follows your page. The interface comes in English and Korean.

## Quick start

```sh
npm install @tt-editor/react   # or @tt-editor/vue, or @tt-editor/core
```

```tsx
import type { TTEditor as Editor } from '@tt-editor/core';
import '@tt-editor/core/style.css';
import { TTEditor } from '@tt-editor/react';
import { useRef } from 'react';

export function PostForm({ post }) {
  const editor = useRef<Editor>(null);
  return (
    <>
      <TTEditor
        ref={editor}
        preset="board"
        locale="en"
        initialDocument={post.body}
        ariaLabel="Post"
      />
      <button onClick={() => save(editor.current!.getDocument())}>Save</button>
    </>
  );
}
```

Check the document on the server, then render it without the editor:

```ts
import { parseDocument } from '@tt-editor/core/model';
import { renderHTML } from '@tt-editor/core/render';

const result = parseDocument(input, { maxLength: 50_000 });
if (!result.ok) return badRequest(result.issues);

const html = renderHTML(result.document);
```

[Vue and plain JavaScript examples](site/content/en/getting-started.mdx)

## Packages

| Package                  | Contents                                                | On a server |
| ------------------------ | ------------------------------------------------------- | ----------- |
| `@tt-editor/core`        | `createEditor()` and the built-in UI                    | Import only |
| `@tt-editor/core/model`  | Document types, validation, conversion from Quill Delta | Yes         |
| `@tt-editor/core/render` | HTML and plain text output                              | Yes         |
| `@tt-editor/react`       | Component for React 18 or later                         | Import only |
| `@tt-editor/vue`         | Component for Vue 3.3 or later                          | Import only |

The packages are ES modules for bundlers such as Vite, Next.js and Nuxt.

## Extensions

An extension is a plain object. This one adds a highlighter with a toolbar button and a
shortcut:

```ts
import type { Extension } from '@tt-editor/core';

declare module '@tt-editor/core' {
  interface CommandPayloads {
    highlight: [enabled?: boolean];
  }
}

export const highlight: Extension = {
  formats: {
    highlight: {
      type: 'inline',
      tag: 'mark',
      parse: (value) => (value === true ? value : null),
    },
  },
  toolbar: [
    {
      name: 'highlight',
      label: 'Highlight',
      icon: 'M4 21h16M7 14l8-9 4 4-9 8H7z',
      isActive: (editor) => !!editor.getActiveFormats().highlight,
      run: (editor) => editor.execute('highlight'),
    },
  ],
  shortcuts: {
    'Mod+Shift+H': (editor) => editor.execute('highlight'),
  },
};
```

Extensions can also add paragraph formats, embeds such as mentions, commands and event
handlers. See [Writing extensions](site/content/en/extensions.mdx).

## Documentation

- [Getting started](site/content/en/getting-started.mdx)
- [Saving and rendering](site/content/en/saving-and-rendering.mdx)
- [Presets and toolbar](site/content/en/presets-and-toolbar.mdx)
- [Images](site/content/en/images.mdx), [Tables and pasting](site/content/en/tables-and-pasting.mdx),
  [Fonts](site/content/en/fonts.mdx), [Styling and languages](site/content/en/styling-and-text.mdx)
- [Writing extensions](site/content/en/extensions.mdx)
- [API reference](site/content/en/api.mdx) and [Document format](site/content/en/document-format.mdx)
- [Migrating from Quill](site/content/en/migrate-from-quill.mdx)

Example apps: [a Next.js board](examples/next-board) with conflict handling and draft recovery,
[a Nuxt chat](examples/nuxt-chat) with attachments, and
[React and Vue editing the same post](examples/cross-edit).

## Development

You need Node.js 22.12 or later.

```sh
git clone https://github.com/leehunz/tt-editor.git
cd tt-editor
npm install
npm run dev:site   # home page with a live demo, and the documentation
npm run dev        # React and Vue examples
```

To run the tests:

```sh
npx playwright install chromium firefox webkit
npm test
```

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Notes on the code are in
Korean: [architecture](docs/architecture.md),
[editing engine](docs/engine.md), [testing](docs/testing.md) and [releasing](docs/releasing.md).

## License

[BSD-3-Clause](LICENSE), © 2026 Hunjoo Lee. You can use it in commercial products. The editing engine is based on a modified subset of
[Quill](https://github.com/slab/quill) 2.0.3; see the
[third-party notices](packages/core/THIRD_PARTY_NOTICES.md).
