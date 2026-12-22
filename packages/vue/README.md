# @tt-editor/vue

The [TT Editor](https://github.com/leehunz/tt-editor) component for Vue 3.3 or later.

```vue
<script setup lang="ts">
import '@tt-editor/core/style.css';
import { TTEditor } from '@tt-editor/vue';
import { shallowRef } from 'vue';

defineProps(['post']);
const field = shallowRef<InstanceType<typeof TTEditor>>();
const onSave = () => save(field.value!.editor!.getDocument());
</script>

<template>
  <TTEditor
    ref="field"
    preset="board"
    locale="en"
    :initial-document="post.body"
    aria-label="Post"
  />
  <button @click="onSave">Save</button>
</template>
```

`initial-document` is read once. To open another post, change the component's `key`. It works
in Nuxt as it is; the editor is created only in the browser.

[Documentation](https://github.com/leehunz/tt-editor#documentation) · BSD-3-Clause
