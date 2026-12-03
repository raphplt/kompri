import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock3,
  Compass,
  GitBranch,
  Swords,
  Target,
} from 'lucide-react';
import { domainIcons } from '../../../components/skill-tree';
import {
  Breadcrumbs,
  ButtonLink,
  Card,
  Duration,
  FamilyBadge,
  familyMeta,
  ProgressRing,
  StateBadge,
} from '../../../components/ui';
import { getProgress, getSkill, getTree, stateOf } from '../../../lib/data';
import { formatDate } from '../../../lib/format';
import { fr } from '../../../messages/fr';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ skillId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const skill = await getSkill((await params).skillId).catch(() => null);
  return skill ? { title: skill.title, description: skill.description } : {};
}

export default async function SkillPage({ params }: Props) {
  const { skillId } = await params;
  const skill = await getSkill(skillId);
  if (!skill) notFound();
  const [tree, progress] = await Promise.all([getTree(), getProgress()]);
  const domain = tree.domains.find((d) => d.id === skill.domain);
  const state = stateOf(progress, skill);
  const entry = progress?.skills.find((s) => s.skillId === skill.id);
  const titles = new Map(tree.skills.map((s) => [s.id, s.title]));
  const minutes = skill.lessons.reduce((sum, l) => sum + l.durationMinutes, 0);
  const read = new Set(progress?.completedLessons ?? []);
  const readCount = skill.lessons.filter((l) =>
    read.has(`${skill.id}/${l.slug}`),
  ).length;

  const DomainIcon = domainIcons[skill.domain] ?? Compass;
  const firstUnread =
    skill.lessons.find((l) => !read.has(`${skill.id}/${l.slug}`)) ??
    skill.lessons[0];

  return (
    <>
      <section className="bleed aurora relative -mt-10 mb-12 border-b border-line/60">
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-50" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pt-8 pb-12 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <Breadcrumbs
              items={[
                { href: '/#parcours', label: fr.nav.path },
                { label: domain?.title ?? skill.domain },
                { label: skill.title },
              ]}
            />
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-line bg-raised/80 px-3 py-1 text-sm font-semibold text-muted backdrop-blur">
              <DomainIcon aria-hidden="true" className="size-4 text-accent" />
              {domain?.title}
            </p>
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              {skill.title}
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
              {skill.description}
            </p>
            <ul className="mt-5 flex flex-wrap gap-2 text-sm text-muted">
              <li className="inline-flex items-center gap-1.5 rounded-lg bg-raised/80 px-3 py-1.5 shadow-sm">
                <BookOpen aria-hidden="true" className="size-4 text-accent" />
                {fr.tree.lessons(skill.lessons.length)}
              </li>
              <li className="inline-flex items-center gap-1.5 rounded-lg bg-raised/80 px-3 py-1.5 shadow-sm">
                <Clock3 aria-hidden="true" className="size-4 text-accent" />
                {fr.tree.hours(skill.estimatedHours)}
              </li>
              <li className="inline-flex items-center gap-1.5 rounded-lg bg-raised/80 px-3 py-1.5 shadow-sm">
                <Swords aria-hidden="true" className="size-4 text-accent" />
                {fr.skill.challengeCount(skill.challenges.length)}
              </li>
              {state && (
                <li className="inline-flex items-center">
                  <StateBadge state={state} />
                </li>
              )}
            </ul>
            {state && (
              <p className="mt-3 text-sm text-muted">
                {fr.stateHelp[state]}
                {entry?.expiresAt &&
                  ` ${
                    state === 'validated'
                      ? fr.skill.validUntil(formatDate(entry.expiresAt))
                      : fr.skill.expiredOn(formatDate(entry.expiresAt))
                  }.`}
              </p>
            )}
            {firstUnread && (
              <div className="mt-7 flex flex-wrap gap-3">
                <ButtonLink
                  href={`/competences/${skill.id}/${firstUnread.slug}`}
                  className="px-5 py-3"
                >
                  {readCount > 0
                    ? fr.skill.continueLesson
                    : fr.skill.startLesson}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </ButtonLink>
                {skill.challenges.length > 0 && (
                  <ButtonLink
                    href="#defis"
                    variant="secondary"
                    className="px-5 py-3"
                  >
                    {fr.skill.seeChallenges}
                  </ButtonLink>
                )}
              </div>
            )}
          </div>
          {progress && skill.lessons.length > 0 && (
            <div className="flex items-center gap-4 rounded-2xl border border-line bg-raised/90 p-5 shadow-[var(--shadow-soft)] backdrop-blur">
              <ProgressRing
                value={readCount}
                max={skill.lessons.length}
                size={84}
                tone={readCount === skill.lessons.length ? 'success' : 'accent'}
                label={fr.skill.lessonsRead(readCount, skill.lessons.length)}
              >
                <span className="font-display text-xl font-bold">
                  {readCount}/{skill.lessons.length}
                </span>
              </ProgressRing>
              <div>
                <p className="font-semibold">{fr.skill.readingProgress}</p>
                <p className="text-sm text-muted">
                  {minutes > 0 && fr.skill.totalReading(fr.duration(minutes))}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-12 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-14">
          <section aria-labelledby="lecons">
            <h2
              id="lecons"
              className="mb-6 flex flex-wrap items-baseline gap-3 text-2xl font-bold"
            >
              {fr.skill.lessons}
              {minutes > 0 && (
                <span className="text-sm font-normal text-faint">
                  {fr.duration(minutes)}
                </span>
              )}
              {progress && skill.lessons.length > 0 && (
                <span className="text-sm font-semibold text-success">
                  {fr.skill.lessonsRead(readCount, skill.lessons.length)}
                </span>
              )}
            </h2>
            {skill.lessons.length ? (
              <ol className="relative space-y-3 before:absolute before:top-6 before:bottom-6 before:left-[1.45rem] before:w-px before:bg-line">
                {skill.lessons.map((lesson) => {
                  const done = read.has(`${skill.id}/${lesson.slug}`);
                  return (
                    <li key={lesson.slug} className="relative">
                      <Link
                        href={`/competences/${skill.id}/${lesson.slug}`}
                        className="group flex gap-4 rounded-2xl border border-transparent p-3 transition hover:border-line hover:bg-raised hover:shadow-[var(--shadow-soft)]"
                      >
                        <span
                          className={`relative z-10 grid size-9 shrink-0 place-items-center rounded-full border-2 text-sm font-bold ${
                            done
                              ? 'border-success bg-success text-white dark:text-slate-950'
                              : 'border-accent/40 bg-raised text-accent'
                          }`}
                        >
                          {done ? (
                            <>
                              <Check
                                aria-hidden="true"
                                className="size-4"
                                strokeWidth={3}
                              />
                              <span className="sr-only">
                                {fr.skill.readMark}
                              </span>
                            </>
                          ) : (
                            lesson.position
                          )}
                        </span>
                        <span className="flex-1 pt-1">
                          <span className="block font-display text-lg leading-snug font-bold transition group-hover:text-accent">
                            {lesson.title}
                          </span>
                          <span className="mt-1 block text-sm leading-relaxed text-muted">
                            {lesson.summary}
                          </span>
                        </span>
                        <span className="shrink-0 pt-1.5">
                          <Duration minutes={lesson.durationMinutes} />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-muted">{fr.skill.noLessons}</p>
            )}
          </section>

          <section
            aria-labelledby="defis-titre"
            id="defis"
            className="scroll-mt-24"
          >
            <h2 id="defis-titre" className="text-2xl font-bold">
              {fr.skill.challenges}
            </h2>
            <p className="mt-1 mb-6 text-muted">{fr.skill.challengesIntro}</p>
            {skill.challenges.length ? (
              <ul className="grid gap-4 sm:grid-cols-2">
                {skill.challenges.map((challenge) => {
                  const { band } = familyMeta[challenge.family];
                  return (
                    <li key={challenge.id}>
                      <Link
                        href={`/defis/${challenge.id}`}
                        className={`group flex h-full flex-col rounded-2xl border border-line bg-gradient-to-br ${band} to-raised p-5 shadow-[var(--shadow-soft)] transition duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-[var(--shadow-lift)]`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <FamilyBadge family={challenge.family} />
                          {challenge.estimatedMinutes && (
                            <Duration minutes={challenge.estimatedMinutes} />
                          )}
                        </span>
                        <span className="mt-4 font-display text-lg leading-snug font-bold">
                          {challenge.title}
                        </span>
                        {challenge.summary && (
                          <span className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">
                            {challenge.summary}
                          </span>
                        )}
                        <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-accent">
                          {fr.skill.openChallenge}
                          <ArrowRight
                            aria-hidden="true"
                            className="size-4 transition group-hover:translate-x-0.5"
                          />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-muted">{fr.skill.noChallenges}</p>
            )}
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <h2 className="mb-4 flex items-center gap-2 font-bold">
              <Target aria-hidden="true" className="size-5 text-accent" />
              {fr.skill.objectives}
            </h2>
            <ul className="space-y-3 text-sm leading-relaxed text-muted">
              {skill.objectives.map((objective) => (
                <li key={objective} className="flex gap-2.5">
                  <CheckCircle2
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-success"
                  />
                  {objective}
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <h2 className="mb-4 flex items-center gap-2 font-bold">
              <GitBranch aria-hidden="true" className="size-5 text-accent" />
              {fr.tree.prerequisites}
            </h2>
            {skill.prerequisites.length ? (
              <ul className="space-y-2.5 text-sm">
                {skill.prerequisites.map((id) => {
                  const prerequisiteState = progress?.skills.find(
                    (s) => s.skillId === id,
                  )?.state;
                  return (
                    <li
                      key={id}
                      className="flex items-center justify-between gap-2"
                    >
                      <Link
                        href={`/competences/${id}`}
                        className="font-medium text-accent underline-offset-2 hover:underline"
                      >
                        {titles.get(id) ?? id}
                      </Link>
                      {prerequisiteState && (
                        <StateBadge state={prerequisiteState} />
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted">{fr.skill.noPrerequisites}</p>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}
