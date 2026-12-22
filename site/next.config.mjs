import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createMDX from '@next/mdx';

const withMDX = createMDX({
  options: {
    // Turbopack에는 함수를 넘길 수 없어 이름으로 적는다.
    remarkPlugins: ['remark-gfm'],
    rehypePlugins: [
      'rehype-slug',
      [
        'rehype-pretty-code',
        {
          theme: {
            light: 'github-light-high-contrast',
            dark: 'github-dark-dimmed',
          },
          keepBackground: false,
        },
      ],
    ],
  },
});

// 언어가 없는 `/`로 온 사람만 나눈다. 언어가 있는 주소는 누가 열어도 그대로 보여야
// 링크를 주고받을 수 있다. 머리글에서 고른 적이 있으면 브라우저의 언어보다 앞선다.
const home = (language, condition) => ({
  source: '/',
  destination: `/${language}`,
  permanent: false,
  ...(condition && { has: [condition] }),
});
const chosen = (value) => ({ type: 'cookie', key: 'language', value });
const prefersKorean = {
  type: 'header',
  key: 'accept-language',
  value: 'ko([-,;].*)?',
};

export default withMDX({
  pageExtensions: ['ts', 'tsx', 'mdx'],
  redirects: async () => [
    home('ko', chosen('ko')),
    home('en', chosen('en')),
    home('ko', prefersKorean),
    home('en'),
  ],
  // 워크스페이스의 패키지를 함께 빌드하므로 저장소 전체를 기준으로 삼는다.
  turbopack: {
    root: join(dirname(fileURLToPath(import.meta.url)), '..'),
  },
});
