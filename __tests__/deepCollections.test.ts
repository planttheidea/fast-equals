import { runInNewContext } from 'node:vm';
import { describe, expect, test } from 'vitest';
import {
  circularDeepEqual,
  createCustomEqual,
  deepEqual,
  strictCircularDeepEqual,
  strictDeepEqual,
} from '../src/index.js';

const comparators = [
  { name: 'deepEqual', compare: deepEqual, circular: false, strict: false },
  { name: 'strictDeepEqual', compare: strictDeepEqual, circular: false, strict: true },
  { name: 'circularDeepEqual', compare: circularDeepEqual, circular: true, strict: false },
  { name: 'strictCircularDeepEqual', compare: strictCircularDeepEqual, circular: true, strict: true },
];
const symbol = Symbol('member');

describe.each(comparators)('$name collections', ({ compare, circular, strict }) => {
  function expectEqual(a: unknown, b: unknown, expected: boolean) {
    expect(compare(a, b)).toBe(expected);
    expect(compare(b, a)).toBe(expected);
  }

  test.each([
    { description: 'empty', a: [], b: [], expected: true },
    { description: 'different sizes', a: [1], b: [], expected: false },
    { description: 'reordered', a: [1, 2, 3], b: [3, 1, 2], expected: true },
    { description: 'different members', a: [1, 2], b: [1, 3], expected: false },
    {
      description: 'all primitive types',
      a: ['a', 1, true, BigInt(1), symbol, null, undefined, NaN, -0],
      b: [0, NaN, undefined, null, symbol, BigInt(1), true, 1, 'a'],
      expected: true,
    },
    { description: 'number versus string', a: [1], b: ['1'], expected: false },
    { description: 'number versus bigint', a: [1], b: [BigInt(1)], expected: false },
    { description: 'null versus undefined', a: [null], b: [undefined], expected: false },
    { description: 'different symbols', a: [symbol], b: [Symbol('member')], expected: false },
    { description: 'primitive versus boxed primitive', a: [1], b: [Object(1)], expected: false },
    { description: 'object candidate missing', a: [1, { id: 2 }], b: [1, 2], expected: false },
  ])('compares $description keys and members', ({ a, b, expected }) => {
    expectEqual(new Set<unknown>(a), new Set<unknown>(b), expected);
    expectEqual(
      new Map<unknown, unknown>(a.map((key) => [key, { nested: [1, 2] }])),
      new Map<unknown, unknown>(b.map((key) => [key, { nested: [1, 2] }])),
      expected,
    );
  });

  test('distinguishes missing Map keys from undefined values', () => {
    expectEqual(new Map([['a', undefined]]), new Map([['b', undefined]]), false);
    expectEqual(new Map([['a', undefined]]), new Map([['a', undefined]]), true);
  });

  test('compares Map values deeply with default numeric semantics', () => {
    expectEqual(new Map([['a', { values: [NaN, -0] }]]), new Map([['a', { values: [NaN, 0] }]]), true);
    expectEqual(new Map([['a', { values: [1] }]]), new Map([['a', { values: [2] }]]), false);
    expectEqual(new Map([['a', new Set([1, 2])]]), new Map([['a', new Set([2, 1])]]), true);
  });

  test('matches mixed collections without reusing structural matches', () => {
    expectEqual(new Set([1, { id: 1 }, { id: 1 }]), new Set([{ id: 1 }, 1, { id: 1 }]), true);
    expectEqual(new Set([1, { id: 1 }, { id: 1 }]), new Set([{ id: 1 }, 1, { id: 2 }]), false);
    expectEqual(
      new Map<unknown, unknown>([
        [1, 'primitive'],
        [{ id: 1 }, 'a'],
        [{ id: 1 }, 'a'],
      ]),
      new Map<unknown, unknown>([
        [{ id: 1 }, 'a'],
        [1, 'primitive'],
        [{ id: 2 }, 'a'],
      ]),
      false,
    );
  });

  test('matches object Map keys and values together, including shared key references', () => {
    const key = { id: 1 };

    expectEqual(
      new Map<unknown, unknown>([
        ['primitive', 1],
        [key, 'a'],
        [{ id: 1 }, 'b'],
      ]),
      new Map<unknown, unknown>([
        [key, 'b'],
        [{ id: 1 }, 'a'],
        ['primitive', 1],
      ]),
      true,
    );
  });

  test('compares functions by reference', () => {
    const fn = () => 1;

    expectEqual(new Set([1, fn]), new Set([fn, 1]), true);
    expectEqual(new Set([fn]), new Set([() => 1]), false);
    expectEqual(new Map([[fn, { count: 1 }]]), new Map([[fn, { count: 1 }]]), true);
    expectEqual(new Map([[fn, 1]]), new Map([[() => 1, 1]]), false);
  });

  test('retains the configured treatment of own properties', () => {
    for (const create of [() => new Map([['a', 1]]), () => new Set([1])]) {
      expectEqual(Object.assign(create(), { meta: 1 }), Object.assign(create(), { meta: 2 }), !strict);
      expectEqual(
        Object.defineProperty(create(), symbol, { value: 1 }),
        Object.defineProperty(create(), symbol, { value: 2 }),
        !strict,
      );
      expectEqual(
        Object.defineProperty(create(), 'meta', { value: 1 }),
        Object.defineProperty(create(), 'meta', { value: 1, writable: true }),
        !strict,
      );
    }
  });

  test('uses native lookup even if lookup methods are overridden', () => {
    class CustomMap extends Map<unknown, unknown> {
      override has(): boolean {
        throw new Error('Do not call overridden has');
      }

      override get(): unknown {
        throw new Error('Do not call overridden get');
      }
    }
    class CustomSet extends Set<unknown> {
      override has(): boolean {
        throw new Error('Do not call overridden has');
      }
    }

    expectEqual(new CustomMap([['a', { value: 1 }]]), new CustomMap([['a', { value: 1 }]]), true);
    expectEqual(new CustomMap([['a', undefined]]), new CustomMap([['b', undefined]]), false);
    expectEqual(new CustomSet([1, 2]), new CustomSet([2, 1]), true);
    expectEqual(new CustomSet([1, 2]), new CustomSet([2, 3]), false);
  });

  test('preserves overridden iteration and repeated projected primitives', () => {
    class LowerCaseMap extends Map<string, string> {
      override *entries(): MapIterator<[string, string]> {
        for (const [key, value] of super.entries()) {
          yield [key.toLowerCase(), value.toLowerCase()];
        }
      }
    }
    class LowerCaseSet extends Set<string> {
      override *values(): SetIterator<string> {
        for (const value of super.values()) {
          yield value.toLowerCase();
        }
      }
    }

    expectEqual(new LowerCaseMap([['a', 'value']]), new LowerCaseMap([['A', 'VALUE']]), true);
    expectEqual(
      new LowerCaseMap([
        ['a', 'value'],
        ['A', 'value'],
      ]),
      new LowerCaseMap([
        ['a', 'value'],
        ['b', 'value'],
      ]),
      false,
    );
    expectEqual(new LowerCaseSet(['a']), new LowerCaseSet(['A']), true);
    expectEqual(new LowerCaseSet(['a', 'A']), new LowerCaseSet(['a', 'b']), false);
  });

  test('does not use Symbol.iterator to iterate collections', () => {
    class CustomMap extends Map<string, number> {
      override [Symbol.iterator](): MapIterator<[string, number]> {
        throw new Error('Use entries');
      }
    }
    class CustomSet extends Set<number> {
      override [Symbol.iterator](): SetIterator<number> {
        throw new Error('Use values');
      }
    }

    expectEqual(new CustomMap([['a', 1]]), new CustomMap([['a', 1]]), true);
    expectEqual(new CustomSet([1]), new CustomSet([1]), true);
  });

  test('preserves comparisons within another realm', () => {
    const [mapA, mapB, mapC, setA, setB, setC] = runInNewContext(`[
      new Map([[NaN, undefined], [{ id: 1 }, { value: 2 }]]),
      new Map([[{ id: 1 }, { value: 2 }], [NaN, undefined]]),
      new Map([[{ id: 1 }, { value: 3 }], [NaN, undefined]]),
      new Set([NaN, { id: 1 }]), new Set([{ id: 1 }, NaN]), new Set([{ id: 2 }, NaN])
    ]`) as unknown[];

    expectEqual(mapA, mapB, true);
    expectEqual(mapA, mapC, false);
    expectEqual(setA, setB, true);
    expectEqual(setA, setC, false);
  });

  test.runIf(circular)('tracks circular keys, members, values and own properties', () => {
    const mapA = new Map<unknown, unknown>();
    const mapB = new Map<unknown, unknown>();
    mapA.set('self', mapA).set(mapA, { count: 1 });
    mapB.set(mapB, { count: 1 }).set('self', mapB);
    expectEqual(mapA, mapB, true);
    mapB.set(mapB, { count: 2 });
    expectEqual(mapA, mapB, false);

    const setA = new Set<unknown>([1]);
    const setB = new Set<unknown>();
    setA.add(setA);
    setB.add(setB).add(1);
    expectEqual(setA, setB, true);

    Object.assign(setA, { self: setA });
    Object.assign(setB, { self: setB });
    expectEqual(setA, setB, true);
    Object.assign(setB, { self: new Set([2]) });
    expectEqual(setA, setB, !strict);
  });

  test('retains custom primitive equality, including default-comparator delegation', () => {
    const custom = createCustomEqual({
      circular,
      strict,
      createCustomConfig: ({ areMapsEqual, areSetsEqual }) => ({
        areMapsEqual: (a, b, state) => areMapsEqual(a, b, state),
        areSetsEqual: (a, b, state) => areSetsEqual(a, b, state),
        areNumbersEqual: (a, b) => Math.abs(a) === Math.abs(b),
      }),
    });

    expect(custom(new Map([[1, 'value']]), new Map([[-1, 'value']]))).toBe(true);
    expect(custom(new Set([1, 2]), new Set([-2, -1]))).toBe(true);
    expect(custom(new Set([1, 2]), new Set([-3, -1]))).toBe(false);
  });

  test('retains custom internal comparison and Map key indices', () => {
    const keyIndices: Array<[number, number]> = [];
    const custom = createCustomEqual({
      circular,
      strict,
      createInternalComparator: (equal) => (a, b, keyA, keyB, parentA, _parentB, state) => {
        if (parentA instanceof Map && typeof keyA === 'number' && typeof keyB === 'number') {
          keyIndices.push([keyA, keyB]);
        }

        return typeof a === 'string' && typeof b === 'string'
          ? a.toLowerCase() === b.toLowerCase()
          : equal(a, b, state);
      },
    });

    expect(
      custom(
        new Map([
          ['a', 1],
          ['b', 2],
        ]),
        new Map([
          ['B', 2],
          ['A', 1],
        ]),
      ),
    ).toBe(true);
    expect(keyIndices).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
    ]);
    expect(custom(new Set(['a', 'b']), new Set(['B', 'A']))).toBe(true);
    expect(custom(new Set(['a', 'b']), new Set(['B', 'C']))).toBe(false);
  });

  test('agrees with generic matching across deterministic mixed inputs', () => {
    const generic = createCustomEqual({ circular, strict, createCustomConfig: () => ({}) });
    const createValue = (index: number): unknown => {
      switch (index % 8) {
        case 0:
          return index % 3;
        case 1:
          return `key${index % 3}`;
        case 2:
          return { id: index % 3 };
        case 3:
          return [index % 3];
        case 4:
          return undefined;
        case 5:
          return NaN;
        case 6:
          return new Set([index % 3]);
        default:
          return new Map([[index % 3, { value: 1 }]]);
      }
    };

    for (let seed = 0; seed < 80; seed++) {
      const a = Array.from({ length: seed % 9 }, (_, i) => createValue(seed + i));
      const b = Array.from({ length: seed % 9 }, (_, i) => createValue(seed + i + (seed % 3 ? 0 : 1))).reverse();
      const pairs = [
        [new Set(a), new Set(b)],
        [
          new Map(a.map((key, i) => [key, { value: i % 2 }])),
          new Map(b.map((key, i) => [key, { value: (b.length - i - 1) % 2 }])),
        ],
      ];

      for (const [first, second] of pairs) {
        expect(compare(first, second)).toBe(generic(first, second));
        expect(compare(second, first)).toBe(generic(second, first));
      }
    }
  });
});
