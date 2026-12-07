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

describe.each(comparators)('$name Set comparison', ({ compare, strict }) => {
  test.each([
    { a: [], b: [], expected: true },
    { a: ['a'], b: [], expected: false },
    { a: ['a', 'b'], b: ['b', 'a'], expected: true },
    { a: ['a', 'b'], b: ['a', 'c'], expected: false },
    { a: ['a', 'b'], b: ['c', 'b'], expected: false },
    { a: [NaN, -0, undefined, null], b: [null, undefined, 0, NaN], expected: true },
  ])('compares membership: $a and $b', ({ a, b, expected }) => {
    const first = new Set<unknown>(a);
    const second = new Set<unknown>(b);

    expect(compare(first, second)).toBe(expected);
    expect(compare(second, first)).toBe(expected);
  });

  test('compares object, function and symbol members by identity', () => {
    const object = { id: 1 };
    const fn = () => 1;
    const symbol = Symbol('member');
    const a = new Set([object, fn, symbol]);

    expect(compare(a, new Set([symbol, fn, object]))).toBe(true);
    expect(compare(a, new Set([symbol, fn, { id: 1 }]))).toBe(false);
    expect(compare(a, new Set([symbol, () => 1, object]))).toBe(false);
    expect(compare(a, new Set([Symbol('member'), fn, object]))).toBe(false);
  });

  test('does not structurally compare nested sets', () => {
    const member = new Set([1]);

    expect(compare(new Set([member]), new Set([member]))).toBe(true);
    expect(compare(new Set([member]), new Set([new Set([1])]))).toBe(false);
  });

  test('supports subclasses with inherited iteration', () => {
    class SetSubclass extends Set<string> {}

    expect(compare(new SetSubclass(['a', 'b']), new SetSubclass(['b', 'a']))).toBe(true);
    expect(compare(new SetSubclass(['a', 'b']), new SetSubclass(['b', 'c']))).toBe(false);
  });

  test('ignores an overridden has method when comparing membership', () => {
    class SetSubclass extends Set<string> {
      override has() {
        return false;
      }
    }

    expect(compare(new SetSubclass(['a']), new SetSubclass(['a']))).toBe(true);
    expect(compare(new SetSubclass(['a']), new SetSubclass(['b']))).toBe(false);

    const a = Object.assign(new Set(['a']), { has: null });
    const b = Object.assign(new Set(['a']), { has: null });

    expect(compare(a, b)).toBe(true);
  });

  test('preserves overridden iteration, including repeated projected values', () => {
    class LowerCaseSet extends Set<string> {
      override *values(): SetIterator<string> {
        for (const value of super.values()) {
          yield value.toLowerCase();
        }
      }
    }

    expect(compare(new LowerCaseSet(['a']), new LowerCaseSet(['A']))).toBe(true);
    expect(compare(new LowerCaseSet(['A']), new LowerCaseSet(['a']))).toBe(true);
    expect(compare(new LowerCaseSet(['a', 'A']), new LowerCaseSet(['a', 'b']))).toBe(false);
    expect(compare(new LowerCaseSet(['a', 'b']), new LowerCaseSet(['a', 'A']))).toBe(false);
  });

  test('preserves comparisons between sets from another realm', () => {
    const member = { id: 1 };
    const [a, b, c] = runInNewContext('[new Set([member, NaN]), new Set([NaN, member]), new Set([{ id: 1 }, NaN])]', {
      member,
    }) as [Set<unknown>, Set<unknown>, Set<unknown>];

    expect(compare(a, b)).toBe(true);
    expect(compare(a, c)).toBe(false);
  });

  test('compares circular members by identity', () => {
    const a = new Set<unknown>();
    const b = new Set<unknown>();

    a.add(a);
    b.add(b);

    expect(compare(a, a)).toBe(true);
    expect(compare(a, new Set([a]))).toBe(true);
    expect(compare(a, b)).toBe(false);
  });

  test('retains the configured treatment of own properties', () => {
    const a = Object.assign(new Set(['a']), { meta: 1 });
    const b = Object.assign(new Set(['a']), { meta: 2 });

    expect(compare(a, b)).toBe(!strict);

    b.meta = 1;
    expect(compare(a, b)).toBe(true);
  });

  test('retains strict symbol, non-enumerable and descriptor checks', () => {
    const key = Symbol('meta');
    const a = Object.defineProperty(new Set(['a']), key, { value: 1 });
    const b = Object.defineProperty(new Set(['a']), key, { value: 2 });
    const c = Object.defineProperty(new Set(['a']), 'meta', { value: 1 });
    const d = Object.defineProperty(new Set(['a']), 'meta', { value: 1, writable: true });

    expect(compare(a, b)).toBe(!strict);
    expect(compare(c, d)).toBe(!strict);
  });

  test('compares circular own properties shallowly in strict mode', () => {
    const a = Object.assign(new Set(['a']), { self: undefined as Set<string> | undefined });
    const b = Object.assign(new Set(['a']), { self: undefined as Set<string> | undefined });

    a.self = a;
    b.self = a;
    expect(compare(a, b)).toBe(true);

    b.self = b;
    expect(compare(a, b)).toBe(!strict);
  });
});

test('deep equality still matches structurally equal set members', () => {
  expect(deepEqual(new Set([{ id: 1 }, { id: 1 }]), new Set([{ id: 1 }, { id: 1 }]))).toBe(true);
  expect(deepEqual(new Set([{ id: 1 }, { id: 1 }]), new Set([{ id: 1 }, { id: 2 }]))).toBe(false);
});

test('custom element comparison is still used for sets', () => {
  const compare = createCustomEqual({
    createInternalComparator: () => (a, b) =>
      typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase(),
  });

  expect(compare(new Set(['a', 'b']), new Set(['B', 'A']))).toBe(true);
  expect(compare(new Set(['a', 'b']), new Set(['A', 'c']))).toBe(false);
});
