# @tt-editor/core

A rich text editor SDK for posts and chat. Documents are versioned JSON that a server can
validate and render without a browser.

For React and Vue, use `@tt-editor/react` or `@tt-editor/vue`.

```ts
import { createEditor } from '@tt-editor/core';
import '@tt-editor/core/style.css';

const editor = createEditor(document.querySelector('#editor')!, {
  preset: 'board',
  locale: 'en',
  ariaLabel: 'Post',
});
const saved = editor.getDocument();
```

On the server:

```ts
import { parseDocument } from '@tt-editor/core/model';
import { renderHTML } from '@tt-editor/core/render';

const result = parseDocument(input, { maxLength: 50_000 });
if (result.ok) renderHTML(result.document);
```

This is an ES module for bundlers such as Vite, Next.js and Nuxt.

[Documentation](https://github.com/leehunz/tt-editor#documentation)

## License

BSD-3-Clause. The editing engine is a modified part of Quill 2.0.3; see
[THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
