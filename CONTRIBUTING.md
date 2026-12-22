# Contributing

Bug reports, ideas and pull requests are welcome.

## Before you start

- For a bug, open an [issue](https://github.com/leehunz/tt-editor/issues) with the browser, the
  steps, and what you expected. For Korean or other IME input, include the keyboard layout, IME,
  and operating system.
- For a new feature, open an issue first. Many features fit an
  [extension](site/content/en/extensions.mdx) better than the core.
- For a security problem, follow [SECURITY.md](SECURITY.md) instead.

## Making a change

You need Node.js 22.12 or later.

```sh
npm install
npx playwright install chromium firefox webkit
npm run dev:site   # home page and documentation
npm run dev        # React and Vue examples
npm test
```

- Add a test that fails without your fix.
- Format the files you changed with `npx prettier --write <file>`.
- When the API or its use changes, update `site/content` and `CHANGELOG.md`.

[AGENTS.md](AGENTS.md) and [docs](docs) explain the structure and the rules of the code. They
are in Korean. You can write issues and pull requests in English or Korean.

## License

TT Editor is licensed under [BSD-3-Clause](LICENSE). By contributing, you agree that your
contribution is provided under the same license.
