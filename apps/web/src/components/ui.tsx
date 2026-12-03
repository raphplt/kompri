import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  Clock3,
  Hammer,
  Lock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ChallengeFamily, SkillState } from '@kompri/shared';
import { fr } from '../messages/fr';

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-semibold transition duration-150 disabled:cursor-not-allowed disabled:opacity-60 active:translate-y-px';

export const buttonClass = {
  primary: `${buttonBase} bg-accent text-white shadow-[0_8px_20px_-8px] shadow-accent/60 hover:bg-accent-strong dark:text-slate-950`,
  secondary: `${buttonBase} border border-line bg-raised text-ink shadow-sm hover:border-accent/60 hover:text-accent`,
  danger: `${buttonBase} bg-danger text-white hover:opacity-90 dark:text-slate-950`,
  ghost:
    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted transition hover:bg-accent-soft hover:text-accent',
};

export function ButtonLink({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<typeof Link> & { variant?: keyof typeof buttonClass }) {
  return <Link className={`${buttonClass[variant]} ${className}`} {...props} />;
}

export function Card({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-line bg-raised p-5 shadow-[var(--shadow-soft)] ${className}`}
    >
      {children}
    </div>
  );
}

/** Clickable card: the whole surface is the link. */
export function CardLink({
  className = '',
  ...props
}: ComponentProps<typeof Link>) {
  return (
    <Link
      className={`group block rounded-2xl border border-line bg-raised p-5 shadow-[var(--shadow-soft)] transition duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-[var(--shadow-lift)] ${className}`}
      {...props}
    />
  );
}

export function IconBubble({
  icon: Icon,
  tone = 'accent',
  className = '',
}: {
  icon: LucideIcon;
  tone?: 'accent' | 'success' | 'warning' | 'neutral' | 'glow';
  className?: string;
}) {
  const tones = {
    accent: 'bg-accent-soft text-accent',
    success: 'bg-success-soft text-success',
    warning: 'bg-warning-soft text-warning',
    neutral: 'bg-sunken text-faint',
    glow: 'bg-warning-soft text-warning',
  };
  return (
    <span
      aria-hidden="true"
      className={`grid size-10 shrink-0 place-items-center rounded-xl ${tones[tone]} ${className}`}
    >
      <Icon className="size-5" strokeWidth={2} />
    </span>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  id,
  className = '',
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <div className={`max-w-3xl ${className}`}>
      {eyebrow && (
        <p className="mb-2 text-sm font-semibold tracking-wide text-accent uppercase">
          {eyebrow}
        </p>
      )}
      <h2
        id={id}
        className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl"
      >
        {title}
      </h2>
      {description && (
        <p className="mt-3 text-lg leading-relaxed text-muted">{description}</p>
      )}
    </div>
  );
}

/**
 * Circular progress. With a label it is exposed as an image; without one it is
 * decorative and its children carry the accessible information.
 */
export function ProgressRing({
  value,
  max,
  size = 72,
  stroke = 7,
  label,
  tone = 'accent',
  children,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  label?: string;
  tone?: 'accent' | 'success' | 'warning' | 'danger';
  children?: ReactNode;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const colors = {
    accent: 'var(--accent)',
    success: 'var(--success)',
    warning: 'var(--warning)',
    danger: 'var(--danger)',
  };
  return (
    <div
      className="relative inline-grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
      {...(label ? { role: 'img', 'aria-label': label } : {})}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--line)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={colors[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-center">
        {children}
      </span>
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  label,
  tone = 'accent',
  className = '',
}: {
  value: number;
  max: number;
  label: string;
  tone?: 'accent' | 'success' | 'warning' | 'danger';
  className?: string;
}) {
  const colors = {
    accent: 'bg-accent',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
  };
  const ratio = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div
      className={`h-2 overflow-hidden rounded-full bg-line ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-label={label}
    >
      <div
        className={`h-full rounded-full ${colors[tone]}`}
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  );
}

export function Stat({
  icon,
  value,
  label,
  tone = 'accent',
}: {
  icon: LucideIcon;
  value: ReactNode;
  label: string;
  tone?: 'accent' | 'success' | 'warning' | 'neutral' | 'glow';
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-raised p-4 shadow-[var(--shadow-soft)]">
      <IconBubble icon={icon} tone={tone} />
      <div>
        <p className="font-display text-2xl leading-none font-bold text-ink tabular-nums">
          {value}
        </p>
        <p className="mt-1 text-sm text-muted">{label}</p>
      </div>
    </div>
  );
}

const stateStyle: Record<SkillState, string> = {
  validated: 'bg-success-soft text-success border-success/30',
  expired: 'bg-warning-soft text-warning border-warning/30',
  available: 'bg-accent-soft text-accent border-accent/30',
  locked: 'bg-sunken text-faint border-line',
  upcoming: 'bg-sunken text-faint border-line',
};
export const stateIcon: Record<SkillState, LucideIcon> = {
  validated: CheckCircle2,
  expired: RefreshCw,
  available: Sparkles,
  locked: Lock,
  upcoming: CircleDashed,
};

export function StateBadge({ state }: { state: SkillState }) {
  const Icon = stateIcon[state];
  return (
    <span
      title={fr.stateHelp[state]}
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${stateStyle[state]}`}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {fr.states[state]}
    </span>
  );
}

export const familyMeta: Record<
  ChallengeFamily,
  { icon: LucideIcon; badge: string; band: string }
> = {
  SANS_IA: {
    icon: Hammer,
    badge: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
    band: 'from-sky-500/15',
  },
  AVEC_IA: {
    icon: Bot,
    badge:
      'bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200',
    band: 'from-violet-500/15',
  },
  CONTRE_IA: {
    icon: ShieldAlert,
    badge: 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200',
    band: 'from-rose-500/15',
  },
  APRES_IA: {
    icon: Wrench,
    badge:
      'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
    band: 'from-emerald-500/15',
  },
};

export function FamilyBadge({ family }: { family: ChallengeFamily }) {
  const { icon: Icon, badge } = familyMeta[family];
  return (
    <span
      title={fr.families[family].text}
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold tracking-wide whitespace-nowrap uppercase ${badge}`}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {fr.families[family].label}
    </span>
  );
}

export function Duration({ minutes }: { minutes: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-faint">
      <Clock3 aria-hidden="true" className="size-3.5" />
      {fr.duration(minutes)}
    </span>
  );
}

export function Alert({
  children,
  tone = 'danger',
}: {
  children: ReactNode;
  tone?: 'danger' | 'warning' | 'success' | 'info';
}) {
  const tones = {
    danger: 'border-danger/40 bg-danger-soft text-danger',
    warning: 'border-warning/40 bg-warning-soft text-warning',
    success: 'border-success/40 bg-success-soft text-success',
    info: 'border-accent/40 bg-accent-soft text-accent-strong',
  };
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`rounded-xl border px-4 py-3 text-sm font-medium ${tones[tone]}`}
    >
      {children}
    </div>
  );
}

export function Breadcrumbs({
  items,
}: {
  items: { href?: string; label: string }[];
}) {
  return (
    <nav aria-label="Fil d’Ariane" className="mb-6 text-sm text-faint">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((item, index) => (
          <li key={index} className="flex items-center gap-1.5">
            {index > 0 && (
              <ChevronRight
                aria-hidden="true"
                className="size-3.5 text-faint/70"
              />
            )}
            {item.href ? (
              <Link href={item.href} className="hover:text-accent">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-muted">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export const inputClass =
  'mt-1 block w-full rounded-xl border border-line bg-raised px-3.5 py-2.5 text-ink shadow-sm transition placeholder:text-faint hover:border-faint/60 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15';
export const labelClass = 'block text-sm font-semibold text-ink';
