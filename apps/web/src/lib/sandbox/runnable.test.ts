import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { isRunnable } from './runnable';

const skills = new URL(
  '../../../../../packages/content/data/skills/',
  import.meta.url,
);
const fence = /^```(\w+)(?: ([^\n]*))?\n([\s\S]*?)^```/gm;

/** Every JavaScript block of the lessons that the page offers to run. */
function runnableBlocks() {
  const blocks: { where: string; code: string; after: string }[] = [];
  for (const skill of readdirSync(skills)) {
    const lessons = new URL(`${skill}/lessons/`, skills);
    let files: string[];
    try {
      files = readdirSync(lessons);
    } catch {
      continue;
    }
    for (const file of files) {
      const text = readFileSync(new URL(file, lessons), 'utf8');
      for (const match of text.matchAll(fence)) {
        const [whole, language, meta, code] = match;
        if (!isRunnable(language!, code!, meta ?? null)) continue;
        const line = text.slice(0, match.index).split('\n').length;
        blocks.push({
          where: `${skill}/${file}:${line}`,
          code: code!.replace(/^#!.*\n/, ''),
          // The text that follows: an error is intended when the lesson shows it.
          after: `${code}${text
            .slice(match.index + whole.length)
            .split('\n')
            .slice(0, 30)
            .join('\n')}`,
        });
      }
    }
  }
  return blocks;
}

/** What a block threw, kept across contexts (vm errors are not this realm's `Error`). */
const describeError = (error: unknown) => ({
  name: String((error as { name?: unknown })?.name ?? 'Error'),
  message: String((error as { message?: unknown })?.message ?? error),
});

/**
 * Runs a block with the globals of a worker; resolves to the error it threw or the
 * rejection it left unhandled, if any.
 */
async function run(code: string) {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const quiet = new Proxy({}, { get: () => () => undefined });
  const context = vm.createContext({
    console: quiet,
    setTimeout: (callback: () => void, ms = 0) => {
      const timer = setTimeout(callback, Math.min(ms, 20));
      timers.add(timer);
      return timer;
    },
    clearTimeout,
    setInterval: (callback: () => void, ms = 0) => {
      const timer = setInterval(callback, Math.max(ms, 10));
      timers.add(timer);
      return timer;
    },
    clearInterval,
    queueMicrotask,
    structuredClone,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    performance,
    crypto: globalThis.crypto,
    AbortController,
  });
  let rejection: unknown = undefined;
  const onRejection = (reason: unknown) => {
    rejection ??= reason;
  };
  process.on('unhandledRejection', onRejection);
  try {
    const script = new vm.Script(`(async () => {\n${code}\n})()`);
    const promise = script.runInContext(context, {
      timeout: 1000,
    }) as Promise<unknown>;
    const thrown = await Promise.race([
      promise.then(
        () => undefined,
        (error: unknown) => error,
      ),
      new Promise<undefined>((resolve) =>
        setTimeout(() => resolve(undefined), 200),
      ),
    ]);
    // Leave time for a rejection nobody handles to be reported.
    await new Promise((resolve) => setTimeout(resolve, 10));
    const error = thrown ?? rejection;
    return error === undefined ? null : describeError(error);
  } catch (error) {
    return describeError(error);
  } finally {
    process.off('unhandledRejection', onRejection);
    for (const timer of timers) clearTimeout(timer);
  }
}

describe('runnable lesson code', () => {
  const blocks = runnableBlocks();

  it('offers most JavaScript examples to run', () => {
    expect(blocks.length).toBeGreaterThan(250);
  });

  it('runs every offered block on its own, or fails as the lesson shows', async () => {
    const unexpected: string[] = [];
    for (const block of blocks) {
      const error = await run(block.code);
      if (!error) continue;
      const shown = /timed out/.test(error.message)
        ? /infini/i.test(block.after)
        : block.after.includes(error.name) ||
          block.after.includes(error.message);
      if (!shown)
        unexpected.push(`${block.where}: ${error.name}: ${error.message}`);
    }
    expect(unexpected).toEqual([]);
  }, 60_000);
});

describe('isRunnable', () => {
  it.each([
    ['js', "console.log('a');", null, true],
    ['js', "console.log('a');", 'norun', false],
    ['ts', "console.log('a');", null, false],
    ['js', 'const a = 1;', null, false],
    ['js', "import fs from 'node:fs';\nconsole.log(fs);", null, false],
    ['js', 'console.log(import.meta.url);', null, false],
    ['js', 'console.log(process.argv);', null, false],
    ['js', "document.body.append('x'); console.log(1);", null, false],
    ['js', "const r = await fetch('/'); console.log(r);", null, false],
    ['js', "test('x', () => console.log(1));", null, false],
  ])('%s %j (%s) → %s', (language, code, meta, expected) => {
    expect(isRunnable(language, code, meta)).toBe(expected);
  });
});
