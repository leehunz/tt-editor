import '@tt-editor/core/style.css';
import { createApp } from 'vue';
import App from './App.vue';
import { loadWebFonts } from './fonts';

loadWebFonts();
createApp(App).mount('#app');
