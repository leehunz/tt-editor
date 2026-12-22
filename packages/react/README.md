# @tt-editor/react

The [TT Editor](https://github.com/leehunz/tt-editor) component for React 18 or later.

```tsx
import type { TTEditor as Editor } from '@tt-editor/core';
import '@tt-editor/core/style.css';
import { TTEditor } from '@tt-editor/react';
import { useRef } from 'react';

function PostForm({ post }) {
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

`initialDocument` is read once. To open another post, change the component's `key`. In the
Next.js App Router, render it from a client component.

[Documentation](https://github.com/leehunz/tt-editor#documentation) · BSD-3-Clause
