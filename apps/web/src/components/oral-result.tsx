import {
  CalendarCheck2,
  CheckCircle2,
  MessageSquareQuote,
  Target,
} from 'lucide-react';
import { RotateCcw } from 'lucide-react';
import type { OralResult } from '@kompri/shared';
import { formatDate } from '../lib/format';
import { fr } from '../messages/fr';
import { ProgressRing } from './ui';

const toneOf = (ratio: number, pass: number) =>
  ratio >= pass ? 'success' : ratio >= pass / 2 ? 'warning' : 'danger';

const barColor = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
} as const;
const textColor = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
} as const;

export function OralResultView({ result }: { result: OralResult }) {
  const passed = result.verdict === 'PASSED';
  const percent = result.maxScore
    ? Math.round((result.score / result.maxScore) * 100)
    : 0;
  const Icon = passed ? CheckCircle2 : RotateCcw;
  return (
    <section
      aria-labelledby="resultat"
      className="slide-in overflow-hidden rounded-3xl border border-line bg-raised shadow-[var(--shadow-lift)]"
    >
      <div
        className={`relative flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:p-8 ${
          passed
            ? 'bg-gradient-to-br from-success-soft via-raised to-raised'
            : 'bg-gradient-to-br from-warning-soft via-raised to-raised'
        }`}
      >
        <ProgressRing
          value={result.score}
          max={result.maxScore}
          size={128}
          stroke={10}
          tone={passed ? 'success' : 'warning'}
        >
          <span>
            <span className="block font-display text-3xl leading-none font-extrabold text-ink tabular-nums">
              {percent} %
            </span>
            <span className="mt-1 block text-xs font-semibold text-muted">
              {result.score} / {result.maxScore}
            </span>
          </span>
        </ProgressRing>
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-wide text-muted uppercase">
            {fr.oral.resultTitle}
          </p>
          <h2
            id="resultat"
            className={`mt-1 flex items-center gap-2 text-3xl font-extrabold ${passed ? 'text-success' : 'text-warning'}`}
          >
            <Icon aria-hidden="true" className="size-7 shrink-0" />
            {passed ? fr.oral.passed : fr.oral.failed}
          </h2>
          <ul className="mt-4 flex flex-wrap gap-2 text-sm">
            <li className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 font-semibold text-ink shadow-sm">
              <Target aria-hidden="true" className="size-4 text-accent" />
              {fr.oral.score(result.score, result.maxScore)}
              <span className="font-normal text-muted">
                ({fr.oral.threshold(Math.round(result.passRatio * 100))})
              </span>
            </li>
            {result.validationExpiresAt && (
              <li className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-muted shadow-sm">
                <CalendarCheck2
                  aria-hidden="true"
                  className="size-4 text-success"
                />
                {fr.oral.validUntil(formatDate(result.validationExpiresAt))}
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="space-y-8 border-t border-line p-6 sm:p-8">
        {result.feedback && (
          <figure className="rounded-2xl border border-accent/20 bg-accent-soft/60 p-5">
            <figcaption className="mb-2 flex items-center gap-2 font-bold text-ink">
              <MessageSquareQuote
                aria-hidden="true"
                className="size-5 text-accent"
              />
              {fr.oral.feedback}
            </figcaption>
            <p className="leading-relaxed whitespace-pre-line text-ink">
              {result.feedback}
            </p>
          </figure>
        )}

        <div>
          <h3 className="mb-4 text-lg font-bold">{fr.oral.criteria}</h3>
          <ul className="grid gap-4 md:grid-cols-2">
            {result.criteria.map((criterion) => {
              const ratio = criterion.maxScore
                ? criterion.score / criterion.maxScore
                : 0;
              const tone = toneOf(ratio, result.passRatio);
              return (
                <li
                  key={criterion.criterionId}
                  className="flex flex-col rounded-2xl border border-line bg-surface p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold leading-snug">
                      {criterion.description}
                    </p>
                    <p
                      className={`shrink-0 font-display text-lg font-extrabold tabular-nums ${textColor[tone]}`}
                    >
                      {criterion.score}
                      <span className="text-sm font-semibold text-faint">
                        {' '}
                        / {criterion.maxScore}
                      </span>
                    </p>
                  </div>
                  <div
                    className="mt-3 h-2 overflow-hidden rounded-full bg-line"
                    role="meter"
                    aria-valuemin={0}
                    aria-valuemax={criterion.maxScore}
                    aria-valuenow={criterion.score}
                    aria-label={criterion.description}
                  >
                    <div
                      className={`h-full rounded-full ${barColor[tone]}`}
                      style={{ width: `${ratio * 100}%` }}
                    />
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-muted">
                    {criterion.justification}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
        {!passed && (
          <div className="space-y-2 rounded-xl bg-warning-soft p-4 text-sm text-ink">
            {result.score / result.maxScore >= result.passRatio &&
              result.criteria.some((c) => c.score === 0) && (
                <p className="font-semibold">{fr.oral.missingCriterion}</p>
              )}
            <p>{fr.oral.tryAgain}</p>
          </div>
        )}
      </div>
    </section>
  );
}
