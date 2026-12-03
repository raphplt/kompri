/**
 * Generates the offline review kit for trainers.
 * Usage: pnpm review:kit [--skills id,id] [--all] [--out file.html]
 * With KOMPRI_CONTENT_KEY (or unlocked private files), the kit contains the
 * examiner notes and the private reference orals: share it privately.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadContent } from '@kompri/content';
import { loadReferences } from './references.ts';
import { kitData } from './review.ts';
import { kitHtml } from './review-template.ts';

const { values } = parseArgs({
  options: {
    skills: { type: 'string' },
    all: { type: 'boolean', default: false },
    out: { type: 'string' },
  },
});
const content = await loadContent();
const { references, privateCount } = await loadReferences();
const skills = values.skills?.split(',').map((s) => s.trim());
for (const id of skills ?? [])
  if (!content.skills.some((s) => s.id === id))
    throw new Error(`Unknown skill ${id}`);
const data = kitData(content, references, {
  ...(skills ? { skills } : {}),
  includeReviewed: values.all,
});
const now = new Date().toISOString();
const out = values.out
  ? new URL(values.out, `file://${process.env.INIT_CWD ?? process.cwd()}/`)
  : new URL(`../private/relecture-${now.slice(0, 10)}.html`, import.meta.url);
await mkdir(new URL('.', out), { recursive: true });
await writeFile(out, kitHtml(data, now));
const confidential =
  privateCount > 0 || content.challenges.some((c) => c.examinerNotes);
console.log(
  `Kit written to ${fileURLToPath(out)}: ${data.lessons.length} lessons, ` +
    `${data.references.length} reference orals.` +
    (confidential
      ? '\nIt contains examiner notes or private orals: share it privately.'
      : ''),
);
