import { runInNewContext } from 'node:vm';
import { describe, expect, test } from 'vitest';
import {
  circularShallowEqual,
  createCustomEqual,
  deepEqual,
  shallowEqual,
  strictCircularShallowEqual,
  strictShallowEqual,
} from '../src/index.js';

const comparators = [
  { name: 'shallowEqual', compare: shallowEqual, strict: false },
  { name: 'strictShallowEqual', compare: strictShallowEqual, strict: true },
  { name: 'circularShallowEqual', compare: circularShallowEqual, strict: false },
  { name: 'strictCircularShallowEqual', compare: strictCircularShallowEqual, strict: true },
];

describe.each(comparators)('$name Map comparison', ({ compare, strict }) => {
  test.each([
    { description: 'empty maps', a: new Map(), b: new Map(), expected: true },
    { description: 'different sizes', a: new Map([['a', 1]]), b: new Map(), expected: false },
    {
      description: 'reordered entries',
      a: new Map([
        ['a', 1],
        ['b', 2],
      ]),
      b: new Map([
        ['b', 2],
        ['a', 1],
      ]),
      expected: true,
    },
    {
      description: 'different keys with the same values',
      a: new Map([['a', 1]]),
      b: new Map([['b', 1]]),
      expected: false,
    },
    {
      description: 'different values for the same key',
      a: new Map([['a', 1]]),
      b: new Map([['a', 2]]),
      expected: false,
    },
    {
      description: 'equal undefined values',
      a: new Map([['a', undefined]]),
      b: new Map([['a', undefined]]),
      expected: true,
    },
    {
      description: 'missing keys with undefined values',
      a: new Map([['a', undefined]]),
      b: new Map([['b', undefined]]),
      expected: false,
    },
    {
      description: 'null versus undefined',
      a: new Map([['a', null]]),
      b: new Map([['a', undefined]]),
      expected: false,
    },
    { description: 'NaN keys and values', a: new Map([[NaN, NaN]]), b: new Map([[NaN, NaN]]), expected: true },
    { description: 'signed-zero keys', a: new Map([[-0, 1]]), b: new Map([[0, 1]]), expected: true },
    { description: 'signed-zero values', a: new Map([['a', -0]]), b: new Map([['a', 0]]), expected: false },
  ])('handles $description', ({ a, b, expected }) => {
    expect(compare(a, b)).toBe(expected);
    expect(compare(b, a)).toBe(expected);
  });

  test('compares object keys and values by identity', () => {
    const key = { id: 1 };
    const value = { count: 2 };
    const a = new Map([[key, value]]);

    expect(compare(a, new Map([[key, value]]))).toBe(true);
    expect(compare(a, new Map([[{ id: 1 }, value]]))).toBe(false);
    expect(compare(a, new Map([[key, { count: 2 }]]))).toBe(false);
  });

  test('compares function and symbol keys by identity', () => {
    const fn = () => 1;
    const symbol = Symbol('key');
    const a = new Map<unknown, string>([
      [fn, 'function'],
      [symbol, 'symbol'],
    ]);

    expect(
      compare(
        a,
        new Map<unknown, string>([
          [symbol, 'symbol'],
          [fn, 'function'],
        ]),
      ),
    ).toBe(true);
    expect(
      compare(
        a,
        new Map<unknown, string>([
          [symbol, 'symbol'],
          [() => 1, 'function'],
        ]),
      ),
    ).toBe(false);
    expect(
      compare(
        a,
        new Map<unknown, string>([
          [Symbol('key'), 'symbol'],
          [fn, 'function'],
        ]),
      ),
    ).toBe(false);
  });

  test('does not structurally compare nested values', () => {
    const value = new Set([1]);

    expect(compare(new Map([['a', value]]), new Map([['a', value]]))).toBe(true);
    expect(compare(new Map([['a', value]]), new Map([['a', new Set([1])]]))).toBe(false);
  });

  test('supports subclasses with inherited iteration', () => {
    class MapSubclass extends Map<string, number> {}

    expect(
      compare(
        new MapSubclass([
          ['a', 1],
          ['b', 2],
        ]),
        new MapSubclass([
          ['b', 2],
          ['a', 1],
        ]),
      ),
    ).toBe(true);
    expect(compare(new MapSubclass([['a', 1]]), new MapSubclass([['a', 2]]))).toBe(false);
  });

  test('ignores overridden get and has methods when comparing entries', () => {
    class MapSubclass extends Map<string, number> {
      override has() {
        return false;
      }

      override get() {
        return undefined;
      }
    }

    expect(compare(new MapSubclass([['a', 1]]), new MapSubclass([['a', 1]]))).toBe(true);
    expect(compare(new MapSubclass([['a', 1]]), new MapSubclass([['a', 2]]))).toBe(false);

    const a = Object.assign(new Map([['a', 1]]), { get: null, has: null });
    const b = Object.assign(new Map([['a', 1]]), { get: null, has: null });

    expect(compare(a, b)).toBe(true);
  });

  test('preserves overridden entry iteration, including repeated projected keys', () => {
    class LowerCaseMap extends Map<string, string> {
      override *entries(): MapIterator<[string, string]> {
        for (const [key, value] of super.entries()) {
          yield [key.toLowerCase(), value.toLowerCase()];
        }
      }
    }

    expect(compare(new LowerCaseMap([['a', 'value']]), new LowerCaseMap([['A', 'VALUE']]))).toBe(true);
    expect(compare(new LowerCaseMap([['A', 'VALUE']]), new LowerCaseMap([['a', 'value']]))).toBe(true);
    const a = new LowerCaseMap([
      ['a', 'value'],
      ['A', 'value'],
    ]);
    const b = new LowerCaseMap([
      ['a', 'value'],
      ['b', 'value'],
    ]);

    expect(compare(a, b)).toBe(false);
    expect(compare(b, a)).toBe(false);
  });

  test('uses entries rather than an overridden Symbol.iterator', () => {
    class MapSubclass extends Map<string, number> {
      override [Symbol.iterator](): MapIterator<[string, number]> {
        throw new Error('Should use entries');
      }
    }

    expect(compare(new MapSubclass([['a', 1]]), new MapSubclass([['a', 1]]))).toBe(true);
  });

  test('preserves comparisons between maps from another realm', () => {
    const key = { id: 1 };
    const value = { count: 2 };
    const [a, b, c] = runInNewContext(
      '[new Map([[key, value], [NaN, undefined]]), new Map([[NaN, undefined], [key, value]]), new Map([[{ id: 1 }, value], [NaN, undefined]])]',
      { key, value },
    ) as [Map<unknown, unknown>, Map<unknown, unknown>, Map<unknown, unknown>];

    expect(compare(a, b)).toBe(true);
    expect(compare(a, c)).toBe(false);
  });

  test('compares circular keys and values by identity', () => {
    const a = new Map<unknown, unknown>();
    const b = new Map<unknown, unknown>();

    a.set(a, a);
    b.set(b, b);

    expect(compare(a, a)).toBe(true);
    expect(compare(a, new Map([[a, a]]))).toBe(true);
    expect(compare(a, b)).toBe(false);
    expect(compare(a, new Map([[a, b]]))).toBe(false);
  });

  test('retains the configured treatment of own properties', () => {
    const a = Object.assign(new Map([['a', 1]]), { meta: 1 });
    const b = Object.assign(new Map([['a', 1]]), { meta: 2 });

    expect(compare(a, b)).toBe(!strict);
    b.meta = 1;
    expect(compare(a, b)).toBe(true);
  });

  test('retains strict symbol, non-enumerable and descriptor checks', () => {
    const key = Symbol('meta');
    const a = Object.defineProperty(new Map([['a', 1]]), key, { value: 1 });
    const b = Object.defineProperty(new Map([['a', 1]]), key, { value: 2 });
    const c = Object.defineProperty(new Map([['a', 1]]), 'meta', { value: 1 });
    const d = Object.defineProperty(new Map([['a', 1]]), 'meta', { value: 1, writable: true });

    expect(compare(a, b)).toBe(!strict);
    expect(compare(c, d)).toBe(!strict);
  });

  test('compares circular own properties shallowly in strict mode', () => {
    const a = Object.assign(new Map([['a', 1]]), { self: undefined as Map<string, number> | undefined });
    const b = Object.assign(new Map([['a', 1]]), { self: undefined as Map<string, number> | undefined });

    a.self = a;
    b.self = a;
    expect(compare(a, b)).toBe(true);
    b.self = b;
    expect(compare(a, b)).toBe(!strict);
  });
});

test('deep equality still matches structurally equal map keys and values', () => {
  expect(deepEqual(new Map([[{ id: 1 }, { count: 2 }]]), new Map([[{ id: 1 }, { count: 2 }]]))).toBe(true);
  expect(deepEqual(new Map([[{ id: 1 }, { count: 2 }]]), new Map([[{ id: 1 }, { count: 3 }]]))).toBe(false);
});

test('custom element comparison is still used for map keys and values', () => {
  const compare = createCustomEqual({
    createInternalComparator: () => (a, b) =>
      typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase(),
  });

  expect(compare(new Map([['key', 'value']]), new Map([['KEY', 'VALUE']]))).toBe(true);
  expect(compare(new Map([['key', 'value']]), new Map([['KEY', 'other']]))).toBe(false);
});
