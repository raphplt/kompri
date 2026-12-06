import { sandboxDocument } from '../../lib/sandbox/runtime';

// Same document for everyone: built once. Its headers are set in next.config.ts.
export const dynamic = 'force-static';
const html = sandboxDocument();

export function GET() {
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
