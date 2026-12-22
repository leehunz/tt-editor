// 프레임워크 없이 코어를 직접 쓰는 화면. tests/e2e가 window로 조작한다.
import * as tt from '@tt-editor/core';
import '@tt-editor/core/style.css';
import { extensions } from './extensions';

declare global {
  interface Window {
    tt: typeof tt;
    extensions: typeof extensions;
  }
}

window.tt = tt;
window.extensions = extensions;
document.documentElement.dataset.ready = 'true';
