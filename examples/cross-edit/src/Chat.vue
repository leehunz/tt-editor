<script setup lang="ts">
import {
  createEmptyDocument,
  type SubmitRequestEvent,
  type TTEditor as Editor,
} from '@tt-editor/core';
import { renderHTML } from '@tt-editor/core/render';
import { TTEditor } from '@tt-editor/vue';
import { ref, shallowRef } from 'vue';

const messages = ref<{ html: string; files: string[] }[]>([]);
const attachments = shallowRef<File[]>([]);
const shouldFail = ref(false);
const error = ref('');

/** 서버를 대신한다. */
async function post(html: string, files: string[]) {
  await new Promise((resolve) => setTimeout(resolve, 300));
  if (shouldFail.value)
    throw new Error('전송하지 못했습니다. 다시 시도하세요.');
  messages.value.push({ html, files });
}

async function send(event: SubmitRequestEvent, editor: Editor) {
  const files = attachments.value;
  if (event.isEmpty && files.length === 0) return;
  error.value = '';
  try {
    await post(
      renderHTML(event.document),
      files.map((file) => file.name),
    );
  } catch (e) {
    // 본문과 첨부를 비우지 않았으므로 쓴 내용이 그대로 남아 있다.
    error.value = (e as Error).message;
    return;
  }
  attachments.value = attachments.value.filter((file) => !files.includes(file));
  // 전송하는 사이에 이어 쓴 글이 있으면 지우지 않는다.
  editor.setDocument(createEmptyDocument(), {
    expectedRevision: event.revision,
  });
}
</script>

<template>
  <h1>채팅</h1>
  <p>
    <label
      ><input v-model="shouldFail" type="checkbox" /> 전송 실패 흉내 내기</label
    >
  </p>
  <!-- renderHTML은 검증한 문서에서 허용된 태그만 만들고 값을 이스케이프한다. -->
  <ul class="messages" aria-label="메시지" aria-live="polite">
    <li v-for="({ html, files }, index) in messages" :key="index">
      <div v-html="html" />
      <small v-if="files.length">첨부: {{ files.join(', ') }}</small>
    </li>
  </ul>
  <TTEditor
    preset="chat"
    aria-label="메시지 입력"
    placeholder="메시지를 입력하세요"
    @submit="send"
    @files="attachments = [...attachments, ...$event]"
  />
  <ul v-if="attachments.length" aria-label="첨부">
    <li v-for="file in attachments" :key="file.name + file.lastModified">
      {{ file.name }}
      <button
        type="button"
        :aria-label="`${file.name} 빼기`"
        @click="attachments = attachments.filter((other) => other !== file)"
      >
        빼기
      </button>
    </li>
  </ul>
  <p v-if="error" role="alert">{{ error }}</p>
</template>
