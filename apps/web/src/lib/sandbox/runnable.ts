/**
 * Whether a JavaScript block of a lesson can run on its own in the browser sandbox:
 * no module system, no Node.js or page API, no network, no test runner, no JSX.
 * A test runs every block this accepts, so a false positive fails the build. Lessons
 * mark the fragments that need earlier code with ` ```js norun `.
 */
const unsupported = [
  /^\s*(import|export)\b/m,
  /\bimport\s*[.(]/,
  /\brequire\s*\(/,
  /\b(process|__dirname|__filename|Buffer|module\.exports)\b/,
  /\b(document|window|globalThis\.document|localStorage|sessionStorage|navigator|location|history|alert|prompt|confirm)\b/,
  /\b(fetch|XMLHttpRequest|EventSource|WebSocket|Worker|indexedDB)\b/,
  /\b(describe|test|it|beforeEach|afterEach)\s*\(/,
  /<\/?[A-Za-z][\w.]*[\s/>]/,
  /^\s*\.\.\.\s*$/m,
];

export function isRunnable(
  language: string | null,
  code: string,
  meta: string | null = null,
) {
  return (
    language === 'js' &&
    !meta?.split(/\s+/).includes('norun') &&
    /\bconsole\./.test(code) &&
    !unsupported.some((pattern) => pattern.test(code))
  );
}
