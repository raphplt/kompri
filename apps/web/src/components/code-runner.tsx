'use client';

import { Pencil, Play, RotateCcw, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { fr } from '../messages/fr';
import { sandboxPath } from '../lib/sandbox/policy';
import type { SandboxMessage } from '../lib/sandbox/runtime';
import { CopyButton } from './copy-button';

type RunMessage = Exclude<SandboxMessage, { type: 'ready' }>;
type Status =
  'idle' | 'running' | 'done' | 'timeout' | 'stopped' | 'unsupported';

/** The hidden sandbox frame, shared by every example of the page. */
let frame: Promise<HTMLIFrameElement> | null = null;
const listeners = new Map<string, (message: RunMessage) => void>();

function sandbox() {
  frame ??= new Promise<HTMLIFrameElement>((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.sandbox.add('allow-scripts');
    iframe.src = sandboxPath;
    iframe.title = fr.lesson.run.frame;
    iframe.hidden = true;
    iframe.tabIndex = -1;
    const timer = setTimeout(() => {
      window.removeEventListener('message', onMessage);
      iframe.remove();
      frame = null;
      reject(new Error('Sandbox unavailable'));
    }, 10_000);
    function onMessage(event: MessageEvent) {
      // Only the frame's own window is trusted; its origin is opaque ("null").
      if (event.source !== iframe.contentWindow) return;
      const message = event.data as SandboxMessage;
      if (message?.type === 'ready') {
        clearTimeout(timer);
        resolve(iframe);
      } else if (typeof message?.id === 'string')
        listeners.get(message.id)?.(message);
    }
    window.addEventListener('message', onMessage);
    document.body.append(iframe);
  });
  return frame;
}

let runs = 0;

/**
 * A JavaScript example that the learner can run, edit and run again. The code runs in
 * a sandboxed frame, never in the page itself.
 */
export function CodeRunner({
  code,
  label,
  children,
}: {
  code: string;
  label: string;
  children: ReactNode;
}) {
  const [draft, setDraft] = useState(code);
  const [editing, setEditing] = useState(false);
  const [lines, setLines] = useState<{ stream: string; text: string }[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const current = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (current.current) listeners.delete(current.current);
    },
    [],
  );

  async function run() {
    const id = `run-${++runs}-${Date.now()}`;
    if (current.current) listeners.delete(current.current);
    current.current = id;
    setLines([]);
    setTruncated(false);
    setStatus('running');
    let iframe: HTMLIFrameElement;
    try {
      iframe = await sandbox();
    } catch {
      setStatus('unsupported');
      return;
    }
    listeners.set(id, (message) => {
      if (message.type === 'line')
        setLines((previous) => [
          ...previous,
          { stream: message.stream, text: message.text },
        ]);
      else if (message.type === 'truncated') setTruncated(true);
      else if (message.type === 'end') {
        listeners.delete(id);
        setElapsed(message.ms);
        setStatus(message.reason);
      }
    });
    iframe.contentWindow?.postMessage(
      { type: 'run', id, code: editing ? draft : code },
      '*',
    );
  }

  async function stop() {
    const id = current.current;
    if (id)
      (await sandbox()).contentWindow?.postMessage({ type: 'stop', id }, '*');
  }

  const button =
    'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition';
  const statusText = {
    idle: '',
    running: fr.lesson.run.running,
    done: lines.length
      ? fr.lesson.run.done(elapsed)
      : `${fr.lesson.run.done(elapsed)} — ${fr.lesson.run.empty}`,
    timeout: fr.lesson.run.timeout,
    stopped: fr.lesson.run.stopped,
    unsupported: fr.lesson.run.unavailable,
  }[status];

  return (
    <figure className="code-figure not-prose">
      <figcaption className="code-header">
        <span className="code-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span className="code-language">{label}</span>
        {status === 'running' ? (
          <button
            type="button"
            onClick={stop}
            className={`${button} text-rose-200 hover:bg-white/10 hover:text-white`}
          >
            <Square aria-hidden="true" className="size-3.5" />
            {fr.lesson.run.stop}
          </button>
        ) : (
          <button
            type="button"
            onClick={run}
            className={`${button} bg-[#a294ff] text-[#16123a] hover:bg-[#b9afff]`}
          >
            <Play aria-hidden="true" className="size-3.5" />
            {fr.lesson.run.run}
          </button>
        )}
        <button
          type="button"
          aria-pressed={editing}
          onClick={() => {
            if (editing) setDraft(code);
            setEditing(!editing);
          }}
          className={`${button} text-slate-300 hover:bg-white/10 hover:text-white`}
        >
          {editing ? (
            <RotateCcw aria-hidden="true" className="size-3.5" />
          ) : (
            <Pencil aria-hidden="true" className="size-3.5" />
          )}
          {editing ? fr.lesson.run.reset : fr.lesson.run.edit}
        </button>
        <CopyButton text={editing ? draft : undefined} />
      </figcaption>
      {editing ? (
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={fr.lesson.run.editor}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          rows={Math.max(3, draft.split('\n').length + 1)}
          className="code-editor"
        />
      ) : (
        children
      )}
      {status !== 'idle' && (
        <div className="code-output">
          <div className="code-output-header">
            <span>{fr.lesson.run.output}</span>
            <span role="status">{statusText}</span>
          </div>
          {lines.length > 0 && (
            <pre tabIndex={0} aria-label={fr.lesson.run.output}>
              {lines.map((line, index) => (
                <span
                  key={index}
                  className={line.stream === 'err' ? 'code-output-error' : ''}
                >
                  {line.text}
                  {'\n'}
                </span>
              ))}
              {truncated && (
                <span className="code-output-error">
                  {fr.lesson.run.truncated}
                </span>
              )}
            </pre>
          )}
          <p className="code-output-note">{fr.lesson.run.note}</p>
        </div>
      )}
    </figure>
  );
}
