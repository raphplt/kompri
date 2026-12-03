/**
 * Number of questions of an oral. An oral fails when one criterion scores 0, so every
 * criterion must be probed: a question can cover two criteria, not three. Rubrics with
 * more criteria than the configured count allows get one more question (5 at most).
 */
export function oralQuestionCount(configured: number, criteria: number) {
  return Math.min(5, Math.max(configured, criteria - 1));
}
