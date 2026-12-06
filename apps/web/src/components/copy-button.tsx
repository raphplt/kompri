'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { fr } from '../messages/fr';

/** Copies `text`, or by default the code of the enclosing code figure. */
export function CopyButton({ text }: { text?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async (event) => {
        const code =
          text ??
          event.currentTarget.closest('figure')?.querySelector('pre')
            ?.innerText;
        if (!code) return;
        try {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          /* Clipboard unavailable (insecure context): nothing to do. */
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
    >
      {copied ? (
        <Check aria-hidden="true" className="size-3.5" />
      ) : (
        <Copy aria-hidden="true" className="size-3.5" />
      )}
      {copied ? fr.lesson.copied : fr.lesson.copy}
    </button>
  );
}
