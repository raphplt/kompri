/**
 * Human review of the content: a self-contained HTML kit that a trainer fills in
 * offline, and the import of the file it produces back into the YAML sources.
 * Pure functions only; the command line wrappers read and write the files.
 */
import { parseDocument } from 'yaml';
import rehypeStringify from 'rehype-stringify';
import remarkDirective from 'remark-directive';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { z } from 'zod';
import type { Content, Rubric } from '@kompri/content';
import { expectedVerdict } from '@kompri/examiner';
import type { ReferenceOral } from './index.ts';

interface MdNode {
  type: string;
  name?: string;
  children?: MdNode[];
  data?: Record<string, unknown>;
}

/** `:::note` and friends become labelled asides; other directives stay as text. */
function remarkCallouts() {
  return (tree: MdNode) => {
    const walk = (node: MdNode) => {
      for (const child of node.children ?? []) {
        if (child.type === 'containerDirective')
          child.data = {
            hName: child.name === 'solution' ? 'details' : 'aside',
            hProperties: { className: ['callout', `callout-${child.name}`] },
          };
        else if (child.type === 'textDirective')
          Object.assign(child, { type: 'text', value: `:${child.name}` });
        walk(child);
      }
    };
    walk(tree);
  };
}

const markdown = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkDirective)
  .use(remarkCallouts)
  // Raw HTML in the source is dropped, as on the site.
  .use(remarkRehype)
  .use(rehypeStringify);

export const renderMarkdown = (source: string) =>
  String(markdown.processSync(source));

export const lessonVerdicts = ['ok', 'minor', 'major'] as const;

/** The file a filled-in kit downloads. */
export const reviewFileSchema = z.object({
  kind: z.literal('kompri-review'),
  version: z.literal(1),
  reviewer: z.string().trim().min(2).max(100),
  date: z.iso.date(),
  lessons: z
    .array(
      z.object({
        id: z.string().min(1),
        verdict: z.enum(lessonVerdicts),
        comment: z.string().max(10_000).default(''),
      }),
    )
    .default([]),
  references: z
    .array(
      z.object({
        id: z.string().min(1),
        criteria: z.array(
          z.object({
            criterionId: z.string().min(1),
            score: z.number().int().min(0),
            comment: z.string().max(5_000).default(''),
          }),
        ),
        comment: z.string().max(10_000).default(''),
      }),
    )
    .default([]),
});
export type ReviewFile = z.infer<typeof reviewFileSchema>;

const rubricOf = (content: Content, challengeId: string) => {
  const challenge = content.challenges.find((c) => c.id === challengeId);
  const rubric = content.rubrics.find((r) => r.id === challenge?.rubricId);
  if (!challenge || !rubric)
    throw new Error(`Unknown challenge ${challengeId}`);
  return { challenge, rubric };
};

/**
 * Data embedded in the kit. Reference orals are given without their expected
 * grade: the trainer grades blind, and the import measures the agreement.
 */
export function kitData(
  content: Content,
  references: ReferenceOral[],
  options: { skills?: string[]; includeReviewed?: boolean } = {},
) {
  const skills = new Map(content.skills.map((s) => [s.id, s]));
  const lessons = content.lessons
    .filter(
      (l) =>
        (!options.skills || options.skills.includes(l.skillId)) &&
        (options.includeReviewed || !l.humanReview),
    )
    .map((l) => ({
      id: l.id,
      skillTitle: skills.get(l.skillId)?.title ?? l.skillId,
      title: l.title,
      summary: l.summary,
      sources: l.sources,
      html: renderMarkdown(l.body),
    }));
  return {
    kind: 'kompri-review-kit' as const,
    lessons,
    references: references
      .filter((r) => options.includeReviewed || r.humanReview === 'pending')
      .map((r) => {
        const { challenge, rubric } = rubricOf(content, r.challengeId);
        return {
          id: r.id,
          challengeTitle: challenge.title,
          family: challenge.family,
          instructionsHtml: renderMarkdown(challenge.instructions),
          notesHtml: challenge.examinerNotes
            ? renderMarkdown(challenge.examinerNotes)
            : null,
          passRatio: rubric.passRatio,
          criteria: rubric.criteria,
          submission: r.submission,
          transcript: r.transcript.map(({ speaker, text }) => ({
            speaker,
            text,
          })),
        };
      }),
  };
}
export type KitData = ReturnType<typeof kitData>;

/** Marks a lesson file as approved, leaving its body byte for byte. */
export function approveLesson(source: string, reviewer: string, date: string) {
  const text = source.replace(/\r\n/g, '\n');
  const end = text.indexOf('\n---\n', 4);
  if (!text.startsWith('---\n') || end === -1)
    throw new Error('Lesson without front matter');
  const front = parseDocument(text.slice(4, end));
  front.set('humanReview', { reviewer, date });
  return `---\n${front.toString({ lineWidth: 0 })}---\n${text.slice(end + 5)}`;
}

/**
 * Replaces the expected grade of a reference with the reviewer's, and returns
 * the differences with the grade it replaces.
 */
export function applyReferenceReview(
  source: string,
  reference: ReferenceOral,
  review: ReviewFile['references'][number],
  rubric: Rubric,
  reviewer: { name: string; date: string },
) {
  const scores = new Map(review.criteria.map((c) => [c.criterionId, c]));
  const criteria = rubric.criteria.map((criterion) => {
    const given = scores.get(criterion.id);
    if (!given) throw new Error(`${reference.id}: ${criterion.id} not graded`);
    if (given.score > criterion.maxScore)
      throw new Error(`${reference.id}: ${criterion.id} above its maximum`);
    return {
      criterionId: criterion.id,
      score: given.score,
      justification:
        given.comment.trim() ||
        `Note du relecteur ${reviewer.name} (${reviewer.date}).`,
    };
  });
  if (scores.size !== rubric.criteria.length)
    throw new Error(`${reference.id}: unknown criterion in the review`);
  const verdict = expectedVerdict({ criteria }, rubric);
  const previous = new Map(
    reference.expectedHumanGrade.criteria.map((c) => [c.criterionId, c.score]),
  );
  const document = parseDocument(source);
  document.set('humanReview', 'reviewed');
  document.set('reviewedBy', reviewer.name);
  document.set('reviewedAt', reviewer.date);
  document.set('expectedHumanGrade', { criteria, verdict });
  return {
    yaml: document.toString({ lineWidth: 0 }),
    verdict,
    previousVerdict: reference.expectedHumanGrade.verdict,
    changes: criteria
      .filter((c) => previous.get(c.criterionId) !== c.score)
      .map((c) => ({
        criterionId: c.criterionId,
        from: previous.get(c.criterionId) ?? null,
        to: c.score,
      })),
  };
}

const verdictLabel = {
  ok: 'à publier telle quelle',
  minor: 'corrections mineures',
  major: 'corrections importantes',
};

/** Markdown summary of an import, for the authors. */
export function reviewReport(
  file: ReviewFile,
  references: ReturnType<typeof applyReferenceReview>[],
  titles: Map<string, string>,
) {
  const lines = [
    `# Relecture de ${file.reviewer} — ${file.date}`,
    '',
    `${file.lessons.filter((l) => l.verdict === 'ok').length} leçon(s) approuvée(s) sur ${file.lessons.length}, ` +
      `${references.length} oral(aux) de référence noté(s).`,
  ];
  const toFix = file.lessons.filter((l) => l.verdict !== 'ok' || l.comment);
  if (toFix.length) {
    lines.push('', '## Leçons');
    for (const lesson of toFix)
      lines.push(
        '',
        `### ${titles.get(lesson.id) ?? lesson.id} (\`${lesson.id}\`) — ${verdictLabel[lesson.verdict]}`,
        '',
        lesson.comment.trim() || '_Sans commentaire._',
      );
  }
  if (file.references.length) {
    lines.push('', '## Oraux de référence');
    file.references.forEach((review, index) => {
      const result = references[index]!;
      lines.push(
        '',
        `### \`${review.id}\` — ${result.verdict === result.previousVerdict ? 'verdict confirmé' : `verdict changé : ${result.previousVerdict} → ${result.verdict}`}`,
        '',
        result.changes.length
          ? result.changes
              .map((c) => `- \`${c.criterionId}\` : ${c.from ?? '—'} → ${c.to}`)
              .join('\n')
          : '- Notes identiques à la référence.',
      );
      if (review.comment.trim()) lines.push('', review.comment.trim());
    });
  }
  return `${lines.join('\n')}\n`;
}
