import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

const page = (name: string) =>
  fileURLToPath(new URL(`./${name}.html`, import.meta.url));

export default defineConfig({
  plugins: [react(), vue()],
  // 워크스페이스의 빌드 결과를 바로 읽어, 다시 빌드하면 캐시 없이 반영되게 한다.
  optimizeDeps: {
    exclude: ['@tt-editor/core', '@tt-editor/react', '@tt-editor/vue'],
    include: ['quill-delta', 'parchment', 'lodash-es', 'eventemitter3'],
  },
  build: {
    rollupOptions: {
      input: ['index', 'react', 'vue', 'chat', 'core', 'adapters'].map(page),
    },
  },
});
