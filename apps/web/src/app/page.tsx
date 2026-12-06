import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  GraduationCap,
  Layers,
  Mic,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Swords,
  Timer,
  Trophy,
} from 'lucide-react';
import type { ProgressResponse, TreeResponse } from '@kompri/shared';
import { SkillTree } from '../components/skill-tree';
import {
  Alert,
  ButtonLink,
  familyMeta,
  IconBubble,
  SectionHeader,
} from '../components/ui';
import { getProgress, getTree } from '../lib/data';
import { getCurrentUser } from '../lib/session';
import { fr } from '../messages/fr';

export const dynamic = 'force-dynamic';

const families = ['SANS_IA', 'AVEC_IA', 'CONTRE_IA', 'APRES_IA'] as const;
const stepIcons = [BookOpen, Swords, Mic, RefreshCw];

/** Illustration of an oral in progress (decorative, built from real UI pieces). */
function OralMockup() {
  const m = fr.home.mock;
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto w-full max-w-md select-none"
    >
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-accent/25 via-accent/5 to-glow/20 blur-2xl" />
      <div className="slide-in rounded-3xl border border-line bg-raised p-5 shadow-[var(--shadow-lift)]">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-faint uppercase">
              {m.question}
            </p>
            <p className="font-display text-base font-bold">{m.title}</p>
          </div>
          <div className="relative grid size-14 place-items-center">
            <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90">
              <circle
                cx="28"
                cy="28"
                r="24"
                fill="none"
                stroke="var(--line)"
                strokeWidth="5"
              />
              <circle
                cx="28"
                cy="28"
                r="24"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray="150.8"
                strokeDashoffset="50"
              />
            </svg>
            <span className="font-mono text-sm font-bold text-accent">
              {m.timer}
            </span>
          </div>
        </div>
        <div className="mt-4 flex gap-1.5">
          <span className="h-1.5 flex-1 rounded-full bg-accent" />
          <span className="h-1.5 flex-1 rounded-full bg-accent/60" />
          <span className="h-1.5 flex-1 rounded-full bg-line" />
        </div>
        <div className="mt-5 space-y-3 text-sm">
          <div className="flex gap-2.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
              <GraduationCap className="size-4" />
            </span>
            <p className="rounded-2xl rounded-tl-sm border border-line bg-surface px-3.5 py-2.5 leading-relaxed">
              {m.examiner.split('`').map((part, i) =>
                i % 2 ? (
                  <code
                    key={i}
                    className="rounded bg-accent-soft px-1 font-mono text-[0.8em] text-accent-strong"
                  >
                    {part}
                  </code>
                ) : (
                  part
                ),
              )}
            </p>
          </div>
          <div className="flex justify-end">
            <p className="max-w-[85%] rounded-2xl rounded-tr-sm bg-accent px-3.5 py-2.5 leading-relaxed text-white dark:text-slate-950">
              {m.answer}
              <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-current" />
            </p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-sunken px-3 py-2 text-xs text-muted">
          <Bot className="size-4" />
          {m.tutor}
        </div>
      </div>
      <div className="slide-in slide-delay-2 absolute right-2 -bottom-12 flex sm:-bottom-8 items-center gap-3 rounded-2xl border border-success/30 bg-raised px-4 py-3 shadow-[var(--shadow-lift)] sm:-right-6 lg:-right-10">
        <span className="grid size-9 place-items-center rounded-full bg-success-soft text-success">
          <Trophy className="size-5" />
        </span>
        <div>
          <p className="text-sm font-bold text-success">{m.result}</p>
          <p className="font-display text-lg leading-none font-bold">
            {m.score}
          </p>
        </div>
      </div>
    </div>
  );
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  let tree: TreeResponse | null = null;
  let progress: ProgressResponse | null = null;
  let signedIn = false;
  try {
    tree = await getTree();
    signedIn = !!(await getCurrentUser());
    progress = await getProgress();
  } catch {
    /* Rendered below as an unavailability message. */
  }
  const published = tree?.skills.filter((s) => s.status === 'published') ?? [];
  const stats = tree
    ? [
        { value: published.length, label: fr.home.stats.skills, icon: Layers },
        {
          value: published.reduce((sum, s) => sum + s.lessonCount, 0),
          label: fr.home.stats.lessons,
          icon: BookOpen,
        },
        {
          value: published.reduce((sum, s) => sum + s.challengeCount, 0),
          label: fr.home.stats.challenges,
          icon: Swords,
        },
        {
          value: tree.domains.length,
          label: fr.home.stats.domains,
          icon: Sparkles,
        },
      ]
    : [];

  return (
    <>
      {query.compte === 'supprime' && (
        <div className="mb-8">
          <Alert tone="success">
            Ton compte et toutes tes données ont été supprimés.
          </Alert>
        </div>
      )}

      <section className="bleed aurora relative -mt-10 overflow-hidden border-b border-line/60">
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pt-16 pb-24 lg:grid-cols-[1.15fr_1fr] lg:pt-24">
          <div className="slide-in">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-accent/20 bg-raised/80 px-3.5 py-1.5 text-sm font-semibold text-accent shadow-sm backdrop-blur">
              <Sparkles aria-hidden="true" className="size-4" />
              {fr.home.eyebrow}
            </p>
            <h1 className="text-[2.15rem] leading-[1.05] font-extrabold tracking-tight sm:text-6xl lg:text-[3.6rem] xl:text-[4.1rem]">
              <span className="sm:whitespace-nowrap">{fr.home.heroLead}</span>
              <br />
              <span className="text-gradient sm:whitespace-nowrap">
                {fr.home.heroAccent}
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted sm:text-xl">
              {fr.home.heroText}
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              {signedIn ? (
                <ButtonLink
                  href="/tableau-de-bord"
                  className="px-6 py-3 text-base"
                >
                  {fr.home.continue}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </ButtonLink>
              ) : (
                <ButtonLink href="/inscription" className="px-6 py-3 text-base">
                  {fr.home.start}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </ButtonLink>
              )}
              <ButtonLink
                href="#parcours"
                variant="secondary"
                className="px-6 py-3 text-base"
              >
                {fr.home.explore}
              </ButtonLink>
            </div>
            <ul className="mt-9 grid gap-2.5 text-sm text-muted sm:grid-cols-1">
              {fr.home.proof.map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckCircle2
                    aria-hidden="true"
                    className="size-4 text-success"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <OralMockup />
        </div>
      </section>

      {stats.length > 0 && (
        <section aria-label="Le parcours en chiffres" className="-mt-10">
          <dl className="relative grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-[var(--shadow-soft)] lg:grid-cols-4">
            {stats.map(({ value, label, icon: Icon }) => (
              <div
                key={label}
                className="flex flex-col-reverse bg-raised px-5 py-5"
              >
                <dt className="mt-1 pl-8 text-sm text-muted">{label}</dt>
                <dd className="flex items-center gap-3 font-display text-3xl leading-none font-extrabold tabular-nums">
                  <Icon aria-hidden="true" className="size-5 text-accent" />
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className="mt-24" aria-labelledby="methode">
        <SectionHeader
          id="methode"
          eyebrow={fr.home.stepsEyebrow}
          title={fr.home.stepsTitle}
          description={fr.home.stepsLead}
        />
        <ol className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {fr.home.steps.map((step, index) => {
            const Icon = stepIcons[index]!;
            return (
              <li
                key={step.title}
                className="relative rounded-2xl border border-line bg-raised p-6 shadow-[var(--shadow-soft)]"
              >
                <div className="flex items-center justify-between">
                  <IconBubble icon={Icon} />
                  <span
                    aria-hidden="true"
                    data-step={String(index + 1).padStart(2, '0')}
                    className="font-display text-4xl font-extrabold text-line before:content-[attr(data-step)]"
                  />
                </div>
                <h3 className="mt-5 text-lg font-bold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {step.text}
                </p>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="mt-24" aria-labelledby="familles">
        <SectionHeader
          id="familles"
          eyebrow={fr.home.familiesEyebrow}
          title={fr.home.familiesTitle}
          description={fr.home.familiesText}
        />
        <ul className="mt-10 grid gap-5 sm:grid-cols-2">
          {families.map((family) => {
            const { icon: Icon, band, badge } = familyMeta[family];
            return (
              <li
                key={family}
                className={`flex gap-4 rounded-2xl border border-line bg-gradient-to-br ${band} to-transparent p-6`}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-12 shrink-0 place-items-center rounded-xl ${badge}`}
                >
                  <Icon className="size-6" />
                </span>
                <div>
                  <h3 className="text-lg font-bold">
                    {fr.families[family].label}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    {fr.families[family].text}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section
        className="mt-24 overflow-hidden rounded-3xl border border-line bg-raised shadow-[var(--shadow-soft)]"
        aria-labelledby="principe"
      >
        <h2
          id="principe"
          className="border-b border-line px-6 py-6 text-center text-2xl font-extrabold tracking-tight sm:text-3xl"
        >
          {fr.home.principleTitle}
        </h2>
        <div className="grid md:grid-cols-2">
          <div className="p-6 sm:p-8">
            <p className="flex items-center gap-2 font-bold text-success">
              <Bot aria-hidden="true" className="size-5" />
              {fr.home.learnTitle}
            </p>
            <ul className="mt-4 space-y-3 text-muted">
              {fr.home.learnItems.map((item) => (
                <li key={item} className="flex gap-2.5">
                  <CheckCircle2
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-success"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="border-t border-line bg-sunken/60 p-6 sm:p-8 md:border-t-0 md:border-l">
            <p className="flex items-center gap-2 font-bold text-accent">
              <ShieldCheck aria-hidden="true" className="size-5" />
              {fr.home.proveTitle}
            </p>
            <ul className="mt-4 space-y-3 text-muted">
              {fr.home.proveItems.map((item) => (
                <li key={item} className="flex gap-2.5">
                  <Timer
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-accent"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section
        id="parcours"
        className="mt-24 scroll-mt-24"
        aria-labelledby="parcours-titre"
      >
        <SectionHeader
          id="parcours-titre"
          eyebrow={fr.home.treeEyebrow}
          title={fr.home.treeTitle}
          description={fr.home.treeText}
        />
        <div className="mt-10">
          {tree ? (
            <SkillTree tree={tree} progress={progress} />
          ) : (
            <Alert>{fr.tree.unavailable}</Alert>
          )}
        </div>
      </section>

      {!signedIn && (
        <section className="relative mt-24 overflow-hidden rounded-3xl bg-gradient-to-br from-accent to-accent-strong px-6 py-14 text-center text-white sm:px-12 dark:text-slate-950">
          <div className="dot-grid pointer-events-none absolute inset-0 opacity-30" />
          <div className="relative">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              {fr.home.ctaTitle}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-lg opacity-90">
              {fr.home.ctaText}
            </p>
            <ButtonLink
              href="/inscription"
              variant="secondary"
              className="mt-8 border-transparent px-6 py-3 text-base"
            >
              {fr.home.start}
              <ArrowRight aria-hidden="true" className="size-4" />
            </ButtonLink>
          </div>
        </section>
      )}
    </>
  );
}
