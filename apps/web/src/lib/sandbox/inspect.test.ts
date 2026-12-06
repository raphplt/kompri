import { describe, expect, it } from 'vitest';
import { format, inspect } from 'node:util';
import { createInspector } from './inspect';

class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
class Empty {}
const circular: Record<string, unknown> = { name: 'a' };
circular.self = circular;
const sparse = [1, , 3]; // eslint-disable-line no-sparse-arrays
const withExtra = Object.assign([1, 2], { total: 3 });

/** Values the lessons print, compared with what Node.js prints. */
const values: [string, unknown][] = [
  ['string', 'bonjour'],
  ['quoted string', "l'été"],
  ['both quotes', `l'"été"`],
  ['control chars', 'a\tb\u0001'],
  ['multiline long string', 'première ligne assez longue\nseconde ligne\n'],
  ['numbers', [0, -0, 1.5, NaN, Infinity, -Infinity, 10n]],
  ['primitives', [true, null, undefined, Symbol('id')]],
  ['short array', [1, 2, 3]],
  ['grouped numbers', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]],
  ['many numbers', Array.from({ length: 30 }, (_, i) => i * 7)],
  [
    'grouped strings',
    ['pomme', 'banane', 'cerise', 'datte', 'figue', 'kiwi', 'mangue'],
  ],
  ['long array', Array.from({ length: 120 }, (_, i) => i)],
  ['sparse array', sparse],
  ['array with property', withExtra],
  ['empty', [[], {}, new Map(), new Set()]],
  ['object', { name: 'Léa', age: 31, 'mot-clé': true }],
  [
    'nested object',
    {
      name: 'Léa',
      skills: ['js', 'css'],
      address: { city: 'Lyon', zip: '69001', nested: { deep: { deeper: 1 } } },
    },
  ],
  ['long object', { a: 'x'.repeat(50), b: 'y'.repeat(30) }],
  [
    'array of objects',
    [
      { id: 1, title: 'Acheter du pain', done: false },
      { id: 2, title: 'Réviser les promesses', done: true },
    ],
  ],
  [
    'map',
    new Map<unknown, unknown>([
      ['a', 1],
      [{ k: 1 }, [1, 2]],
    ]),
  ],
  ['set', new Set(['a', 'b', 3])],
  ['class instances', [new Point(1, 2), new Empty()]],
  ['null prototype', Object.assign(Object.create(null), { a: 1 })],
  [
    'functions',
    [
      function named() {},
      () => {},
      async function load() {},
      function* gen() {},
    ],
  ],
  ['classes', [Point, class Child extends Point {}]],
  ['date', new Date(Date.UTC(2026, 0, 2, 3, 4, 5))],
  ['regexp', /ab+c/gi],
  ['boxed', [Object(1), Object('ab'), Object(true)]],
  ['typed array', new Uint8Array([1, 2, 3])],
  ['circular', circular],
  ['symbol key', { [Symbol('s')]: 1, plain: 2 }],
  [
    'getter',
    {
      get total() {
        return 1;
      },
      set total(_v) {},
    },
  ],
  ['deep arrays', [[1, [2, [3, [4]]]]]],
  ['weakmap', new WeakMap()],
  [
    'json',
    JSON.parse(
      '{"users":[{"id":1,"tags":["a","b"]},{"id":2,"tags":[]}],"count":2}',
    ),
  ],
];

describe('createInspector', () => {
  const inspector = createInspector();
  it.each(values)('prints %s like Node.js', (_, value) => {
    expect(inspector.inspect(value)).toBe(inspect(value));
  });

  it.each<[string, unknown[]]>([
    ['plain', ['a', 1, { b: 2 }]],
    [
      'specifiers',
      ['%s a %d b %i %f %j %O %%', 'x', 4.5, 4.5, '3.2', { a: 1 }, { b: 2 }],
    ],
    ['too few arguments', ['%s et %s', 'un']],
    ['number first', [42, 'ok']],
    ['css', ['%cstylé', 'color: red']],
  ])('formats console.log arguments (%s)', (_, args) => {
    expect(inspector.format(...args)).toBe(format(...args));
  });

  it('draws console.table like Node.js', () => {
    expect(
      inspector.table([
        { a: 1, b: 'x' },
        { a: 22, c: true },
      ]),
    ).toBe(
      [
        '┌─────────┬────┬─────┬──────┐',
        '│ (index) │ a  │ b   │ c    │',
        '├─────────┼────┼─────┼──────┤',
        "│ 0       │ 1  │ 'x' │      │",
        '│ 1       │ 22 │     │ true │',
        '└─────────┴────┴─────┴──────┘',
      ].join('\n'),
    );
    expect(inspector.table(['a', 'b'])).toContain("│ 1       │ 'b'    │");
  });
});
