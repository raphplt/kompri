/** Where the sandbox frame is served, and its headers (read by next.config.ts). */
export const sandboxPath = '/bac-a-sable';

/** Policy of the sandbox: scripts of the frame and its workers only, no network. */
export const sandboxPolicy = [
  "default-src 'none'",
  "script-src 'unsafe-inline' blob:",
  'worker-src blob:',
  "frame-ancestors 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  'sandbox allow-scripts',
].join('; ');
