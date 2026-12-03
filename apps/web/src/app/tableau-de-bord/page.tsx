import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ProgressResponse } from '@kompri/shared';
import type { ReactNode } from 'react';
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Compass,
  Gauge,
  Mic,
  RefreshCw,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { domainIcons } from '../../components/skill-tree';
import {
  ButtonLink,
  Card,
  IconBubble,
  ProgressBar,
  ProgressRing,
  StateBadge,
} from '../../components/ui';
import { getProgress, getTree } from '../../lib/data';
import { formatDate, formatDateTime } from '../../lib/format';
import { getCurrentUser } from '../../lib/session';
import { fr } from '../../messages/fr';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: fr.dashboard.title };

const soon = 30 * 24 * 60 * 60 * 1000;
type Entry = ProgressResponse['skills'][number];

export default async function Dashboard() {
  const user = await getCurrentUser();
  if (!user) redirect('/connexion?suite=/tableau-de-bord');
  const [tree, progress] = await Promise.all([getTree(), getProgress()]);
  if (!progress) redirect('/connexion');
  const skills = new Map(tree.skills.map((s) => [s.id, s]));
  const now = Date.now();
  const byState = (state: string) =>
    progress.skills.filter((s) => s.state === state && skills.has(s.skillId));
  const validated = byState('validated');
  const expiring = validated.filter(
    (s) => s.expiresAt && Date.parse(s.expiresAt) - now < soon,
  );
  const toRenew = [...byState('expired'), ...expiring];
  const available = byState('available');
  const published = tree.skills.filter((s) => s.status === 'published').length;

  const totalLessons = tree.skills.reduce(
    (sum, s) => sum + (s.status === 'published' ? s.lessonCount : 0),
    0,
  );
  const stateOfSkill = new Map(
    progress.skills.map((s) => [s.skillId, s.state]),
  );
  const domains = tree.domains
    .map((domain) => {
      const inDomain = tree.skills.filter(
        (s) => s.domain === domain.id && s.status === 'published',
      );
      return {
        ...domain,
        total: inDomain.length,
        done: inDomain.filter((s) => stateOfSkill.get(s.id) === 'validated')
          .length,
      };
    })
    .filter((d) => d.total > 0);
  const passedOrals = progress.recentOrals.filter(
    (o) => o.verdict === 'PASSED',
  ).length;

  const list = (entries: Entry[], detail?: (e: Entry) => string | null) =>
    entries.length ? (
      <ul className="space-y-2">
        {entries.map((entry) => (
          <li key={entry.skillId}>
            <Link
              href={`/competences/${entry.skillId}`}
              className="group flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 transition hover:border-accent/60 hover:bg-accent-soft/40"
            >
              <span className="min-w-0 font-medium group-hover:text-accent">
                {skills.get(entry.skillId)?.title}
              </span>
              <span className="flex shrink-0 items-center gap-2 text-xs text-faint">
                {detail?.(entry)}
                <StateBadge state={entry.state} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    ) : (
      <p className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-faint">
        {fr.dashboard.empty}
      </p>
    );

  const column = (
    icon: LucideIcon,
    tone: 'accent' | 'warning' | 'success',
    title: string,
    body: ReactNode,
  ) => (
    <Card>
      <h2 className="mb-4 flex items-center gap-3 font-bold">
        <IconBubble icon={icon} tone={tone} className="size-9" />
        {title}
      </h2>
      {body}
    </Card>
  );

  return (
    <>
      <section className="bleed aurora relative -mt-10 mb-10 border-b border-line/60">
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-50" />
        <div className="relative mx-auto flex max-w-6xl flex-col gap-8 px-4 pt-10 pb-12 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-bold tracking-widest text-accent uppercase">
              {fr.dashboard.title}
            </p>
            <h1 className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">
              {fr.dashboard.hello(user.displayName ?? user.email)}
            </h1>
            <p className="mt-3 text-lg text-muted">
              {fr.dashboard.progress(validated.length, published)}
              {' · '}
              {fr.dashboard.lessonsRead(
                progress.completedLessons.length,
                totalLessons,
              )}
            </p>
          </div>
          <ProgressRing
            value={validated.length}
            max={published}
            size={132}
            stroke={11}
            tone="success"
            label={fr.dashboard.progress(validated.length, published)}
          >
            <span>
              <span className="block font-display text-3xl leading-none font-extrabold tabular-nums">
                {published
                  ? Math.round((validated.length / published) * 100)
                  : 0}{' '}
                %
              </span>
              <span className="mt-1 block text-xs font-semibold text-muted">
                {fr.dashboard.ofPath}
              </span>
            </span>
          </ProgressRing>
        </div>
      </section>

      {progress.activeOralId && (
        <div
          role="status"
          className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-warning/40 bg-warning-soft p-5"
        >
          <p className="flex items-center gap-3 font-semibold text-ink">
            <span className="pulse-ring grid size-10 place-items-center rounded-full bg-warning text-white dark:text-slate-950">
              <Mic aria-hidden="true" className="size-5" />
            </span>
            {fr.dashboard.activeOral}
          </p>
          <ButtonLink href={`/oraux/${progress.activeOralId}`}>
            {fr.dashboard.resume}
            <ArrowRight aria-hidden="true" className="size-4" />
          </ButtonLink>
        </div>
      )}

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: Trophy,
            tone: 'success' as const,
            value: `${validated.length} / ${published}`,
            label: fr.dashboard.validated,
          },
          {
            icon: BookOpenCheck,
            tone: 'accent' as const,
            value: `${progress.completedLessons.length} / ${totalLessons}`,
            label: fr.dashboard.lessonsStat,
          },
          {
            icon: Mic,
            tone: 'glow' as const,
            value: passedOrals,
            label: fr.dashboard.passedStat,
          },
          {
            icon: Gauge,
            tone: 'neutral' as const,
            value: `${Math.max(0, progress.quota.limit - progress.quota.used)} / ${progress.quota.limit}`,
            label: fr.dashboard.quotaStat(progress.quota.windowHours),
          },
        ].map(({ icon: Icon, tone, value, label }) => (
          <div
            key={label}
            className="flex flex-col-reverse rounded-2xl border border-line bg-raised p-4 shadow-[var(--shadow-soft)]"
          >
            <dt className="mt-2 text-sm text-muted">{label}</dt>
            <dd className="flex items-center gap-3 font-display text-2xl leading-none font-bold tabular-nums">
              <IconBubble icon={Icon} tone={tone} />
              {value}
            </dd>
          </div>
        ))}
      </dl>

      {progress.nextLesson && (
        <section className="relative mt-8 overflow-hidden rounded-3xl bg-gradient-to-br from-accent to-accent-strong p-6 text-white shadow-[var(--shadow-lift)] sm:p-8 dark:text-slate-950">
          <div className="dot-grid pointer-events-none absolute inset-0 opacity-20" />
          <div className="relative flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <span
                aria-hidden="true"
                className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 dark:bg-slate-950/10"
              >
                <BookOpen className="size-7" />
              </span>
              <div>
                <h2 className="text-sm font-semibold tracking-wide uppercase opacity-80">
                  {fr.dashboard.nextLesson}
                </h2>
                <p className="mt-1 font-display text-2xl font-bold">
                  {progress.nextLesson.title}
                </p>
                <p className="opacity-80">
                  {skills.get(progress.nextLesson.skillId)?.title}
                </p>
              </div>
            </div>
            <Link
              href={`/competences/${progress.nextLesson.skillId}/${progress.nextLesson.slug}`}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-accent-strong shadow-lg transition hover:-translate-y-0.5 dark:bg-slate-950 dark:text-accent"
            >
              {fr.dashboard.readLesson}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </section>
      )}

      <div className="mt-10 grid gap-6 lg:grid-cols-3">
        {column(
          Compass,
          'accent',
          fr.dashboard.available,
          list(available.slice(0, 8)),
        )}
        {column(
          RefreshCw,
          'warning',
          fr.dashboard.toRenew,
          list(toRenew, (e) => (e.expiresAt ? formatDate(e.expiresAt) : null)),
        )}
        {column(
          Trophy,
          'success',
          fr.dashboard.validated,
          list(validated, (e) =>
            e.expiresAt ? formatDate(e.expiresAt) : null,
          ),
        )}
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-[2fr_3fr]">
        <section aria-labelledby="domaines">
          <h2 id="domaines" className="mb-4 text-xl font-bold">
            {fr.dashboard.byDomain}
          </h2>
          <ul className="space-y-4 rounded-2xl border border-line bg-raised p-5 shadow-[var(--shadow-soft)]">
            {domains.map((domain) => {
              const Icon = domainIcons[domain.id] ?? Compass;
              return (
                <li key={domain.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2 font-semibold">
                      <Icon aria-hidden="true" className="size-4 text-accent" />
                      {domain.title}
                    </span>
                    <span className="text-faint tabular-nums">
                      {domain.done} / {domain.total}
                    </span>
                  </div>
                  <ProgressBar
                    value={domain.done}
                    max={domain.total}
                    tone="success"
                    label={`${domain.title} : ${fr.tree.validatedCount(domain.done, domain.total)}`}
                  />
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="oraux">
          <h2 id="oraux" className="mb-1 text-xl font-bold">
            {fr.dashboard.recentOrals}
          </h2>
          <p className="mb-4 text-sm text-muted">
            {fr.dashboard.quota(
              progress.quota.used,
              progress.quota.limit,
              progress.quota.windowHours,
            )}
          </p>
          {progress.recentOrals.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-raised shadow-[var(--shadow-soft)]">
              {progress.recentOrals.map((oral) => {
                const tone =
                  oral.verdict === 'PASSED'
                    ? 'success'
                    : oral.verdict === 'FAILED'
                      ? 'warning'
                      : 'accent';
                return (
                  <li key={oral.id}>
                    <Link
                      href={`/oraux/${oral.id}`}
                      className="group flex items-center gap-4 p-4 transition hover:bg-accent-soft/40"
                    >
                      <IconBubble
                        icon={
                          oral.verdict === 'PASSED'
                            ? CheckCircle2
                            : oral.verdict === 'FAILED'
                              ? RotateCcw
                              : Mic
                        }
                        tone={tone}
                        className="size-9"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold group-hover:text-accent">
                          {oral.challengeTitle}
                        </span>
                        <span className="text-sm text-faint">
                          {skills.get(oral.skillId)?.title} ·{' '}
                          {formatDateTime(oral.startedAt)}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 text-sm font-semibold ${
                          tone === 'success'
                            ? 'text-success'
                            : tone === 'warning'
                              ? 'text-warning'
                              : 'text-accent'
                        }`}
                      >
                        {oral.verdict
                          ? fr.dashboard.verdict[oral.verdict]
                          : fr.dashboard.oralStatus[oral.status]}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">
              {fr.dashboard.noOrals}
            </p>
          )}
        </section>
      </div>
    </>
  );
}
