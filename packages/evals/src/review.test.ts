import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { readFile } from 'node:fs/promises';
import { loadContent } from '@kompri/content';
import { referenceSchema } from './index.ts';
import {
  applyReferenceReview,
  approveLesson,
  kitData,
  renderMarkdown,
  reviewFileSchema,
} from './review.ts';
import { kitHtml } from './review-template.ts';

const lesson = `---
title: Exemple
summary: Une leçon.
durationMinutes: 20
sources:
  - title: MDN
    url: https://developer.mozilla.org/
---

## Section

Du texte, \`du code\`.

---

Une ligne horizontale à garder.
`;

describe('approveLesson', () => {
  it('adds the reviewer to the front matter and keeps the body byte for byte', () => {
    const approved = approveLesson(lesson, 'Alex Formateur', '2026-12-03');
    const body = lesson.slice(lesson.indexOf('\n---\n', 4));
    expect(approved.endsWith(body)).toBe(true);
    const front = parse(approved.slice(4, approved.indexOf('\n---\n', 4)));
    expect(front.humanReview).toEqual({
      reviewer: 'Alex Formateur',
      date: '2026-12-03',
    });
    expect(front.sources).toHaveLength(1);
  });

  it('replaces an earlier approval instead of duplicating it', () => {
    const twice = approveLesson(
      approveLesson(lesson, 'A', '2026-01-01'),
      'B',
      '2026-02-01',
    );
    expect(twice.match(/humanReview/g)).toHaveLength(1);
    expect(twice).toContain('reviewer: B');
  });

  it('refuses a file without front matter', () => {
    expect(() => approveLesson('## Titre\n', 'A', '2026-01-01')).toThrow();
  });
});

describe('applyReferenceReview', async () => {
  const content = await loadContent();
  const source = await readFile(
    new URL('../references/clear-pass.yaml', import.meta.url),
    'utf8',
  );
  const reference = referenceSchema.parse(parse(source));
  const challenge = content.challenges.find(
    (c) => c.id === reference.challengeId,
  )!;
  const rubric = content.rubrics.find((r) => r.id === challenge.rubricId)!;
  const full = rubric.criteria.map((c) => ({
    criterionId: c.id,
    score: c.maxScore,
    comment: '',
  }));
  const reviewer = { name: 'Alex Formateur', date: '2026-12-03' };

  it('records the human grade and reports what changed', () => {
    const [first, ...rest] = full;
    const result = applyReferenceReview(
      source,
      reference,
      {
        id: reference.id,
        criteria: [{ ...first!, score: 0, comment: 'Pas abordé.' }, ...rest],
        comment: '',
      },
      rubric,
      reviewer,
    );
    // A criterion at zero fails the oral, whatever the total.
    expect(result.verdict).toBe('FAILED');
    expect(result.previousVerdict).toBe('PASSED');
    expect(result.changes).toContainEqual({
      criterionId: first!.criterionId,
      from: expect.any(Number),
      to: 0,
    });
    const written = referenceSchema.parse(parse(result.yaml));
    expect(written).toMatchObject({
      id: reference.id,
      humanReview: 'reviewed',
      reviewedBy: 'Alex Formateur',
      reviewedAt: '2026-12-03',
      submission: reference.submission,
      transcript: reference.transcript,
    });
    expect(written.expectedHumanGrade.criteria[0]!.justification).toBe(
      'Pas abordé.',
    );
    expect(written.expectedHumanGrade.criteria[1]!.justification).toContain(
      'Alex Formateur',
    );
  });

  it('refuses an incomplete or inconsistent grade', () => {
    const apply = (criteria: typeof full) =>
      applyReferenceReview(
        source,
        reference,
        { id: reference.id, criteria, comment: '' },
        rubric,
        reviewer,
      );
    expect(() => apply(full.slice(1))).toThrow(/not graded/);
    expect(() =>
      apply(full.map((c, i) => (i ? c : { ...c, score: 99 }))),
    ).toThrow(/maximum/);
    expect(() =>
      apply([...full, { criterionId: 'other', score: 0, comment: '' }]),
    ).toThrow(/unknown criterion/);
  });
});

describe('kit', async () => {
  const content = await loadContent();
  const source = await readFile(
    new URL('../references/clear-pass.yaml', import.meta.url),
    'utf8',
  );
  const reference = referenceSchema.parse(parse(source));

  it('lets the trainer grade blind and keeps only what is still pending', () => {
    const data = kitData(
      content,
      [reference, { ...reference, id: 'done', humanReview: 'reviewed' }],
      { skills: ['js-basics'] },
    );
    expect(data.lessons.length).toBeGreaterThan(0);
    expect(data.lessons.every((l) => l.id.startsWith('js-basics/'))).toBe(true);
    expect(data.references.map((r) => r.id)).toEqual([reference.id]);
    expect(JSON.stringify(data)).not.toMatch(/expectedHumanGrade|verdict/);
  });

  it('cannot be broken out of its embedded data', () => {
    const html = kitHtml(
      {
        kind: 'kompri-review-kit',
        lessons: [],
        references: [
          {
            ...kitData(content, [reference], { skills: [] }).references[0]!,
            submission: '</script><script>alert(1)</script>',
          },
        ],
      },
      '2026-12-03T00:00:00Z',
    );
    expect(html).not.toContain('</script><script>alert(1)');
  });

  it('drops raw HTML from the Markdown and renders callouts', () => {
    const html = renderMarkdown(
      '<img src=x onerror=alert(1)>\n\n:::warning\nAttention\n:::\n',
    );
    expect(html).not.toContain('<img');
    expect(html).toContain('callout-warning');
  });

  it('accepts only well-formed review files', () => {
    const file = {
      kind: 'kompri-review',
      version: 1,
      reviewer: 'Alex',
      date: '2026-12-03',
      lessons: [{ id: 'js-basics/x', verdict: 'ok' }],
    };
    expect(reviewFileSchema.parse(file).references).toEqual([]);
    expect(
      reviewFileSchema.safeParse({ ...file, date: '03/12/2026' }).success,
    ).toBe(false);
    expect(
      reviewFileSchema.safeParse({
        ...file,
        lessons: [{ id: 'x', verdict: 'parfait' }],
      }).success,
    ).toBe(false);
  });
});
