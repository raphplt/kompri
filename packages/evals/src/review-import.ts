/**
 * Writes a trainer's review file into the sources.
 * Usage: pnpm review:import relecture-….json
 * Approved lessons get `humanReview` in their front matter; graded reference
 * orals get the reviewer's grade as expected grade. A Markdown report lists the
 * requested corrections and the differences with the previous grades.
 */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import { loadContent } from '@kompri/content';
import { referenceSchema } from './index.ts';
import {
  applyReferenceReview,
  approveLesson,
  reviewFileSchema,
  reviewReport,
} from './review.ts';

const { positionals } = parseArgs({ allowPositionals: true });
if (positionals.length !== 1)
  throw new Error('Usage: pnpm review:import <review file.json>');
const input = new URL(
  positionals[0]!,
  `file://${process.env.INIT_CWD ?? process.cwd()}/`,
);
const file = reviewFileSchema.parse(JSON.parse(await readFile(input, 'utf8')));
const content = await loadContent();
const skills = new URL('../../content/data/skills/', import.meta.url);

for (const review of file.lessons) {
  const lesson = content.lessons.find((l) => l.id === review.id);
  if (!lesson) throw new Error(`Unknown lesson ${review.id}`);
  if (review.verdict !== 'ok') continue;
  const directory = new URL(`${lesson.skillId}/lessons/`, skills);
  const name = `${String(lesson.position).padStart(2, '0')}-${lesson.slug}.md`;
  const path = new URL(name, directory);
  await writeFile(
    path,
    approveLesson(await readFile(path, 'utf8'), file.reviewer, file.date),
  );
}

// Reference files, public and private, by id. Private ones must be unlocked.
const directories = ['../references/', '../private/'].map(
  (d) => new URL(d, import.meta.url),
);
const files = new Map<string, URL>();
for (const directory of directories) {
  let names: string[];
  try {
    names = await readdir(directory);
  } catch {
    continue;
  }
  for (const name of names.filter((n) => n.endsWith('.yaml'))) {
    const url = new URL(name, directory);
    const id = (parse(await readFile(url, 'utf8')) as { id?: string }).id;
    if (id) files.set(id, url);
  }
}
const results = [];
let privateChanged = false;
for (const review of file.references) {
  const path = files.get(review.id);
  if (!path)
    throw new Error(
      `Reference ${review.id} not found: if it is private, run pnpm content:unlock first`,
    );
  const source = await readFile(path, 'utf8');
  const reference = referenceSchema.parse(parse(source));
  const challenge = content.challenges.find(
    (c) => c.id === reference.challengeId,
  );
  const rubric = content.rubrics.find((r) => r.id === challenge?.rubricId);
  if (!rubric) throw new Error(`No rubric for ${reference.id}`);
  const result = applyReferenceReview(source, reference, review, rubric, {
    name: file.reviewer,
    date: file.date,
  });
  await writeFile(path, result.yaml);
  privateChanged ||= path.pathname.includes('/private/');
  results.push(result);
}

const report = reviewReport(
  file,
  results,
  new Map(content.lessons.map((l) => [l.id, l.title])),
);
const reportPath = new URL(
  input.pathname.replace(/\.json$/, '') + '.rapport.md',
  'file://',
);
await writeFile(reportPath, report);
console.log(report);
console.log(
  `Report written to ${reportPath.pathname}. Next: pnpm content:validate && pnpm evals` +
    (privateChanged
      ? ', then pnpm content:lock to encrypt the private orals.'
      : '.'),
);
