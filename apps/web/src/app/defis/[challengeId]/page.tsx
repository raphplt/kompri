import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import {
  attemptResponseSchema,
  challengeDetailSchema,
  oralQuestionCount,
  z,
} from '@kompri/shared';
import {
  SubmitWorkForm,
  StartOralForm,
} from '../../../components/challenge-forms';
import { Markdown } from '../../../components/markdown';
import {
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  ClipboardList,
  FileCode2,
  History,
  Mic,
  PackageCheck,
  Scale,
  Send,
} from 'lucide-react';
import {
  Breadcrumbs,
  ButtonLink,
  Card,
  Duration,
  FamilyBadge,
  familyMeta,
  IconBubble,
  StateBadge,
} from '../../../components/ui';
import { api, ApiRequestError } from '../../../lib/api';
import { getProgress, getSkill, stateOf } from '../../../lib/data';
import { formatDateTime } from '../../../lib/format';
import { getCurrentUser, getToken } from '../../../lib/session';
import { fr } from '../../../messages/fr';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ challengeId: string }> };

const getChallenge = cache(async (id: string) => {
  try {
    return await api(
      `/challenges/${encodeURIComponent(id)}`,
      challengeDetailSchema,
    );
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status))
      return null;
    throw error;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const challenge = await getChallenge((await params).challengeId).catch(
    () => null,
  );
  return challenge ? { title: challenge.title } : {};
}

// Oral settings are enforced by the API; these values only inform the learner.
const configuredQuestions = Number(process.env.ORAL_QUESTION_COUNT ?? 3);
const oralMinutes = Math.round(
  Number(process.env.ORAL_ANSWER_SECONDS ?? 240) / 60,
);

export default async function ChallengePage({ params }: Props) {
  const { challengeId } = await params;
  const challenge = await getChallenge(challengeId);
  if (!challenge) notFound();
  const [skill, user, progress] = await Promise.all([
    getSkill(challenge.skillId),
    getCurrentUser(),
    getProgress(),
  ]);
  if (!skill) notFound();
  const state = stateOf(progress, skill);
  const attempts = user
    ? await api(
        `/attempts?challengeId=${encodeURIComponent(challenge.id)}`,
        z.array(attemptResponseSchema),
        { token: await getToken() },
      )
    : [];
  const canAttempt = skill.status === 'published';
  const locked = state === 'locked';
  const oralQuestions = oralQuestionCount(
    configuredQuestions,
    challenge.rubric.criteria.length,
  );
  const maxPoints = challenge.rubric.criteria.reduce(
    (sum, c) => sum + c.maxScore,
    0,
  );

  const FamilyIcon = familyMeta[challenge.family].icon;
  const steps = [
    {
      icon: FileCode2,
      title: fr.challenge.steps.work,
      text: fr.challenge.steps.workText,
    },
    {
      icon: Mic,
      title: fr.challenge.steps.oral,
      text: fr.challenge.steps.oralText(oralQuestions, oralMinutes),
    },
    {
      icon: BadgeCheck,
      title: fr.challenge.steps.validate,
      text: fr.challenge.steps.validateText(
        Math.round(challenge.rubric.passRatio * 100),
      ),
    },
  ];

  return (
    <>
      <section className="bleed aurora relative -mt-10 mb-12 border-b border-line/60">
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-50" />
        <div
          className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${familyMeta[challenge.family].band} to-transparent`}
        />
        <div className="relative mx-auto max-w-6xl px-4 pt-8 pb-12">
          <Breadcrumbs
            items={[
              { href: '/#parcours', label: fr.nav.path },
              { href: `/competences/${skill.id}`, label: skill.title },
              { label: challenge.title },
            ]}
          />
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
            <span
              aria-hidden="true"
              className="grid size-16 shrink-0 place-items-center rounded-2xl border border-line bg-raised shadow-[var(--shadow-lift)]"
            >
              <FamilyIcon className="size-8 text-accent" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <FamilyBadge family={challenge.family} />
                {state && <StateBadge state={state} />}
                {challenge.estimatedMinutes && (
                  <Duration minutes={challenge.estimatedMinutes} />
                )}
              </div>
              <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">
                {challenge.title}
              </h1>
              {challenge.summary && (
                <p className="mt-4 max-w-3xl text-lg leading-relaxed text-muted">
                  {challenge.summary}
                </p>
              )}
              <p className="mt-2 text-sm text-faint">
                {fr.families[challenge.family].text}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-12">
          <section aria-labelledby="consigne">
            <h2
              id="consigne"
              className="mb-5 flex items-center gap-3 text-2xl font-bold"
            >
              <IconBubble icon={ClipboardList} />
              {fr.challenge.instructions}
            </h2>
            <Markdown source={challenge.instructions} />
          </section>
          {challenge.deliverable && (
            <section aria-labelledby="livrable">
              <h2
                id="livrable"
                className="mb-5 flex items-center gap-3 text-2xl font-bold"
              >
                <IconBubble icon={PackageCheck} tone="glow" />
                {fr.challenge.deliverable}
              </h2>
              <Markdown source={challenge.deliverable} />
            </section>
          )}
          <section aria-labelledby="grille">
            <h2
              id="grille"
              className="mb-2 flex flex-wrap items-center gap-3 text-2xl font-bold"
            >
              <IconBubble icon={Scale} tone="success" />
              {fr.challenge.rubric}
              <span className="rounded-full bg-sunken px-2.5 py-0.5 text-sm font-semibold text-muted">
                {maxPoints} pts
              </span>
            </h2>
            <p className="mb-5 text-muted">
              {fr.challenge.rubricIntro(
                Math.round(challenge.rubric.passRatio * 100),
              )}
            </p>
            <ol className="space-y-3">
              {challenge.rubric.criteria.map((criterion, index) => (
                <li key={criterion.id}>
                  <details className="group rounded-2xl border border-line bg-raised shadow-[var(--shadow-soft)] transition open:border-accent/40">
                    <summary className="flex cursor-pointer list-none items-center gap-4 p-4 [&::-webkit-details-marker]:hidden">
                      <span
                        aria-hidden="true"
                        className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft font-display text-sm font-bold text-accent"
                      >
                        {index + 1}
                      </span>
                      <span className="flex-1 font-semibold">
                        {criterion.description}
                      </span>
                      <span className="shrink-0 rounded-full bg-sunken px-2.5 py-0.5 text-sm font-bold text-accent">
                        {fr.challenge.points(criterion.maxScore)}
                      </span>
                      {criterion.levels && (
                        <ChevronDown
                          aria-hidden="true"
                          className="size-4 shrink-0 text-faint transition group-open:rotate-180"
                        />
                      )}
                    </summary>
                    {criterion.levels && (
                      <ol className="space-y-2 border-t border-line px-4 py-4 text-sm">
                        {criterion.levels.map((level) => (
                          <li key={level.score} className="flex gap-3">
                            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-bold text-accent">
                              {level.score}
                            </span>
                            <span className="text-muted">
                              {level.description}
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </details>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          <div className="space-y-6 lg:sticky lg:top-24">
            <Card>
              <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
                <Send aria-hidden="true" className="size-5 text-accent" />
                {fr.challenge.submitTitle}
              </h2>
              {!canAttempt ? (
                <p className="text-sm text-muted">{fr.challenge.upcoming}</p>
              ) : !user ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted">
                    {fr.challenge.loginToSubmit}
                  </p>
                  <ButtonLink href={`/connexion?suite=/defis/${challenge.id}`}>
                    {fr.nav.login}
                  </ButtonLink>
                </div>
              ) : (
                <>
                  <p className="mb-4 text-sm text-muted">
                    {fr.challenge.submitHelp}
                  </p>
                  <SubmitWorkForm challengeId={challenge.id} />
                </>
              )}
            </Card>

            {attempts.length > 0 && (
              <Card>
                <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
                  <History aria-hidden="true" className="size-5 text-accent" />
                  {fr.challenge.attempts}
                </h2>
                <ul className="space-y-4">
                  {attempts.map((attempt) => (
                    <li
                      key={attempt.id}
                      className="border-b border-line pb-4 last:border-0 last:pb-0"
                    >
                      <p className="text-sm font-semibold">
                        {fr.challenge.attemptOn(
                          formatDateTime(attempt.createdAt),
                        )}
                      </p>
                      <pre className="mt-2 max-h-32 overflow-auto rounded-lg border border-line bg-sunken p-3 font-mono text-xs text-muted">
                        {attempt.work.slice(0, 600)}
                        {attempt.work.length > 600 ? '…' : ''}
                      </pre>
                      <div className="mt-3">
                        {attempt.oral ? (
                          <Link
                            href={`/oraux/${attempt.oral.id}`}
                            className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                          >
                            {attempt.oral.status === 'active'
                              ? fr.challenge.resumeOral
                              : fr.challenge.viewOral}
                            <ArrowRight aria-hidden="true" className="size-4" />
                          </Link>
                        ) : (
                          <StartOralForm
                            attemptId={attempt.id}
                            questions={oralQuestions}
                            minutes={oralMinutes}
                            placement={locked}
                          />
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <section
              aria-labelledby="deroulement"
              className="rounded-2xl border border-dashed border-line p-5"
            >
              <h2
                id="deroulement"
                className="mb-4 text-sm font-bold tracking-wide text-faint uppercase"
              >
                {fr.challenge.steps.title}
              </h2>
              <ol className="space-y-4">
                {steps.map(({ icon: Icon, title, text }, index) => (
                  <li key={title} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"
                    >
                      <Icon className="size-4.5" />
                    </span>
                    <div>
                      <p className="font-semibold">
                        <span className="sr-only">{index + 1}. </span>
                        {title}
                      </p>
                      <p className="text-sm text-muted">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </aside>
      </div>
    </>
  );
}
