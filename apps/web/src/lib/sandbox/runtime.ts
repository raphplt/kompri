/* eslint-disable @typescript-eslint/no-explicit-any -- worker and frame globals are not in the DOM typings */
/**
 * Sandbox that runs the JavaScript of a lesson in the browser.
 *
 * The lesson page loads `/bac-a-sable` in an iframe with `sandbox="allow-scripts"`:
 * the frame has an opaque origin, so it cannot read the page, its cookies or the API.
 * Its policy forbids every network request. The frame runs each snippet in a fresh
 * worker, which it terminates after `timeoutMs`, so an infinite loop cannot freeze the
 * page. Inside the worker, `console` prints like Node.js (see `inspect.ts`).
 *
 * `workerMain` and `frameMain` are serialised with `toString()`: they must be
 * self-contained and reference nothing outside their own body.
 */
import { createInspector } from './inspect';
import type { Inspector } from './inspect';

export { sandboxPath } from './policy';

export const sandboxLimits = { timeoutMs: 5000, maxLines: 500 };

/** Messages sent by the frame to the page. */
export type SandboxMessage =
  | { type: 'ready' }
  | { id: string; type: 'line'; stream: 'out' | 'err'; text: string }
  | { id: string; type: 'truncated' }
  | {
      id: string;
      type: 'end';
      reason: 'done' | 'timeout' | 'stopped' | 'unsupported';
      ms: number;
    };

/** Runs in the worker. Its name is the blob URL of the code to run. */
export function workerMain(
  inspector: Inspector,
  maxLines: number,
  load: (url: string) => Promise<unknown>,
) {
  const scope = self as any;
  const codeUrl: string = scope.name;
  const send = (message: object) => scope.postMessage(message);
  let lines = 0;
  let group = 0;
  let truncated = false;
  let finished = false;
  const emit = (stream: 'out' | 'err', text: string) => {
    if (truncated || finished) return;
    if (++lines > maxLines) {
      truncated = true;
      send({ type: 'truncated' });
      return;
    }
    const pad = '  '.repeat(group);
    send({ type: 'line', stream, text: pad ? text.replace(/^/gm, pad) : text });
  };

  // Stack frames of the sandbox itself are hidden; the learner's code is `code.js`.
  const framesOf = (error: Error) => {
    const stack = typeof error.stack === 'string' ? error.stack : '';
    const at = stack.indexOf('\n    at ');
    if (at === -1) return [];
    return stack
      .slice(at + 1)
      .split('\n')
      .filter((line) => line.includes(codeUrl))
      .map((line) => line.replaceAll(codeUrl, 'code.js'));
  };
  inspector.setStackFormatter((error) => {
    const stack = typeof error.stack === 'string' ? error.stack : '';
    const at = stack.indexOf('\n    at ');
    const head =
      at !== -1 ? stack.slice(0, at) : Error.prototype.toString.call(error);
    return [head, ...framesOf(error)].join('\n');
  });

  const out = (...args: unknown[]) => emit('out', inspector.format(...args));
  const err = (...args: unknown[]) => emit('err', inspector.format(...args));
  const counts = new Map<string, number>();
  const clocks = new Map<string, number>();
  const elapsed = (label: string) => {
    const start = clocks.get(label);
    if (start === undefined) return null;
    const ms = performance.now() - start;
    return ms >= 1000
      ? `${(ms / 1000).toFixed(3)}s`
      : `${Number(ms.toFixed(3))}ms`;
  };
  Object.assign(scope.console, {
    log: out,
    info: out,
    debug: out,
    warn: err,
    error: err,
    dir: (value: unknown, options?: { depth?: number }) =>
      emit('out', inspector.inspect(value, { depth: options?.depth })),
    table: (data: unknown, properties?: string[]) =>
      emit('out', inspector.table(data, properties)),
    trace: (...args: unknown[]) => {
      const message = inspector.format(...args);
      emit(
        'err',
        [
          `Trace${message ? `: ${message}` : ''}`,
          ...framesOf(new Error()),
        ].join('\n'),
      );
    },
    assert: (condition: unknown, ...args: unknown[]) => {
      if (condition) return;
      if (typeof args[0] === 'string') args[0] = `Assertion failed: ${args[0]}`;
      else args.unshift('Assertion failed');
      err(...args);
    },
    group: (...args: unknown[]) => {
      if (args.length) out(...args);
      group++;
    },
    groupCollapsed: (...args: unknown[]) => {
      if (args.length) out(...args);
      group++;
    },
    groupEnd: () => {
      group = Math.max(0, group - 1);
    },
    count: (label: unknown = 'default') => {
      const key = `${label}`;
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      out(`${key}: ${count}`);
    },
    countReset: (label: unknown = 'default') => counts.delete(`${label}`),
    time: (label: unknown = 'default') =>
      clocks.set(`${label}`, performance.now()),
    timeLog: (label: unknown = 'default', ...data: unknown[]) => {
      const time = elapsed(`${label}`);
      if (time !== null) out(`${label}: ${time}`, ...data);
    },
    timeEnd: (label: unknown = 'default') => {
      const time = elapsed(`${label}`);
      if (time !== null) out(`${label}: ${time}`);
      clocks.delete(`${label}`);
    },
    clear: () => undefined,
  });

  // The run is over once the module is evaluated and no timer is pending.
  const active = new Set<unknown>();
  const native = {
    setTimeout: scope.setTimeout.bind(scope),
    clearTimeout: scope.clearTimeout.bind(scope),
    setInterval: scope.setInterval.bind(scope),
    clearInterval: scope.clearInterval.bind(scope),
  };
  let evaluated = false;
  const maybeDone = () => {
    if (!evaluated || finished || active.size) return;
    native.setTimeout(() => {
      if (active.size || finished) return;
      finished = true;
      send({ type: 'done' });
    }, 30);
  };
  scope.setTimeout = (callback: unknown, ms?: number, ...args: unknown[]) => {
    const id = native.setTimeout(() => {
      active.delete(id);
      try {
        if (typeof callback === 'function') callback(...args);
      } finally {
        maybeDone();
      }
    }, ms);
    active.add(id);
    return id;
  };
  scope.clearTimeout = (id: unknown) => {
    active.delete(id);
    native.clearTimeout(id);
    maybeDone();
  };
  scope.setInterval = (callback: unknown, ms?: number, ...args: unknown[]) => {
    const id = native.setInterval(callback, ms, ...args);
    active.add(id);
    return id;
  };
  scope.clearInterval = (id: unknown) => {
    active.delete(id);
    native.clearInterval(id);
    maybeDone();
  };

  // Like Node.js, an uncaught error or rejection ends the program.
  const uncaught = (prefix: string, value: unknown) => {
    if (finished) return;
    emit('err', `${prefix} ${inspector.inspect(value)}`);
    finished = true;
    send({ type: 'done' });
  };
  scope.addEventListener('error', (event: any) => {
    event.preventDefault();
    uncaught('Uncaught', event.error ?? event.message);
  });
  scope.addEventListener('unhandledrejection', (event: any) => {
    event.preventDefault();
    uncaught('Uncaught (in promise)', event.reason);
  });

  load(codeUrl)
    .catch((error: unknown) => uncaught('Uncaught', error))
    .finally(() => {
      evaluated = true;
      maybeDone();
    });
}

/** Runs in the sandboxed frame: one worker per run, terminated on time out. */
export function frameMain(workerSource: string, timeoutMs: number) {
  const host = window.parent;
  const workerUrl = URL.createObjectURL(
    new Blob([workerSource], { type: 'text/javascript' }),
  );
  const runs = new Map<
    string,
    { worker: Worker; timer: number; codeUrl: string; started: number }
  >();
  const reply = (message: object) => host.postMessage(message, '*');
  const end = (id: string, reason: string) => {
    const run = runs.get(id);
    if (!run) return;
    runs.delete(id);
    clearTimeout(run.timer);
    run.worker.terminate();
    URL.revokeObjectURL(run.codeUrl);
    reply({
      id,
      type: 'end',
      reason,
      ms: Math.round(performance.now() - run.started),
    });
  };
  window.addEventListener('message', (event) => {
    if (event.source !== host) return;
    const data = event.data as { type?: unknown; id?: unknown; code?: unknown };
    if (typeof data?.id !== 'string') return;
    const id = data.id;
    if (data.type === 'stop') return end(id, 'stopped');
    if (data.type !== 'run' || typeof data.code !== 'string') return;
    end(id, 'stopped');
    const codeUrl = URL.createObjectURL(
      new Blob([data.code], { type: 'text/javascript' }),
    );
    let worker: Worker;
    try {
      worker = new Worker(workerUrl, { name: codeUrl });
    } catch {
      URL.revokeObjectURL(codeUrl);
      reply({ id, type: 'end', reason: 'unsupported', ms: 0 });
      return;
    }
    runs.set(id, {
      worker,
      codeUrl,
      started: performance.now(),
      timer: window.setTimeout(() => end(id, 'timeout'), timeoutMs),
    });
    worker.onmessage = (message) => {
      if (message.data?.type === 'done') end(id, 'done');
      else reply({ ...message.data, id });
    };
    worker.onerror = (event) => {
      event.preventDefault();
      end(id, 'unsupported');
    };
  });
  reply({ type: 'ready' });
}

/** The HTML of the sandbox frame. */
export function sandboxDocument() {
  // The dynamic import is written in a string so that no bundler rewrites it.
  const workerSource = `(${workerMain.toString()})((${createInspector.toString()})(), ${sandboxLimits.maxLines}, (url) => import(url));`;
  // `<` is escaped in the string literal so that it can never close the script element.
  const boot = `(${frameMain.toString()})(${JSON.stringify(workerSource).replaceAll('<', '\\u003c')}, ${sandboxLimits.timeoutMs});`;
  if (boot.includes('</')) throw new Error('Unsafe sandbox document');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Bac à sable</title></head><body><script>${boot}</script></body></html>`;
}
