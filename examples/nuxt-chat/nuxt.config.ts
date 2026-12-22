export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  css: ['@tt-editor/core/style.css', '~/page.css'],
  app: {
    head: { htmlAttrs: { lang: 'ko' }, title: 'TT Editor 채팅 예제' },
  },
});
