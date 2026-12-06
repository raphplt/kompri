import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { lessonDetailSchema } from '@kompri/shared';
import { Markdown } from '../../../../components/markdown';
import { TutorPanel } from '../../../../components/tutor-panel';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Library,
  ListTree,
} from 'lucide-react';
import { ReadingProgress } from '../../../../components/reading-progress';
import {
  Breadcrumbs,
  ButtonLink,
  Duration,
  ProgressBar,
} from '../../../../components/ui';
import { outline } from '../../../../lib/headings';
import { api, ApiRequestError } from '../../../../lib/api';
import { getProgress, getSkill } from '../../../../lib/data';
import { LessonReadToggle } from '../../../../components/lesson-read-toggle';
import { getCurrentUser } from '../../../../lib/session';
import { fr } from '../../../../messages/fr';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ skillId: string; lessonSlug: string }> };

const getLesson = cache(async (skillId: string, slug: string) => {
  try {
    return await api(
      `/skills/${encodeURIComponent(skillId)}/lessons/${encodeURIComponent(slug)}`,
      lessonDetailSchema,
    );
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status))
      return null;
    throw error;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { skillId, lessonSlug } = await params;
  const lesson = await getLesson(skillId, lessonSlug).catch(() => null);
  return lesson
    ? {
        title: `${lesson.title} — ${lesson.skillTitle}`,
        description: lesson.summary,
      }
    : {};
}

export default async function LessonPage({ params }: Props) {
  const { skillId, lessonSlug } = await params;
  const [lesson, skill, user, progress] = await Promise.all([
    getLesson(skillId, lessonSlug),
    getSkill(skillId),
    getCurrentUser().catch(() => null),
    getProgress().catch(() => null),
  ]);
  const read = new Set(progress?.completedLessons ?? []);
  if (!lesson || !skill) notFound();
  const sections = outline(lesson.body);
  const readCount = skill.lessons.filter((l) =>
    read.has(`${skill.id}/${l.slug}`),
  ).length;
  return (
    <div className="grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_13rem]">
      <ReadingProgress />
      <aside className="hidden lg:block">
        <nav aria-label={fr.lesson.contents} className="sticky top-24">
          <Link
            href={`/competences/${skill.id}`}
            className="group flex items-center gap-1.5 text-sm font-semibold text-accent"
          >
            <ArrowLeft
              aria-hidden="true"
              className="size-4 transition group-hover:-translate-x-0.5"
            />
            {skill.title}
          </Link>
          {progress && (
            <div className="mt-4">
              <ProgressBar
                value={readCount}
                max={skill.lessons.length}
                tone="success"
                label={fr.skill.lessonsRead(readCount, skill.lessons.length)}
              />
              <p className="mt-1.5 text-xs text-faint">
                {fr.skill.lessonsRead(readCount, skill.lessons.length)}
              </p>
            </div>
          )}
          <ol className="mt-4 space-y-1 text-sm">
            {skill.lessons.map((item) => {
              const current = item.slug === lesson.slug;
              const done = read.has(`${skill.id}/${item.slug}`);
              return (
                <li key={item.slug}>
                  <Link
                    href={`/competences/${skill.id}/${item.slug}`}
                    aria-current={current ? 'page' : undefined}
                    className={`flex gap-2.5 rounded-xl px-3 py-2.5 transition ${
                      current
                        ? 'bg-accent-soft font-semibold text-accent'
                        : 'text-muted hover:bg-raised hover:text-ink'
                    }`}
                  >
                    <span
                      className={`grid size-5 shrink-0 place-items-center rounded-full text-[0.65rem] font-bold ${
                        done
                          ? 'bg-success text-white dark:text-slate-950'
                          : current
                            ? 'bg-accent text-white dark:text-slate-950'
                            : 'bg-sunken text-faint'
                      }`}
                    >
                      {done ? (
                        <>
                          <Check
                            aria-hidden="true"
                            className="size-3"
                            strokeWidth={3}
                          />
                          <span className="sr-only">{fr.skill.readMark}</span>
                        </>
                      ) : (
                        item.position
                      )}
                    </span>
                    <span className="leading-snug">{item.title}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </nav>
      </aside>

      <article className="min-w-0">
        <Breadcrumbs
          items={[
            { href: '/#parcours', label: fr.nav.path },
            { href: `/competences/${skill.id}`, label: skill.title },
            { label: lesson.title },
          ]}
        />
        <header className="mb-10 rounded-3xl border border-line bg-raised p-6 shadow-[var(--shadow-soft)] sm:p-8">
          <p className="flex flex-wrap items-center gap-3 text-sm">
            <span className="rounded-full bg-accent-soft px-3 py-1 font-semibold text-accent">
              {fr.lesson.position(lesson.position, skill.lessons.length)}
            </span>
            <Duration minutes={lesson.durationMinutes} />
          </p>
          <h1 className="mt-4 text-3xl leading-tight font-extrabold tracking-tight sm:text-[2.6rem]">
            {lesson.title}
          </h1>
          <p className="mt-3 text-lg leading-relaxed text-muted">
            {lesson.summary}
          </p>
        </header>

        <Markdown source={lesson.body} className="max-w-[72ch]" runnable />

        {lesson.sources.length > 0 && (
          <section className="mt-14 max-w-[72ch] rounded-2xl border border-line bg-raised p-6">
            <h2 className="mb-4 flex items-center gap-2 font-bold">
              <Library aria-hidden="true" className="size-5 text-accent" />
              {fr.lesson.sources}
            </h2>
            <ul className="space-y-2.5 text-sm">
              {lesson.sources.map((source) => (
                <li key={source.url}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-start gap-2 font-medium text-accent underline-offset-2 hover:underline"
                  >
                    <ExternalLink
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    {source.title}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-14 max-w-[72ch] rounded-3xl border border-line bg-gradient-to-br from-accent-soft to-raised p-6 text-center sm:p-8">
          <p className="font-display text-xl font-bold">{fr.lesson.endTitle}</p>
          <p className="mx-auto mt-2 max-w-md text-muted">
            {user ? fr.lesson.endText : fr.lesson.endTextVisitor}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {user ? (
              <LessonReadToggle
                skillId={skill.id}
                slug={lesson.slug}
                initiallyRead={read.has(`${skill.id}/${lesson.slug}`)}
              />
            ) : (
              <ButtonLink href="/inscription" variant="secondary">
                {fr.nav.register}
              </ButtonLink>
            )}
            {lesson.next ? (
              <ButtonLink href={`/competences/${skill.id}/${lesson.next.slug}`}>
                {fr.lesson.next}
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
            ) : (
              <ButtonLink href={`/competences/${skill.id}#defis`}>
                {fr.lesson.toChallenges}
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
            )}
          </div>
        </section>

        <nav
          aria-label="Navigation entre les leçons"
          className="mt-8 grid max-w-[72ch] gap-4 sm:grid-cols-2"
        >
          {lesson.previous ? (
            <Link
              href={`/competences/${skill.id}/${lesson.previous.slug}`}
              className="group rounded-2xl border border-line bg-raised p-4 transition hover:border-accent/50 hover:shadow-[var(--shadow-soft)]"
            >
              <span className="flex items-center gap-1 text-xs font-medium text-faint">
                <ArrowLeft aria-hidden="true" className="size-3.5" />
                {fr.lesson.previous}
              </span>
              <span className="mt-1 block font-semibold group-hover:text-accent">
                {lesson.previous.title}
              </span>
            </Link>
          ) : (
            <span />
          )}
          {lesson.next && (
            <Link
              href={`/competences/${skill.id}/${lesson.next.slug}`}
              className="group rounded-2xl border border-line bg-raised p-4 text-right transition hover:border-accent/50 hover:shadow-[var(--shadow-soft)]"
            >
              <span className="flex items-center justify-end gap-1 text-xs font-medium text-faint">
                {fr.lesson.next}
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </span>
              <span className="mt-1 block font-semibold group-hover:text-accent">
                {lesson.next.title}
              </span>
            </Link>
          )}
        </nav>
      </article>

      {sections.length > 1 && (
        <aside className="hidden xl:block">
          <nav
            aria-label={fr.lesson.onThisPage}
            className="sticky top-24 text-sm"
          >
            <p className="mb-3 flex items-center gap-1.5 text-xs font-bold tracking-widest text-faint uppercase">
              <ListTree aria-hidden="true" className="size-3.5" />
              {fr.lesson.onThisPage}
            </p>
            <ol className="space-y-2 border-l border-line">
              {sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="-ml-px block border-l-2 border-transparent pl-3 leading-snug text-muted transition hover:border-accent hover:text-accent"
                  >
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>
      )}
      <TutorPanel
        skillId={skill.id}
        lessonSlug={lesson.slug}
        signedIn={!!user}
      />
    </div>
  );
}
