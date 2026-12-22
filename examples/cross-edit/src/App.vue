<script setup lang="ts">
import type { TTDocument } from '@tt-editor/core';
import { renderHTML } from '@tt-editor/core/render';
import { TTEditor } from '@tt-editor/vue';
import { shallowRef, ref } from 'vue';
import { fonts } from './fonts';
import { imageUrl, load, save, uploadImage } from './store';

const field = shallowRef<InstanceType<typeof TTEditor>>();
const initial = load();
const saved = shallowRef<TTDocument>();
const changes = ref(0);
const error = ref('');

function onSave() {
  const editor = field.value?.editor;
  if (!editor) return;
  if (editor.getUploads().length > 0) {
    error.value = '이미지를 모두 올리거나 제거한 뒤 저장하세요.';
    return;
  }
  error.value = '';
  const document = editor.getDocument();
  save(document);
  saved.value = document;
}
</script>

<template>
  <h1>Vue</h1>
  <TTEditor
    ref="field"
    preset="board"
    :initial-document="initial"
    aria-label="본문"
    placeholder="내용을 입력하세요"
    :fonts="fonts"
    :upload="uploadImage"
    :image-url="imageUrl"
    @change="changes += 1"
    @error="error = $event.message"
  />
  <p>
    <button type="button" @click="onSave">저장</button>
    변경 <output id="changes">{{ changes }}</output>회
  </p>
  <p v-if="error" role="alert">{{ error }}</p>
  <!-- renderHTML은 검증한 문서에서 허용된 태그만 만들고 값을 이스케이프한다. -->
  <section
    v-if="saved"
    class="preview"
    aria-label="저장된 글"
    v-html="renderHTML(saved, { imageUrl, fonts })"
  />
</template>
