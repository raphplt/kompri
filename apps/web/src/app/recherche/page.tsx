import type { Metadata } from 'next';
import Link from 'next/link';
import { searchQuerySchema, searchResponseSchema } from '@kompri/shared';
import { ArrowRight, FileText, Search, SearchX } from 'lucide-react';
import { buttonClass } from '../../components/ui';
import { api } from '../../lib/api';
import { fr } from '../../messages/fr';

export const metadata: Metadata = {
  title: fr.search.title,
  robots: { index: false },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const raw = (await searchParams).q;
  const value = typeof raw === 'string' ? raw : '';
  const input = searchQuerySchema.safeParse({ q: value });
  const response = input.success
    ? await api(
        `/search?q=${encodeURIComponent(input.data.q)}`,
        searchResponseSchema,
      )
    : null;

  return (
    <>
      <section className="bleed aurora relative -mt-10 mb-10 border-b border-line/60">
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-50" />
        <div className="relative mx-auto max-w-3xl px-4 pt-12 pb-12 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
            {fr.search.title}
          </h1>
          <form role="search" action="/recherche" className="mt-8">
            <div className="flex items-center gap-2 rounded-2xl border border-line bg-raised p-2 shadow-[var(--shadow-lift)] focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/20">
              <label className="flex min-w-0 flex-1 items-center gap-3 pl-3">
                <Search
                  aria-hidden="true"
                  className="size-5 shrink-0 text-faint"
                />
                <span className="sr-only">{fr.search.label}</span>
                <input
                  type="search"
                  name="q"
                  defaultValue={value}
                  minLength={2}
                  maxLength={100}
                  required
                  placeholder={fr.search.placeholder}
                  className="min-w-0 flex-1 bg-transparent py-2 text-lg text-ink placeholder:text-faint focus:outline-none"
                />
              </label>
              <button type="submit" className={buttonClass.primary}>
                {fr.search.submit}
              </button>
            </div>
          </form>
          <p className="mt-3 text-sm text-faint">{fr.search.help}</p>
          {!value && (
            <ul
              aria-label={fr.search.suggestions}
              className="mt-6 flex flex-wrap justify-center gap-2"
            >
              {fr.search.examples.map((example) => (
                <li key={example}>
                  <Link
                    href={`/recherche?q=${encodeURIComponent(example)}`}
                    className="inline-block rounded-full border border-line bg-raised/80 px-3 py-1 text-sm font-medium text-muted transition hover:border-accent hover:text-accent"
                  >
                    {example}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {value && !input.success && (
        <p className="text-center text-muted">{fr.search.tooShort}</p>
      )}
      {response && (
        <section className="mx-auto max-w-4xl" aria-labelledby="resultats">
          <h2
            id="resultats"
            className="mb-5 text-lg font-bold"
            aria-live="polite"
          >
            {fr.search.count(response.results.length, response.query)}
          </h2>
          {response.results.length ? (
            <ol className="space-y-3">
              {response.results.map((result) => (
                <li key={`${result.skillId}/${result.slug}`}>
                  <Link
                    href={`/competences/${result.skillId}/${result.slug}`}
                    className="group flex gap-4 rounded-2xl border border-line bg-raised p-5 shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-[var(--shadow-lift)]"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"
                    >
                      <FileText className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="inline-block rounded-md bg-sunken px-2 py-0.5 text-xs font-semibold text-muted">
                        {result.skillTitle}
                      </span>
                      <span className="mt-1.5 block font-display text-lg font-bold text-ink group-hover:text-accent">
                        {result.title}
                      </span>
                      <span className="mt-1 block text-sm text-muted">
                        {result.summary}
                      </span>
                      {result.excerpt.length > 0 && (
                        <span className="mt-3 line-clamp-3 border-l-2 border-line pl-3 text-sm text-faint">
                          …
                          {result.excerpt.map((part, index) =>
                            part.match ? (
                              <mark
                                key={index}
                                className="rounded bg-glow/25 px-0.5 font-medium text-ink"
                              >
                                {part.text}
                              </mark>
                            ) : (
                              <span key={index}>{part.text}</span>
                            ),
                          )}
                          …
                        </span>
                      )}
                    </span>
                    <ArrowRight
                      aria-hidden="true"
                      className="mt-1 size-5 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-accent max-sm:hidden"
                    />
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <div className="rounded-2xl border border-dashed border-line p-10 text-center">
              <SearchX
                aria-hidden="true"
                className="mx-auto size-10 text-faint"
              />
              <p className="mt-3 text-muted">{fr.search.none}</p>
            </div>
          )}
        </section>
      )}
    </>
  );
}
