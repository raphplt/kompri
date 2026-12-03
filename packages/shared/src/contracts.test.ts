import { describe, expect, it } from 'vitest';
import { oralQuestionCount, skillsQuerySchema } from './index.ts';
import { apiEnvSchema, parseEnvironment } from './env.ts';
it('rejects unexpected query parameters and unsupported locales', () => {
  expect(skillsQuerySchema.safeParse({ locale: 'de' }).success).toBe(false);
  expect(skillsQuerySchema.safeParse({ admin: true }).success).toBe(false);
});
it('fails explicitly on missing configuration without exposing values', () => {
  expect(() =>
    parseEnvironment(apiEnvSchema, { DATABASE_URL: 'private-value' }),
  ).toThrow('Invalid environment: DATABASE_URL, API_PORT');
});

describe('oralQuestionCount', () => {
  it('adds a question only when the rubric has too many criteria', () => {
    expect(oralQuestionCount(3, 3)).toBe(3);
    expect(oralQuestionCount(3, 4)).toBe(3);
    expect(oralQuestionCount(3, 5)).toBe(4);
    expect(oralQuestionCount(5, 5)).toBe(5);
    expect(oralQuestionCount(3, 8)).toBe(5);
  });
});
