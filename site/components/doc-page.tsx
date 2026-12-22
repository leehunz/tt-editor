import type { Metadata } from 'next';
import Link from 'next/link';
import { DOCS, SECTIONS } from '@/lib/docs';
import { GITHUB, type Language, pathOf, textOf } from '@/lib/site';

export const docParams = () => DOCS.map(({ slug }) => ({ slug }));

export function docMetadata(language: Language, slug: string): Metadata {
  const path = `/docs/${slug}`;
  return {
    title: DOCS.find((doc) => doc.slug === slug)?.title[language],
    alternates: {
      canonical: pathOf(language, path),
      languages: { en: pathOf('en', path), ko: pathOf('ko', path) },
    },
  };
}

export async function DocPage({
  language,
  slug,
}: {
  language: Language;
  slug: string;
}) {
  const text = textOf(language);
  const { default: Content } = await import(
    `@/content/${language}/${slug}.mdx`
  );
  const index = DOCS.findIndex((doc) => doc.slug === slug);
  const neighbors = [
    { doc: DOCS[index - 1], label: text.previous },
    { doc: DOCS[index + 1], label: text.next },
  ];
  const href = (target: string) => pathOf(language, `/docs/${target}`);

  const contents = SECTIONS.map(({ title, docs }) => (
    <section key={title.en}>
      <h2>{title[language]}</h2>
      <ul>
        {docs.map((doc) => (
          <li key={doc.slug}>
            <Link
              href={href(doc.slug)}
              aria-current={doc.slug === slug ? 'page' : undefined}
            >
              {doc.title[language]}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ));

  return (
    <div className="docs">
      <nav className="contents" aria-label={text.contents}>
        {contents}
      </nav>
      {/* 좁은 화면에서는 목록을 접어 둔다. `key`가 바뀌면 다시 접힌다. */}
      <details className="contents-menu" key={slug}>
        <summary>{text.contents}</summary>
        <nav aria-label={text.contents}>{contents}</nav>
      </details>
      <main id="content" className="article">
        <Content />
        <footer>
          <nav
            className="neighbors"
            aria-label={`${text.previous}, ${text.next}`}
          >
            {neighbors.map(({ doc, label }) =>
              doc ? (
                <Link key={label} href={href(doc.slug)}>
                  <small>{label}</small>
                  {doc.title[language]}
                </Link>
              ) : (
                <span key={label} />
              ),
            )}
          </nav>
          <a href={`${GITHUB}/edit/main/site/content/${language}/${slug}.mdx`}>
            {text.edit}
          </a>
        </footer>
      </main>
    </div>
  );
}
