import Link from 'next/link';
import {
  BookOpen,
  Braces,
  Clock3,
  Compass,
  Database,
  LayoutTemplate,
  Server,
  ShieldCheck,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ProgressResponse, TreeResponse } from '@kompri/shared';
import { stateOf } from '../lib/data';
import { fr } from '../messages/fr';
import { StateBadge } from './ui';

export const domainIcons: Record<string, LucideIcon> = {
  foundations: Compass,
  frontend: LayoutTemplate,
  javascript: Braces,
  backend: Server,
  data: Database,
  quality: ShieldCheck,
};

const stateAccent = {
  validated: 'before:bg-success',
  expired: 'before:bg-warning',
  available: 'before:bg-accent',
  locked: 'before:bg-line',
  upcoming: 'before:bg-line',
} as const;

export function SkillTree({
  tree,
  progress,
}: {
  tree: TreeResponse;
  progress: ProgressResponse | null;
}) {
  const titles = new Map(tree.skills.map((s) => [s.id, s.title]));
  const domains = tree.domains
    .map((domain) => {
      const skills = tree.skills.filter((s) => s.domain === domain.id);
      return {
        domain,
        skills,
        Icon: domainIcons[domain.id] ?? Compass,
        validated: progress
          ? skills.filter((s) => stateOf(progress, s) === 'validated').length
          : null,
      };
    })
    .filter(({ skills }) => skills.length > 0);
  return (
    <div className="space-y-14">
      <nav aria-label={fr.tree.domainsNav}>
        <ul className="flex flex-wrap gap-2">
          {domains.map(({ domain, skills, Icon, validated }) => (
            <li key={domain.id}>
              <a
                href={`#domaine-${domain.id}`}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-raised py-1.5 pr-2 pl-3 text-sm font-semibold shadow-[var(--shadow-soft)] transition hover:border-accent/50 hover:text-accent"
              >
                <Icon aria-hidden="true" className="size-4 text-accent" />
                {domain.title}
                <span className="rounded-full bg-sunken px-2 py-0.5 text-xs text-muted">
                  {validated === null ? (
                    <>
                      {skills.length}
                      <span className="sr-only">
                        {' '}
                        {fr.tree.skillsLabel(skills.length)}
                      </span>
                    </>
                  ) : (
                    <>
                      {validated} / {skills.length}
                      <span className="sr-only">
                        {' '}
                        {fr.tree.validatedLabel(validated)}
                      </span>
                    </>
                  )}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {domains.map(({ domain, skills, Icon, validated }, index) => {
        return (
          <section key={domain.id} aria-labelledby={`domaine-${domain.id}`}>
            <div className="mb-5 flex flex-wrap items-center gap-4">
              <span
                aria-hidden="true"
                className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-accent to-accent-strong text-white shadow-[var(--shadow-lift)] dark:text-slate-950"
              >
                <Icon className="size-6" />
              </span>
              <div className="min-w-56 flex-1">
                <p className="text-xs font-bold tracking-widest text-faint uppercase">
                  {fr.tree.domain} {String(index + 1).padStart(2, '0')}
                </p>
                <h3
                  id={`domaine-${domain.id}`}
                  className="scroll-mt-32 text-2xl font-bold"
                >
                  {domain.title}
                </h3>
                <p className="text-sm text-muted">{domain.description}</p>
              </div>
              {validated !== null && (
                <p className="rounded-full bg-sunken px-3 py-1 text-sm font-semibold text-muted">
                  {fr.tree.validatedCount(validated, skills.length)}
                </p>
              )}
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {skills.map((skill) => {
                const state = stateOf(progress, skill);
                return (
                  <li key={skill.id}>
                    <Link
                      href={`/competences/${skill.id}`}
                      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-raised p-5 pl-6 shadow-[var(--shadow-soft)] transition duration-200 before:absolute before:inset-y-0 before:left-0 before:w-1 hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-[var(--shadow-lift)] ${stateAccent[state ?? 'available']}`}
                    >
                      <h4 className="font-display text-lg leading-snug font-bold transition group-hover:text-accent">
                        {skill.title}
                      </h4>
                      {state && (
                        <span className="mt-2">
                          <StateBadge state={state} />
                        </span>
                      )}
                      <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">
                        {skill.description}
                      </p>
                      <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-faint">
                        {skill.status === 'published' ? (
                          <>
                            <span className="inline-flex items-center gap-1">
                              <BookOpen
                                aria-hidden="true"
                                className="size-3.5"
                              />
                              {fr.tree.lessons(skill.lessonCount)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock3 aria-hidden="true" className="size-3.5" />
                              {fr.tree.hours(skill.estimatedHours)}
                            </span>
                          </>
                        ) : (
                          fr.tree.upcoming
                        )}
                      </p>
                      {skill.prerequisites.length > 0 && (
                        <p className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3 text-xs text-faint">
                          <span className="font-semibold">
                            {fr.tree.prerequisites} :
                          </span>
                          {skill.prerequisites.map((id) => (
                            <span
                              key={id}
                              className="rounded-md bg-sunken px-1.5 py-0.5"
                            >
                              {titles.get(id) ?? id}
                            </span>
                          ))}
                        </p>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
