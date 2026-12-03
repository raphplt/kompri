import {
  BotOff,
  GraduationCap,
  MessageSquareText,
  Sparkles,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { fr } from '../messages/fr';
import { LogoMark } from './logo';

const points = [
  { icon: Sparkles, text: fr.auth.shell.learn },
  { icon: MessageSquareText, text: fr.auth.shell.oral },
  { icon: GraduationCap, text: fr.auth.shell.renew },
];

/** Two-column frame shared by the sign-in, sign-up and password pages. */
export function AuthShell({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-line bg-raised shadow-[var(--shadow-lift)] lg:grid-cols-[5fr_6fr]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#5a43df] via-[#4630c4] to-[#2a1d8f] p-10 text-white lg:flex lg:flex-col dark:from-[#3b2ba8] dark:via-[#2b1f84] dark:to-[#140f38]">
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-20" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -bottom-24 size-72 rounded-full bg-glow/30 blur-3xl"
        />
        <div className="relative flex items-center gap-2.5 font-display text-xl font-extrabold">
          <LogoMark className="size-9" />
          {fr.title}
        </div>
        <p className="relative mt-10 font-display text-3xl leading-tight font-bold">
          {fr.auth.shell.title}
        </p>
        <ul className="relative mt-8 space-y-5">
          {points.map(({ icon: Icon, text }) => (
            <li key={text} className="flex gap-3">
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/15"
              >
                <Icon className="size-4.5" />
              </span>
              <span className="pt-1.5 text-white/90">{text}</span>
            </li>
          ))}
        </ul>
        <p className="relative mt-auto flex items-center gap-2 pt-10 text-sm text-white/75">
          <BotOff aria-hidden="true" className="size-4" />
          {fr.auth.shell.note}
        </p>
      </aside>
      <div className="p-6 sm:p-10">
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        {lead && <div className="mt-2 text-muted">{lead}</div>}
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
