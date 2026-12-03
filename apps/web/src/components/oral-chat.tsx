'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  BotOff,
  ClipboardX,
  Flag,
  GraduationCap,
  SendHorizontal,
  Timer,
  UserRound,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import type { OralView } from '@kompri/shared';
import {
  abandonOralAction,
  answerOralAction,
  retryGradingAction,
} from '../app/actions';
import type { OralActionResult } from '../app/actions';
import { fr } from '../messages/fr';
import { OralResultView } from './oral-result';
import { ReviewPanel } from './review-panel';
import { Alert, buttonClass, inputClass, labelClass, ProgressRing } from './ui';

const errorText = (code: string) =>
  (fr.errors as Record<string, string>)[code] ?? fr.oral.error;

const rules = [
  { icon: BotOff, label: fr.oral.rules.tutor },
  { icon: ClipboardX, label: fr.oral.rules.paste },
  { icon: Timer, label: fr.oral.rules.timer },
];

function format(seconds: number) {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

export function OralChat({ initial }: { initial: OralView }) {
  const [oral, setOral] = useState(initial);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Offset between the server clock and this browser, measured at each response.
  const [offset, setOffset] = useState(
    () => Date.parse(initial.serverTime) - Date.now(),
  );
  const [remaining, setRemaining] = useState<number | null>(null);
  const submitted = useRef(false);
  const lastTurn = useRef<HTMLLIElement>(null);
  const active = oral.status === 'active';

  const apply = useCallback((result: OralActionResult) => {
    if (result.ok) {
      setOral(result.oral);
      setOffset(Date.parse(result.oral.serverTime) - Date.now());
      setText('');
      setError(null);
    } else setError(errorText(result.error));
    submitted.current = false;
  }, []);

  // Integrity indicators of the current answer, reset for each question.
  const signals = useRef({
    pasteAttempts: 0,
    focusLosses: 0,
    shownAt: Date.now(),
    firstInputAt: 0,
    lastInputAt: 0,
  });
  useEffect(() => {
    signals.current = {
      pasteAttempts: 0,
      focusLosses: 0,
      shownAt: Date.now(),
      firstInputAt: 0,
      lastInputAt: 0,
    };
  }, [oral.turns.length]);
  useEffect(() => {
    if (oral.status !== 'active') return;
    const lost = () => {
      signals.current.focusLosses += 1;
    };
    const hidden = () => {
      if (document.visibilityState === 'hidden') lost();
    };
    window.addEventListener('blur', lost);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('blur', lost);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [oral.status]);

  const send = useCallback(
    (answer: string) => {
      if (submitted.current) return;
      submitted.current = true;
      const s = signals.current;
      const measured = {
        pasteAttempts: s.pasteAttempts,
        focusLosses: s.focusLosses,
        firstInputMs: s.firstInputAt
          ? Math.round(s.firstInputAt - s.shownAt)
          : null,
        typingMs: s.firstInputAt
          ? Math.round(s.lastInputAt - s.firstInputAt)
          : 0,
      };
      startTransition(async () =>
        apply(await answerOralAction(oral.id, answer, measured)),
      );
    },
    [apply, oral.id],
  );

  // Keeps the latest draft available to the timer without restarting it.
  const textRef = useRef(text);
  useEffect(() => {
    textRef.current = text;
  }, [text]);

  useEffect(() => {
    if (!active || !oral.deadline) {
      setRemaining(null);
      return;
    }
    const deadline = Date.parse(oral.deadline);
    const tick = () => {
      const left = (deadline - (Date.now() + offset)) / 1000;
      setRemaining(left);
      if (left <= 0 && !submitted.current) {
        setNotice(fr.oral.timeUp);
        send(textRef.current);
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [active, oral.deadline, offset, send]);

  useEffect(() => {
    lastTurn.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [oral.turns.length]);

  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);

  const questionIndex = Math.min(oral.answeredCount + 1, oral.questionCount);
  const urgent = remaining !== null && remaining <= 30;
  const timeTone = urgent
    ? 'danger'
    : remaining !== null && remaining <= oral.answerTimeLimitSeconds / 3
      ? 'warning'
      : 'accent';

  return (
    <div className="space-y-8">
      {active && (
        <ul className="flex flex-wrap gap-2 text-xs font-semibold text-muted">
          {rules.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sunken px-2.5 py-1"
            >
              <Icon aria-hidden="true" className="size-3.5 text-accent" />
              {label}
            </li>
          ))}
        </ul>
      )}
      <ol className="space-y-5" aria-label={fr.oral.transcript}>
        {oral.turns.map((turn, index) => {
          const learner = turn.speaker === 'learner';
          return (
            <li
              key={index}
              ref={index === oral.turns.length - 1 ? lastTurn : undefined}
              className={`slide-in flex scroll-mt-24 items-end gap-3 ${learner ? 'flex-row-reverse' : ''}`}
            >
              <span
                aria-hidden="true"
                className={`grid size-9 shrink-0 place-items-center rounded-full ${
                  learner
                    ? 'bg-sunken text-muted'
                    : 'bg-gradient-to-br from-accent to-accent-strong text-white shadow-[var(--shadow-soft)] dark:text-slate-950'
                }`}
              >
                {learner ? (
                  <UserRound className="size-4.5" />
                ) : (
                  <GraduationCap className="size-4.5" />
                )}
              </span>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                  learner
                    ? 'rounded-br-md bg-accent text-white shadow-[0_10px_24px_-14px] shadow-accent dark:text-slate-950'
                    : 'rounded-bl-md border border-line bg-raised shadow-[var(--shadow-soft)]'
                }`}
              >
                <p
                  className={`mb-1 text-xs font-bold tracking-wide uppercase ${learner ? 'opacity-80' : 'text-accent'}`}
                >
                  {learner ? fr.oral.you : fr.oral.examiner}
                </p>
                <p className="leading-relaxed whitespace-pre-wrap">
                  {turn.text}
                </p>
              </div>
            </li>
          );
        })}
        {pending && active && (
          <li className="flex items-end gap-3" aria-live="polite">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent to-accent-strong text-white dark:text-slate-950"
            >
              <GraduationCap className="size-4.5" />
            </span>
            <p className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border border-line bg-raised px-4 py-3 text-sm text-muted">
              <span className="typing-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              {fr.oral.sending}
            </p>
          </li>
        )}
      </ol>

      {active && (
        <section
          aria-label={fr.oral.answerSection}
          className="z-10 rounded-3xl sm:sticky sm:bottom-4 border border-line bg-raised/95 p-4 shadow-[var(--shadow-lift)] backdrop-blur sm:p-5"
        >
          <div className="mb-4 flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink" aria-live="polite">
                {fr.oral.question(questionIndex, oral.questionCount)}
              </p>
              <ol className="mt-2 flex gap-1.5" aria-hidden="true">
                {Array.from({ length: oral.questionCount }, (_, i) => (
                  <li
                    key={i}
                    className={`h-1.5 flex-1 rounded-full ${
                      i < oral.answeredCount
                        ? 'bg-success'
                        : i === oral.answeredCount
                          ? 'bg-accent'
                          : 'bg-line'
                    }`}
                  />
                ))}
              </ol>
            </div>
            <ProgressRing
              value={Math.max(0, remaining ?? 0)}
              max={oral.answerTimeLimitSeconds}
              size={64}
              stroke={5}
              tone={timeTone}
            >
              <span
                className={`font-mono text-sm font-bold tabular-nums ${
                  urgent ? 'text-danger' : 'text-ink'
                }`}
                aria-label={`${fr.oral.timeLeft} : ${format(remaining ?? 0)}`}
                role="timer"
              >
                {format(remaining ?? 0)}
              </span>
            </ProgressRing>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setNotice(null);
              send(text);
            }}
            className="space-y-3"
          >
            <label htmlFor="answer" className={labelClass}>
              {fr.oral.answerLabel}
            </label>
            <textarea
              id="answer"
              value={text}
              onChange={(event) => {
                const at = Date.now();
                if (!signals.current.firstInputAt)
                  signals.current.firstInputAt = at;
                signals.current.lastInputAt = at;
                setText(event.target.value);
              }}
              onPaste={(event) => {
                event.preventDefault();
                signals.current.pasteAttempts += 1;
                setNotice(fr.oral.pasteBlocked);
              }}
              onDrop={(event) => event.preventDefault()}
              rows={5}
              maxLength={20_000}
              disabled={pending}
              autoFocus
              spellCheck
              aria-describedby="answer-help"
              className={`${inputClass} leading-relaxed`}
            />
            <p
              id="answer-help"
              className="flex items-start gap-1.5 text-xs text-faint"
            >
              <ClipboardX
                aria-hidden="true"
                className="mt-px size-3.5 shrink-0"
              />
              {fr.oral.answerHelp}
            </p>
            {notice && <Alert tone="warning">{notice}</Alert>}
            {error && <Alert>{error}</Alert>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={pending || !text.trim()}
                className={buttonClass.primary}
              >
                {pending ? fr.oral.sending : fr.oral.send}
                {!pending && (
                  <SendHorizontal aria-hidden="true" className="size-4" />
                )}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (!window.confirm(fr.oral.abandonConfirm)) return;
                  startTransition(async () =>
                    apply(await abandonOralAction(oral.id)),
                  );
                }}
                className={buttonClass.ghost}
              >
                <Flag aria-hidden="true" className="size-4" />
                {fr.oral.abandon}
              </button>
            </div>
          </form>
        </section>
      )}

      {oral.status === 'grading_failed' && (
        <div className="space-y-3">
          <Alert tone="warning">{fr.oral.gradingFailed}</Alert>
          {error && <Alert>{error}</Alert>}
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () =>
                apply(await retryGradingAction(oral.id)),
              )
            }
            className={buttonClass.primary}
          >
            {pending ? fr.oral.sending : fr.oral.retryGrading}
          </button>
        </div>
      )}

      {oral.result && <OralResultView result={oral.result} />}
      {oral.status === 'completed' && (
        <ReviewPanel oral={oral} onChange={setOral} />
      )}

      {!active && (
        <div className="flex flex-wrap gap-3">
          <Link
            href={`/defis/${oral.challengeId}`}
            className={buttonClass.secondary}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {fr.oral.backToChallenge}
          </Link>
          <Link
            href={`/competences/${oral.skillId}`}
            className={buttonClass.secondary}
          >
            {fr.oral.backToSkill}
          </Link>
        </div>
      )}
    </div>
  );
}
