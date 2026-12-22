<script setup lang="ts">
import {
  createEmptyDocument,
  type SubmitRequestEvent,
  type TTEditor as Editor,
} from '@tt-editor/core';
import { renderHTML } from '@tt-editor/core/render';
import { TTEditor } from '@tt-editor/vue';
import { CHAT_FORMATS, type Message } from '#shared/chat';

const room = String(useRoute().query.room ?? 'lobby');
const { data: messages } = await useFetch<Message[]>('/api/messages', {
  query: { room },
  default: () => [],
});
const attachments = shallowRef<File[]>([]);
const error = ref('');

/** Promise를 돌려주므로 끝날 때까지 편집기가 다시 전송을 요청하지 않는다. */
async function send(event: SubmitRequestEvent, editor: Editor) {
  const files = attachments.value;
  if (event.isEmpty && files.length === 0) return;
  error.value = '';
  const body = new FormData();
  body.append('document', JSON.stringify(event.document));
  files.forEach((file) => body.append('files', file));
  try {
    const message = await $fetch<Message>('/api/messages', {
      method: 'POST',
      query: { room },
      body,
    });
    messages.value = [...messages.value, message];
  } catch {
    // 본문과 첨부를 비우지 않았으므로 쓴 내용이 그대로 남아 있다.
    error.value = '보내지 못했습니다. 다시 시도하세요.';
    return;
  }
  attachments.value = attachments.value.filter((file) => !files.includes(file));
  // 보내는 사이에 이어 쓴 글이 있으면 지우지 않는다.
  editor.setDocument(createEmptyDocument(), {
    expectedRevision: event.revision,
  });
}
</script>

<template>
  <main>
    <h1>채팅</h1>
    <!-- renderHTML은 검증한 문서에서 허용된 태그만 만들고 값을 이스케이프한다. -->
    <ul class="messages" aria-label="메시지" aria-live="polite">
      <li v-for="{ id, document, files } in messages" :key="id">
        <div v-html="renderHTML(document)" />
        <small v-if="files.length">첨부: {{ files.join(', ') }}</small>
      </li>
    </ul>
    <TTEditor
      preset="chat"
      :formats="CHAT_FORMATS"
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
  </main>
</template>
