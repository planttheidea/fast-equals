import { runInNewContext } from 'node:vm';
import { describe, expect, test, vi } from 'vitest';
import {
  circularDeepEqual,
  circularShallowEqual,
  createCustomEqual,
  deepEqual,
  sameValueEqual,
  sameValueZeroEqual,
  shallowEqual,
  strictCircularDeepEqual,
  strictCircularShallowEqual,
  strictDeepEqual,
  strictShallowEqual,
} from '../src/index.js';
import type { AnyObject } from '../src/internalTypes.js';
import { alternativeValues, mainValues, primitiveValues } from './__helpers__/dataTypes.js';
import { testSuites } from './__helpers__/testSuites.js';

class DeepCircular {
  me: {
    deeply: {
      nested: {
        reference: DeepCircular;
      };
    };
    regexp: RegExp;
    value: string;
  };

  constructor(value: string) {
    this.me = {
      deeply: {
        nested: {
          reference: this,
        },
      },
      regexp: new RegExp(value, 'g'),
      value,
    };
  }
}

describe.each(testSuites.map(({ description, tests }, index) => ({ description, index, tests })))(
  'Suite $index: $description',
  ({ tests }) => {
    test.each(
      tests.map(({ deepEqual, description, value1, value2 }) => ({
        equal: deepEqual,
        description,
        value1,
        value2,
      })),
    )('returns $equal for `deepEqual` comparison of $description (test $index)', ({ equal, value1, value2 }) => {
      expect(deepEqual(value1, value2)).toBe(equal);
    });

    test.each(
      tests.map(({ deepEqual, description, value1, value2 }) => ({
        equal: deepEqual,
        description,
        value1,
        value2,
      })),
    )('returns $equal for `strictDeepEqual` comparison of $description (test $index)', ({ equal, value1, value2 }) => {
      expect(strictDeepEqual(value1, value2)).toBe(equal);
    });

    test.each(
      tests.map(({ deepEqual, description, value1, value2 }) => ({
        equal: deepEqual,
        description,
        value1,
        value2,
      })),
    )(
      'returns $equal for `circularDeepEqual` comparison of $description (test $index)',
      ({ equal, value1, value2 }) => {
        expect(circularDeepEqual(value1, value2)).toBe(equal);
      },
    );

    test.each(
      tests.map(({ deepEqual, description, value1, value2 }) => ({
        equal: deepEqual,
        description,
        value1,
        value2,
      })),
    )(
      'returns $equal for `strictCircularDeepEqual` comparison of $description (test $index)',
      ({ equal, value1, value2 }) => {
        expect(strictCircularDeepEqual(value1, value2)).toBe(equal);
      },
    );

    test.each(
      tests.map(({ description, shallowEqual, value1, value2 }) => ({
        equal: shallowEqual,
        description,
        value1,
        value2,
      })),
    )('returns $equal for `shallowEqual` comparison of $description (test $index)', ({ equal, value1, value2 }) => {
      expect(shallowEqual(value1, value2)).toBe(equal);
    });

    test.each(
      tests.map(({ description, shallowEqual, value1, value2 }) => ({
        equal: shallowEqual,
        description,
        value1,
        value2,
      })),
    )(
      'returns $equal for `strictShallowEqual` comparison of $description (test $index)',
      ({ equal, value1, value2 }) => {
        expect(strictShallowEqual(value1, value2)).toBe(equal);
      },
    );

    test.each(
      tests.map(({ description, shallowEqual, value1, value2 }) => ({
        equal: shallowEqual,
        description,
        value1,
        value2,
      })),
    )(
      'returns $equal for `circularShallowEqual` comparison of $description (test $index)',
      ({ equal, value1, value2 }) => {
        expect(circularShallowEqual(value1, value2)).toBe(equal);
      },
    );

    test.each(
      tests.map(({ description, shallowEqual, value1, value2 }) => ({
        equal: shallowEqual,
        description,
        value1,
        value2,
      })),
    )(
      'returns $equal for `strictCircularShallowEqual` comparison of $description (test $index)',
      ({ equal, value1, value2 }) => {
        expect(strictCircularShallowEqual(value1, value2)).toBe(equal);
      },
    );
  },
);

describe('Github issues', () => {
  test('issue 91 - handles getters on classes', () => {
    const fakePrivateProperty: string[] = [];
    let index = 0;

    class ClassWithPrivateJsField {
      index = index++;

      constructor(a: string) {
        fakePrivateProperty[this.index] = a;
      }

      get a() {
        return fakePrivateProperty[this.index];
      }
    }

    const a = new ClassWithPrivateJsField('v1');
    const b = new ClassWithPrivateJsField('v2');

    const customEqual = createCustomEqual({
      circular: true,
      createCustomConfig: ({ areObjectsEqual }) => ({
        areObjectsEqual: (a, b, state) => {
          if (!areObjectsEqual(a, b, state)) {
            return false;
          }

          const aInstance = a instanceof ClassWithPrivateJsField;
          const bInstance = b instanceof ClassWithPrivateJsField;

          if (aInstance || bInstance) {
            return aInstance && bInstance && state.equals(a.a, b.a, undefined, undefined, undefined, undefined, state);
          }

          return false;
        },
      }),
    });

    expect(customEqual(a, b)).toBe(false);
  });

  test('issue 93 - handles global symbol properties', () => {
    const obj1 = {
      [Symbol.for('hi')]: 1,
    };
    const obj2 = {
      [Symbol.for('hi')]: 2,
    };

    expect(strictDeepEqual(obj1, obj2)).toBe(false);
  });

  test('issue 93 - handles symbol properties', () => {
    const symbol = Symbol('key');

    const a = { [symbol]: { value: 'bar' } };
    const b = { [symbol]: { value: 'bar' } };
    const c = { [symbol]: { value: 'baz' } };

    expect(strictDeepEqual(a, b)).toBe(true);
    expect(strictDeepEqual(a, c)).toBe(false);
    expect(strictDeepEqual(b, c)).toBe(false);
  });

  test('issue 112 - handle custom float comparison', () => {
    const customEqual = createCustomEqual({
      createCustomConfig: () => ({
        areNumbersEqual(a, b) {
          if (a === b) {
            return true;
          }

          const diff = Math.abs(a - b);

          if (diff < Number.EPSILON) {
            return true;
          }

          return diff <= Number.EPSILON * Math.min(Math.abs(a), Math.abs(b));
        },
      }),
    });

    const a = 0.1 + 0.2;
    const b = 0.3;

    expect(deepEqual(a, b)).toBe(false);
    expect(customEqual(a, b)).toBe(true);
  });

  test('issue 118 - handle Error objects', () => {
    const errorA = new Error('boom');
    const errorB = new Error('boom');
    const errorC = new Error('shakalaka');

    // Override the stack to be equal to test deep equality.
    errorB.stack = errorA.stack;

    expect(deepEqual(errorA, errorB)).toBe(true);
    expect(deepEqual(errorA, errorC)).toBe(false);
  });

  test('issue 121 - handle URL objects', () => {
    const urlA = new URL('https://www.foo.com');
    const urlB = new URL('https://www.foo.com');
    const urlC = new URL('https://www.foo.com:4000/bar?quz&blah=boo#baz');
    const urlD = new URL('https://www.foo.com:4000/bar?quz&blah=boo#baz');

    expect(deepEqual(urlA, urlB)).toBe(true);
    expect(deepEqual(urlA, urlC)).toBe(false);
    expect(deepEqual(urlC, urlD)).toBe(true);
  });

  test('issue 123 - custom function equality comparator', () => {
    const customEqual = createCustomEqual({
      createCustomConfig: () => ({
        areFunctionsEqual(a, b) {
          return a.name === b.name;
        },
      }),
    });

    const a = function foo() {
      return 'a';
    };
    const b = function foo() {
      return 'b';
    };
    const c = function bar() {
      return 'c';
    };

    expect(customEqual(a, b)).toBe(true);
    expect(customEqual(a, c)).toBe(false);
  });

  test('issue 241 - strict circular equality comparator does not throw', () => {
    type SelfReferentialDate = Date & { self: Date };

    const customEqual = createCustomEqual({
      strict: true,
      circular: true,
      createCustomConfig: ({ areObjectsEqual }) => ({
        areDatesEqual: areObjectsEqual,
      }),
    });

    const a = new Date(0) as SelfReferentialDate;
    a.self = a;

    const b = new Date(0) as SelfReferentialDate;
    b.self = b;

    expect(() => customEqual(a, b)).not.toThrow();
    expect(customEqual(a, b)).toBe(true);

    const c = new Date(0) as SelfReferentialDate & { meta: number };
    c.self = c;
    c.meta = 1;

    expect(customEqual(a, c)).toBe(false);
  });

  test('issue 241 - strict circular custom comparators are tracked for other value types', () => {
    const customEqual = createCustomEqual({
      strict: true,
      circular: true,
      createCustomConfig: ({ areObjectsEqual }) => ({
        arePrimitiveWrappersEqual: areObjectsEqual,
        areRegExpsEqual: areObjectsEqual,
        areTypedArraysEqual: areObjectsEqual,
      }),
    });

    const makers: Array<() => object> = [() => /foo/g, () => new String('foo'), () => new Uint8Array([1, 2])];

    for (const make of makers) {
      const createSelfReferential = (meta: number) => {
        const value = make() as Record<string, unknown>;
        value.self = value;
        value.meta = meta;
        return value;
      };

      expect(customEqual(createSelfReferential(1), createSelfReferential(1))).toBe(true);
      expect(customEqual(createSelfReferential(1), createSelfReferential(2))).toBe(false);
    }
  });

  test('issue 241 - strict circular custom comparators can delegate to the defaults they receive', () => {
    // The replaced comparator is wrapped with `createIsCircular`. If the default it delegates to also
    // tracked the pair, it would find the pair already tracked and skip comparing own properties.
    const customEqual = createCustomEqual({
      strict: true,
      circular: true,
      createCustomConfig: ({ areDatesEqual, areRegExpsEqual }) => ({
        areDatesEqual: (a, b, state) => areDatesEqual(a, b, state),
        areRegExpsEqual: (a, b, state) => areRegExpsEqual(a, b, state),
      }),
    });

    const makers: Array<() => object> = [() => new Date(0), () => /foo/g];

    for (const make of makers) {
      const createSelfReferential = (meta: number) => {
        const value = make() as Record<string, unknown>;
        value.self = value;
        value.meta = meta;
        return value;
      };

      expect(customEqual(createSelfReferential(1), createSelfReferential(1))).toBe(true);
      expect(customEqual(createSelfReferential(1), createSelfReferential(2))).toBe(false);
    }
  });

  test('strict circular default comparators only track values with own properties', () => {
    const cache = new WeakMap<object, unknown>();
    const set = vi.spyOn(cache, 'set');

    const customEqual = createCustomEqual({ strict: true, circular: true, createState: () => ({ cache }) });

    const a = [new Date(0), /foo/g, new Uint8Array([1]), new String('foo')];
    const b = [new Date(0), /foo/g, new Uint8Array([1]), new String('foo')];

    expect(customEqual(a, b)).toBe(true);
    // Only the arrays themselves are tracked.
    expect(set).toHaveBeenCalledTimes(2);

    set.mockClear();

    const date = Object.assign(new Date(0), { meta: 1 });

    expect(customEqual([date], [Object.assign(new Date(0), { meta: 1 })])).toBe(true);
    // The arrays, and the dates once they are known to have own properties.
    expect(set).toHaveBeenCalledTimes(4);
  });
});

describe('circular', () => {
  describe('circularDeepEqual', () => {
    test('handles deeply-nested circular objects', () => {
      expect(circularDeepEqual(new DeepCircular('foo'), new DeepCircular('foo'))).toBe(true);
      expect(circularDeepEqual(new DeepCircular('foo'), new DeepCircular('bar'))).toBe(false);
    });

    test('handles shared references between objects', () => {
      const x = [1];
      const left = [{ a: [1], b: x }];
      const right = [{ a: x, b: [1] }];

      // should returns true, but returns false
      expect(circularDeepEqual(left, right)).toBe(true);
    });

    test('handles shared circular arrays constructed differently', () => {
      type RecursiveArray = Array<number | RecursiveArray>;
      const x: RecursiveArray = [1];
      x.push(x);
      const left = [[1, x], x];
      const right = [x, [1, x]];

      expect(circularDeepEqual(left, right)).toBe(true);
    });

    test('keeps tracking a pair after one side is compared against another object', () => {
      // Comparing `a.q` with `b1.q` pairs `a` with `b2` while `a` is still paired with `b1` further
      // up the stack. That outer pairing must survive, or `a.p` vs `b1.p` recurses without bound.
      const a: any = {};
      a.p = a;
      a.q = a;

      const b2: any = {};
      b2.p = b2;
      b2.q = b2;

      const b1: any = { q: b2 };
      b1.p = b1;

      expect(circularDeepEqual(a, b1)).toBe(true);
    });
  });

  describe('strictCircularDeepEqual', () => {
    test('keeps tracking a self-referential date after a failed candidate in a Set', () => {
      // The `Set` tries `dA` against `new Date(1)` first, which fails on value. That attempt must not
      // drop the `dA` / `dB` pairing, or `dA.self` vs `dB.self` recurses without bound.
      type SelfReferentialDate = Date & { self?: Date; set?: Set<Date> };

      const createDate = () => {
        const date: SelfReferentialDate = new Date(0);
        date.self = date;
        return date;
      };

      const dA = createDate();
      const dB = createDate();

      dA.set = new Set([dA, new Date(1)]);
      dB.set = new Set([new Date(1), dB]);

      expect(strictCircularDeepEqual(dA, dB)).toBe(true);

      dB.set = new Set([new Date(2), dB]);

      expect(strictCircularDeepEqual(dA, dB)).toBe(false);
    });
  });

  describe('circularShallowEqual', () => {
    test('handles shallowly-nested circular objects', () => {
      const a: any[] = ['foo'];

      a.push(a);

      expect(circularShallowEqual(a, ['foo', a])).toBe(true);
      expect(circularShallowEqual(a, [a])).toBe(false);
    });
  });

  describe('createCustomCircularEqual', () => {
    function getFakeWeakMap() {
      const entries: Array<[object, object]> = [];

      return {
        delete(key: object) {
          for (let index = 0; index < entries.length; ++index) {
            if (entries[index]![0] === key) {
              entries.splice(index, 1);
              return true;
            }
          }

          return false;
        },

        get(key: object) {
          for (let index = 0; index < entries.length; ++index) {
            if (entries[index]![0] === key) {
              return entries[index]![1];
            }
          }

          return undefined;
        },

        set(key: object, value: object) {
          for (let index = 0; index < entries.length; ++index) {
            if (entries[index]![0] === key) {
              entries[index]![1] = value;
              return this;
            }
          }

          entries.push([key, value]);

          return this;
        },
      };
    }

    function areRegExpsEqualNoFlagsSupport(a: RegExp, b: RegExp) {
      return (
        a.source === b.source
        && a.global === b.global
        && a.ignoreCase === b.ignoreCase
        && a.multiline === b.multiline
        && a.unicode === b.unicode
        && a.sticky === b.sticky
        && a.lastIndex === b.lastIndex
      );
    }

    const customDeepEqualCircular = createCustomEqual({
      circular: true,
      createCustomConfig: () => ({
        areRegExpsEqual: areRegExpsEqualNoFlagsSupport,
      }),
      createState: () => ({
        cache: getFakeWeakMap(),
      }),
    });

    test('handles the custom equality check', () => {
      expect(customDeepEqualCircular(new DeepCircular('foo'), new DeepCircular('foo'))).toBe(true);
      expect(customDeepEqualCircular(new DeepCircular('foo'), new DeepCircular('bar'))).toBe(false);
    });
  });
});

describe('strict', () => {
  describe('strictDeepEqual', () => {
    test('handles hidden properties', () => {
      const a = {};
      const b = {};
      const c = {};

      Object.defineProperty(a, 'key', {
        configurable: false,
        enumerable: false,
        value: { value: 'bar' },
        writable: false,
      });
      Object.defineProperty(b, 'key', {
        configurable: false,
        enumerable: false,
        value: { value: 'bar' },
        writable: false,
      });
      Object.defineProperty(c, 'key', {
        configurable: false,
        enumerable: false,
        value: { value: 'baz' },
        writable: false,
      });

      expect(strictDeepEqual(a, b)).toBe(true);
      expect(strictDeepEqual(a, c)).toBe(false);
      expect(strictDeepEqual(b, c)).toBe(false);
    });

    test('should not be equal if property values are same but descriptors differ', () => {
      const a = { value: 'bar' };
      const b = {};
      const c = {};

      Object.defineProperty(b, 'key', {
        configurable: false,
        enumerable: false,
        value: { value: 'bar' },
        writable: false,
      });
      Object.defineProperty(c, 'key', {
        value: { value: 'bar' },
      });

      expect(strictDeepEqual(a, b)).toBe(false);
      expect(strictDeepEqual(a, c)).toBe(false);
      expect(strictDeepEqual(b, c)).toBe(true);
    });

    type WithCustomProperty<Type> = Type & {
      key: { value: string };
    };

    test('handles keys on arrays', () => {
      type CustomArray = WithCustomProperty<string[]>;

      const a = ['foo', 'bar'] as CustomArray;
      const b = ['foo', 'bar'] as CustomArray;
      const c = ['foo', 'bar'] as CustomArray;

      a.key = { value: 'baz' };
      b.key = { value: 'baz' };
      c.key = { value: 'quz' };

      expect(strictDeepEqual(a, b)).toBe(true);
      expect(strictDeepEqual(a, c)).toBe(false);
      expect(strictDeepEqual(b, c)).toBe(false);
    });

    test('handles keys on maps', () => {
      type CustomMap = WithCustomProperty<Map<string, string>>;

      const a = new Map([['foo', 'bar']]) as CustomMap;
      const b = new Map([['foo', 'bar']]) as CustomMap;
      const c = new Map([['foo', 'bar']]) as CustomMap;

      a.key = { value: 'baz' };
      b.key = { value: 'baz' };
      c.key = { value: 'quz' };

      expect(strictDeepEqual(a, b)).toBe(true);
      expect(strictDeepEqual(a, c)).toBe(false);
      expect(strictDeepEqual(b, c)).toBe(false);
    });

    test('handles keys on sets', () => {
      type CustomSet = WithCustomProperty<Set<string>>;

      const a = new Set(['foo', 'bar']) as CustomSet;
      const b = new Set(['foo', 'bar']) as CustomSet;
      const c = new Set(['foo', 'bar']) as CustomSet;

      a.key = { value: 'baz' };
      b.key = { value: 'baz' };
      c.key = { value: 'quz' };

      expect(strictDeepEqual(a, b)).toBe(true);
      expect(strictDeepEqual(a, c)).toBe(false);
      expect(strictDeepEqual(b, c)).toBe(false);
    });
  });
});

describe('correctness fixes', () => {
  describe('Date own properties', () => {
    test('compares own metadata in strict mode while retaining timestamp comparison', () => {
      const first = Object.assign(new Date(0), { metadata: { value: 1 } });
      const equal = Object.assign(new Date(0), { metadata: { value: 1 } });
      const different = Object.assign(new Date(0), { metadata: { value: 2 } });
      const later = Object.assign(new Date(1), { metadata: { value: 1 } });

      expect(deepEqual(first, different)).toBe(true);
      expect(strictDeepEqual(first, equal)).toBe(true);
      expect(strictDeepEqual(first, different)).toBe(false);
      expect(strictDeepEqual(first, later)).toBe(false);
    });

    test('compares symbol, non-enumerable and descriptor differences in strict mode', () => {
      const symbol = Symbol('metadata');
      const withSymbol = (value: number) => Object.assign(new Date(0), { [symbol]: value });
      const withHidden = (value: number) => Object.defineProperty(new Date(0), 'metadata', { value });
      const withDescriptor = (writable: boolean) =>
        Object.defineProperty(new Date(0), 'metadata', { value: 1, writable });

      expect(strictDeepEqual(withSymbol(1), withSymbol(2))).toBe(false);
      expect(strictDeepEqual(withHidden(1), withHidden(2))).toBe(false);
      expect(strictDeepEqual(withDescriptor(true), withDescriptor(false))).toBe(false);
    });

    test('uses reference equality for metadata in shallow strict modes', () => {
      const metadata = { value: 1 };
      const first = Object.assign(new Date(0), { metadata });
      const shared = Object.assign(new Date(0), { metadata });
      const separate = Object.assign(new Date(0), { metadata: { value: 1 } });

      for (const equal of [strictShallowEqual, strictCircularShallowEqual]) {
        expect(equal(first, shared)).toBe(true);
        expect(equal(first, separate)).toBe(false);
      }
    });

    test('handles circular Date metadata in strict circular mode', () => {
      type CircularDate = Date & { metadata: { value: number }; self?: CircularDate };
      const createDate = (value: number): CircularDate => {
        const date: CircularDate = Object.assign(new Date(0), { metadata: { value } });
        date.self = date;
        return date;
      };

      expect(strictCircularDeepEqual(createDate(1), createDate(1))).toBe(true);
      expect(strictCircularDeepEqual(createDate(1), createDate(2))).toBe(false);
    });

    test('preserves an explicitly configured Date comparator in strict mode', () => {
      const equal = createCustomEqual({
        strict: true,
        createCustomConfig: () => ({ areDatesEqual: () => true }),
      });

      expect(equal(new Date(0), new Date(1))).toBe(true);
    });
  });

  describe('URL', () => {
    test('compares the query string', () => {
      expect(deepEqual(new URL('https://foo.com/?a=1'), new URL('https://foo.com/?a=2'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a=1'), new URL('https://foo.com/?a=1'))).toBe(true);
      expect(deepEqual(new URL('https://foo.com/'), new URL('https://foo.com/?a=1'))).toBe(false);
    });

    test('compares every other component', () => {
      const base = new URL('https://user:pass@foo.com:4000/bar?a=1#baz');

      expect(deepEqual(base, new URL('https://user:pass@foo.com:4000/bar?a=1#baz'))).toBe(true);
      expect(deepEqual(base, new URL('https://user:nope@foo.com:4000/bar?a=1#baz'))).toBe(false);
      expect(deepEqual(base, new URL('https://user:pass@foo.com:4001/bar?a=1#baz'))).toBe(false);
      expect(deepEqual(base, new URL('https://user:pass@foo.com:4000/oof?a=1#baz'))).toBe(false);
      expect(deepEqual(base, new URL('https://user:pass@foo.com:4000/bar?a=1#zab'))).toBe(false);
    });

    test('respects parser normalization', () => {
      expect(deepEqual(new URL('https://foo.com'), new URL('https://foo.com/'))).toBe(true);
    });

    test('keeps percent-encoded separators distinct from real ones', () => {
      // Comparison relies on the serializer encoding `&` and `=` wherever they appear inside a
      // name or a value, so that the query can be split back into exactly its pairs.
      expect(deepEqual(new URL('https://foo.com/?a=x%26y'), new URL('https://foo.com/?a=x%26y'))).toBe(true);
      expect(deepEqual(new URL('https://foo.com/?a=x%26y'), new URL('https://foo.com/?a=x&y='))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a%3Db=1'), new URL('https://foo.com/?a%3Db=1'))).toBe(true);
      expect(deepEqual(new URL('https://foo.com/?a%3Db=1'), new URL('https://foo.com/?a=b%3D1'))).toBe(false);
    });

    test('does not treat query parameter order as significant', () => {
      expect(deepEqual(new URL('https://foo.com/?a=1&b=2'), new URL('https://foo.com/?b=2&a=1'))).toBe(true);
      expect(deepEqual(new URL('https://foo.com/?a=1&a=2'), new URL('https://foo.com/?a=2&a=1'))).toBe(true);
      // Repeated keys are counted, so this compares multisets rather than sets.
      expect(deepEqual(new URL('https://foo.com/?a=1&a=2'), new URL('https://foo.com/?a=1&a=1'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a=b'), new URL('https://foo.com/?b=a'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a=1&b=2'), new URL('https://foo.com/?b=2&a=3'))).toBe(false);

      // Reordering the query must not mask a difference elsewhere in the URL.
      expect(deepEqual(new URL('https://foo.com/x?a=1&b=2'), new URL('https://foo.com/y?b=2&a=1'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a=1&b=2#x'), new URL('https://foo.com/?b=2&a=1#y'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com:1/?a=1&b=2'), new URL('https://foo.com:2/?b=2&a=1'))).toBe(false);
    });

    test('compares an empty query or fragment with a missing one', () => {
      // `search` and `hash` are both `''` here, but the serializations differ.
      expect(deepEqual(new URL('https://foo.com/?'), new URL('https://foo.com/'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/#'), new URL('https://foo.com/'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a=1#'), new URL('https://foo.com/?a=1'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a=1&b=2#'), new URL('https://foo.com/?b=2&a=1'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?#'), new URL('https://foo.com/?#'))).toBe(true);
    });

    test('compares the query as serialized rather than as decoded params', () => {
      // These parse to the same params, but they are different URLs.
      expect(deepEqual(new URL('https://foo.com/?a=%41'), new URL('https://foo.com/?a=A'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a=x+y'), new URL('https://foo.com/?a=x%20y'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a'), new URL('https://foo.com/?a='))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a=1&'), new URL('https://foo.com/?a=1'))).toBe(false);
      // Reordering still applies to the pairs as written.
      expect(deepEqual(new URL('https://foo.com/?a&b=x+y'), new URL('https://foo.com/?b=x+y&a'))).toBe(true);
    });

    test('counts empty pairs like any other pair', () => {
      // An empty pair is part of the query as written, so adding or removing one is a difference...
      expect(deepEqual(new URL('https://foo.com/?a=1&'), new URL('https://foo.com/?a=1'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a=1&&b=2'), new URL('https://foo.com/?a=1&b=2'))).toBe(false);
      expect(deepEqual(new URL('https://foo.com/?a=1&&b=2'), new URL('https://foo.com/?a=1&b=2&&'))).toBe(false);
      // ...but moving one is only a reordering.
      expect(deepEqual(new URL('https://foo.com/?a=1&&b=2'), new URL('https://foo.com/?a=1&b=2&'))).toBe(true);
      expect(deepEqual(new URL('https://foo.com/?&a=1'), new URL('https://foo.com/?a=1&'))).toBe(true);
    });

    test('has equal search params whenever the URLs are equal', () => {
      const pairs: Array<[string, string]> = [
        ['https://foo.com/?a=1&b=2', 'https://foo.com/?b=2&a=1'],
        ['https://foo.com/?a=1&&b=2', 'https://foo.com/?a=1&b=2&'],
        ['https://foo.com/?a&b=x+y', 'https://foo.com/?b=x+y&a'],
      ];

      for (const [a, b] of pairs) {
        const urlA = new URL(a);
        const urlB = new URL(b);

        expect(deepEqual(urlA, urlB)).toBe(true);
        expect(deepEqual(urlA.searchParams, urlB.searchParams)).toBe(true);
      }
    });
  });

  describe('URLSearchParams', () => {
    test('compares the params', () => {
      expect(deepEqual(new URLSearchParams('a=1'), new URLSearchParams('a=1'))).toBe(true);
      expect(deepEqual(new URLSearchParams(), new URLSearchParams(''))).toBe(true);
      expect(deepEqual(new URLSearchParams({ a: '1', b: '2' }), new URLSearchParams('a=1&b=2'))).toBe(true);
      expect(deepEqual(new URLSearchParams('a=1'), new URLSearchParams('a=2'))).toBe(false);
      expect(deepEqual(new URLSearchParams('a=1'), new URLSearchParams('a=1&b=2'))).toBe(false);
      expect(deepEqual(new URLSearchParams('a=1'), new URLSearchParams())).toBe(false);
    });

    test('does not treat param order as significant', () => {
      expect(deepEqual(new URLSearchParams('a=1&b=2'), new URLSearchParams('b=2&a=1'))).toBe(true);
      // Repeated keys are counted, so this compares multisets rather than sets.
      expect(deepEqual(new URLSearchParams('a=1&a=2'), new URLSearchParams('a=2&a=1'))).toBe(true);
      expect(deepEqual(new URLSearchParams('a=1&a=2'), new URLSearchParams('a=1&a=1'))).toBe(false);
    });

    test('compares the decoded pairs, which is all the params keep of how a query was written', () => {
      // The URLs these come from are not equal, but the params hold the same pairs.
      expect(deepEqual(new URLSearchParams('a=%41'), new URLSearchParams('a=A'))).toBe(true);
      expect(deepEqual(new URLSearchParams('a=x+y'), new URLSearchParams('a=x%20y'))).toBe(true);
      expect(deepEqual(new URLSearchParams('a'), new URLSearchParams('a='))).toBe(true);
      expect(deepEqual(new URLSearchParams('a=1&'), new URLSearchParams('a=1'))).toBe(true);
      expect(
        deepEqual(new URL('https://foo.com/?a=%41').searchParams, new URL('https://foo.com/?a=A').searchParams),
      ).toBe(true);
    });

    test('compares nested params in every mode', () => {
      const a = { query: new URLSearchParams('a=1&b=2') };
      const b = { query: new URLSearchParams('b=2&a=1') };
      const c = { query: new URLSearchParams('a=1&b=3') };

      for (const equal of [deepEqual, circularDeepEqual, strictDeepEqual, strictCircularDeepEqual]) {
        expect(equal(a, b)).toBe(true);
        expect(equal(a, c)).toBe(false);
      }
    });

    test('is not equal to a URL or a plain object', () => {
      expect(deepEqual(new URLSearchParams('a=1'), new URL('https://foo.com/?a=1'))).toBe(false);
      expect(deepEqual(new URLSearchParams('a=1'), { a: '1' })).toBe(false);
    });

    test('can be overridden with a custom config', () => {
      const equal = createCustomEqual({
        createCustomConfig: () => ({ areUrlSearchParamsEqual: (a, b) => a.get('id') === b.get('id') }),
      });

      expect(equal(new URLSearchParams('id=1&x=1'), new URLSearchParams('id=1&x=2'))).toBe(true);
      expect(equal(new URLSearchParams('id=1'), new URLSearchParams('id=2'))).toBe(false);
    });
  });

  describe('Error', () => {
    test('compares AggregateError contents', () => {
      const [a, b, c] = [[{ code: 'A' }], [{ code: 'A' }], [{ code: 'B' }]].map(
        (errors) => new AggregateError(errors, 'failure'),
      );

      expect(a!.stack).toBe(b!.stack);
      expect(deepEqual(a, b)).toBe(true);
      expect(deepEqual(a, c)).toBe(false);
      expect(shallowEqual(a, b)).toBe(false);
      expect(strictDeepEqual(a, b)).toBe(true);
      expect(strictDeepEqual(a, c)).toBe(false);
    });

    test('compares circular AggregateError contents', () => {
      const [a, b] = [0, 1].map(() => new AggregateError([], 'failure'));
      a!.errors.push(a);
      b!.errors.push(b);

      expect(circularDeepEqual(a, b)).toBe(true);
      expect(strictCircularDeepEqual(a, b)).toBe(true);
      b!.errors.push('different');
      expect(circularDeepEqual(a, b)).toBe(false);
    });

    function createError<Value>(message: string, property?: Value) {
      const error = new Error(message) as Error & { property?: Value };

      // Stacks are location-dependent, so they are normalized to isolate what is being tested.
      error.stack = 'STACK';

      if (arguments.length > 1) {
        error.property = property;
      }

      return error;
    }

    test('compares own enumerable properties', () => {
      expect(deepEqual(createError('boom', 404), createError('boom', 404))).toBe(true);
      expect(deepEqual(createError('boom', 404), createError('boom', 500))).toBe(false);
      expect(deepEqual(createError('boom', 404), createError('boom'))).toBe(false);
    });

    test('compares own enumerable properties deeply', () => {
      expect(deepEqual(createError('boom', { code: 'E' }), createError('boom', { code: 'E' }))).toBe(true);
      expect(deepEqual(createError('boom', { code: 'E' }), createError('boom', { code: 'F' }))).toBe(false);
    });

    test('compares properties of subclasses', () => {
      class HttpError extends Error {
        status: number;

        constructor(message: string, status: number) {
          super(message);

          this.stack = 'STACK';
          this.status = status;
        }
      }

      expect(deepEqual(new HttpError('boom', 404), new HttpError('boom', 404))).toBe(true);
      expect(deepEqual(new HttpError('boom', 404), new HttpError('boom', 500))).toBe(false);
    });

    test('compares `cause` by value rather than by reference', () => {
      const a = new Error('boom', { cause: { code: 'E' } });
      const b = new Error('boom', { cause: { code: 'E' } });
      const c = new Error('boom', { cause: { code: 'F' } });

      a.stack = b.stack = c.stack = 'STACK';

      expect(deepEqual(a, b)).toBe(true);
      expect(deepEqual(a, c)).toBe(false);
    });

    test('handles self-referential errors when circular', () => {
      function createSelfReferential() {
        const error = new Error('boom') as Error & { self?: unknown };

        error.stack = 'STACK';
        error.cause = error;
        error.self = error;

        return error;
      }

      expect(circularDeepEqual(createSelfReferential(), createSelfReferential())).toBe(true);
      expect(strictCircularDeepEqual(createSelfReferential(), createSelfReferential())).toBe(true);
    });

    test('compares own enumerable properties in strict mode', () => {
      expect(strictDeepEqual(createError('boom', 404), createError('boom', 404))).toBe(true);
      expect(strictDeepEqual(createError('boom', 404), createError('boom', 500))).toBe(false);
    });

    test('compares symbol, non-enumerable and descriptor differences in strict mode only', () => {
      const symbol = Symbol('tag');
      const withSymbol = (value: string) => Object.assign(createError('boom'), { [symbol]: value });
      const withHidden = (value: string) =>
        Object.defineProperty(createError('boom'), 'hidden', { configurable: true, enumerable: false, value });

      expect(deepEqual(withSymbol('a'), withSymbol('b'))).toBe(true);
      expect(strictDeepEqual(withSymbol('a'), withSymbol('b'))).toBe(false);

      expect(deepEqual(withHidden('a'), withHidden('b'))).toBe(true);
      expect(strictDeepEqual(withHidden('a'), withHidden('b'))).toBe(false);

      const withDescriptor = (enumerable: boolean) =>
        Object.defineProperty(createError('boom'), 'code', { configurable: true, enumerable, value: 'X' });

      expect(strictDeepEqual(withDescriptor(true), withDescriptor(false))).toBe(false);
    });

    test('compares `cause` by value regardless of whether it was assigned or constructed', () => {
      const assigned = createError('boom');
      const constructed = new Error('boom', { cause: { code: 'E' } });
      const different = new Error('boom', { cause: { code: 'F' } });

      assigned.cause = { code: 'E' };
      constructed.stack = different.stack = 'STACK';

      expect(deepEqual(assigned, constructed)).toBe(true);
      expect(deepEqual(constructed, assigned)).toBe(true);
      expect(deepEqual(assigned, different)).toBe(false);
      expect(deepEqual(different, assigned)).toBe(false);

      // The descriptors differ, which strict mode considers.
      expect(strictDeepEqual(assigned, constructed)).toBe(false);
    });

    test('treats an own `cause` of `undefined` as equal to a missing `cause`', () => {
      const withUndefined = new Error('boom', { cause: undefined });

      withUndefined.stack = 'STACK';

      expect(deepEqual(withUndefined, createError('boom'))).toBe(true);
      expect(deepEqual(createError('boom'), withUndefined)).toBe(true);
    });

    test('compares enumerable `errors` on non-aggregate errors', () => {
      const withErrors = (errors: string[]) => Object.assign(createError('boom'), { errors });

      expect(deepEqual(withErrors(['a']), withErrors(['a']))).toBe(true);
      expect(deepEqual(withErrors(['a']), withErrors(['b']))).toBe(false);
      expect(deepEqual(withErrors(['a']), createError('boom'))).toBe(false);
      expect(deepEqual(createError('boom'), withErrors(['a']))).toBe(false);
    });

    test('detects enumerable properties present on only one side', () => {
      expect(deepEqual(createError('boom', 404), createError('boom'))).toBe(false);
      expect(deepEqual(createError('boom'), createError('boom', 404))).toBe(false);
    });

    test('does not let a non-enumerable property stand in for an enumerable one', () => {
      const enumerable = createError('boom', 404);
      const hidden = Object.assign(
        Object.defineProperty(createError('boom'), 'property', { configurable: true, enumerable: false, value: 404 }),
        { other: true },
      );

      expect(deepEqual(enumerable, hidden)).toBe(false);
      expect(deepEqual(hidden, enumerable)).toBe(false);

      const assigned = createError('boom');
      const constructed = Object.assign(new Error('boom', { cause: { code: 'E' } }), { other: true });

      assigned.cause = { code: 'E' };
      constructed.stack = 'STACK';

      expect(deepEqual(assigned, constructed)).toBe(false);
      expect(deepEqual(constructed, assigned)).toBe(false);
    });

    describe('compares nested `cause` and `errors` once per level', () => {
      const DEPTH = 12;

      function createChain(wrap: (error: Error) => Error) {
        let error = createError('leaf');

        for (let index = 0; index < DEPTH; ++index) {
          error = wrap(error);
          error.stack = 'STACK';
        }

        return error;
      }

      const chains = {
        'assigned `cause`': (cause: Error) => Object.assign(new Error('boom'), { cause }),
        'constructed `cause`': (cause: Error) => new Error('boom', { cause }),
        'enumerable `errors`': (error: Error) => Object.assign(new Error('boom'), { errors: [error] }),
        AggregateError: (error: Error) => new AggregateError([error], 'boom'),
      };

      for (const strict of [false, true]) {
        for (const [name, wrap] of Object.entries(chains)) {
          test(`${name}${strict ? ' (strict)' : ''}`, () => {
            let calls = 0;

            const isEqual = createCustomEqual({
              createInternalComparator: (compare) => (a, b, _keyA, _keyB, _parentA, _parentB, state) => {
                ++calls;

                return compare(a, b, state);
              },
              strict,
            });

            expect(isEqual(createChain(wrap), createChain(wrap))).toBe(true);
            // Comparing a value more than once per level grows with `2 ** DEPTH` (4096).
            expect(calls).toBeLessThan(DEPTH * 10);
          });
        }
      }
    });
  });

  describe('object enumerability', () => {
    const withHidden = <Value extends object>(object: Value, property: string, value: unknown) =>
      Object.defineProperty(object, property, { configurable: true, enumerable: false, value });

    test.each(['_owner', '__o', '__v'])('ignores the value of %s without skipping the key check', (key) => {
      const element = { $$typeof: Symbol.for('react.element'), type: 'div' };
      const a = { ...element, [key]: 1 };
      const b = { ...element, ref: null };

      expect(deepEqual(a, b)).toBe(false);
      expect(deepEqual(b, a)).toBe(false);
      expect(deepEqual(a, withHidden(b, key, 1))).toBe(false);
      expect(deepEqual(a, { [key]: 2, ...element })).toBe(true);
    });

    test('compares objects with the same keys in a different order', () => {
      expect(deepEqual({ a: 1, b: 2, c: 3 }, { c: 3, b: 2, a: 1 })).toBe(true);
      expect(deepEqual({ a: 1, b: 2, c: 3 }, { c: 3, b: 2, a: 4 })).toBe(false);
    });

    test('does not let a non-enumerable property stand in for an enumerable one', () => {
      const enumerable = { x: 1 };
      const hidden = withHidden({ y: 2 }, 'x', 1);

      expect(deepEqual(enumerable, hidden)).toBe(false);
      expect(deepEqual(hidden, enumerable)).toBe(false);
    });

    test('does not let a non-enumerable property stand in for an enumerable one when keys are reordered', () => {
      const enumerable = { x: 1, y: 2 };
      const hidden = withHidden({ y: 2, z: 3 }, 'x', 1);

      expect(deepEqual(enumerable, hidden)).toBe(false);
      expect(deepEqual(hidden, enumerable)).toBe(false);
    });
  });

  describe('arguments', () => {
    // Functions in a module are in strict mode, so `callee` on their `arguments` throws when read.
    function getArguments(..._values: unknown[]) {
      // eslint-disable-next-line prefer-rest-params
      return arguments;
    }

    test.each([
      { name: 'strictDeepEqual', equal: strictDeepEqual },
      { name: 'strictCircularDeepEqual', equal: strictCircularDeepEqual },
    ])('compares the `arguments` of strict mode functions with $name', ({ equal }) => {
      expect(equal(getArguments(1, 'a'), getArguments(1, 'a'))).toBe(true);
      expect(equal({ args: [getArguments({ a: 1 })] }, { args: [getArguments({ a: 1 })] })).toBe(true);
      expect(equal(getArguments(1, 'a'), getArguments(1, 'b'))).toBe(false);
      expect(equal(getArguments(1, 'a'), getArguments(1))).toBe(false);

      // `new Function` bodies are sloppy mode unless they opt in to strict mode.
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const strictArguments = new Function("'use strict'; return arguments;") as (...values: unknown[]) => unknown;
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const sloppyArguments = new Function('return arguments;') as (...values: unknown[]) => unknown;
      const [strict, otherStrict, sloppy, otherSloppy] = [
        strictArguments(1),
        strictArguments(1),
        sloppyArguments(1),
        sloppyArguments(1),
      ];

      expect(equal(strict, otherStrict)).toBe(true);
      // A sloppy mode `callee` is the function that was called, rather than an accessor.
      expect(equal(sloppy, otherSloppy)).toBe(true);
      expect(equal(strict, sloppy)).toBe(false);
      expect(equal(sloppy, strict)).toBe(false);
      // Other `callee` properties are still compared by value.
      expect(equal({ callee: { a: 1 } }, { callee: { a: 1 } })).toBe(true);
      expect(equal({ callee: { a: 1 } }, { callee: { a: 2 } })).toBe(false);
    });

    test('compares the `arguments` of strict mode functions with strictShallowEqual', () => {
      expect(strictShallowEqual(getArguments(1, 'a'), getArguments(1, 'a'))).toBe(true);
      expect(strictShallowEqual(getArguments(1, 'a'), getArguments(1, 'b'))).toBe(false);
    });
  });

  describe('own `constructor` key', () => {
    const create = (id: string) => ({ constructor: { id }, position: 1 });

    const deepComparators = { circularDeepEqual, deepEqual, strictCircularDeepEqual, strictDeepEqual };

    test.each(Object.entries(deepComparators))('%s compares the key by value', (_name, equal) => {
      expect(equal(create('a'), create('a'))).toBe(true);
      expect(equal([create('a')], [create('a')])).toBe(true);
      expect(equal(new Set([create('a')]), new Set([create('a')]))).toBe(true);
      expect(equal({ constructor: ['a'] }, { constructor: ['a'] })).toBe(true);
      expect(equal({ constructor: NaN }, { constructor: NaN })).toBe(true);

      expect(equal(create('a'), create('b'))).toBe(false);
      expect(equal(create('a'), { ...create('a'), position: 2 })).toBe(false);
      expect(equal(create('a'), { position: 1 })).toBe(false);
      expect(equal({ position: 1 }, create('a'))).toBe(false);
    });

    test.each(Object.entries(deepComparators))('%s still requires the same type', (_name, equal) => {
      class A {
        position = 1;

        constructor(id: string) {
          this.constructor = { id } as unknown as typeof A;
        }
      }
      class B extends A {}

      expect(equal(new A('a'), new A('a'))).toBe(true);
      expect(equal(new A('a'), new A('b'))).toBe(false);
      expect(equal(new A('a'), new B('a'))).toBe(false);
      expect(equal(new B('a'), new A('a'))).toBe(false);
      expect(equal(new A('a'), create('a'))).toBe(false);
      expect(equal(create('a'), new A('a'))).toBe(false);
    });

    test.each([circularDeepEqual, strictCircularDeepEqual])('supports circular references in the key', (equal) => {
      const createCircular = (value: string) => {
        const object: { constructor: any; value: string } = { constructor: {}, value };

        object.constructor.parent = object;

        return object;
      };

      expect(equal(createCircular('a'), createCircular('a'))).toBe(true);
      expect(equal(createCircular('a'), createCircular('b'))).toBe(false);
    });

    test('compares the key by reference in shallow comparisons', () => {
      const { constructor } = create('a');

      expect(shallowEqual({ constructor }, { constructor })).toBe(true);
      expect(shallowEqual(create('a'), create('a'))).toBe(false);
    });
  });

  describe('primitive wrappers', () => {
    test('compares boxed `BigInt` values', () => {
      expect(deepEqual(Object(BigInt(1)), Object(BigInt(1)))).toBe(true);
      expect(deepEqual(Object(BigInt(1)), Object(BigInt(2)))).toBe(false);
    });

    test('compares boxed `BigInt` values at any depth', () => {
      // `typeof Object(1n)` is `object`, so these reach the tag-based comparison rather than the
      // `bigint` branch that handles the primitive, and they do so at every level of nesting.
      const nested = (value: bigint) => ({ a: { b: [Object(value)] } });

      expect(deepEqual(nested(BigInt(1)), nested(BigInt(1)))).toBe(true);
      expect(deepEqual(nested(BigInt(1)), nested(BigInt(2)))).toBe(false);
      expect(deepEqual(new Map([['k', Object(BigInt(1))]]), new Map([['k', Object(BigInt(1))]]))).toBe(true);
      expect(deepEqual(new Map([['k', Object(BigInt(1))]]), new Map([['k', Object(BigInt(2))]]))).toBe(false);
      expect(deepEqual(new Set([Object(BigInt(1))]), new Set([Object(BigInt(1))]))).toBe(true);
      expect(deepEqual(new Set([Object(BigInt(1))]), new Set([Object(BigInt(2))]))).toBe(false);
    });

    test('keeps primitive and boxed `BigInt` distinct', () => {
      // The primitive is handled by the `bigint` branch, the wrapper by the tag comparison, and
      // the two are never equal to one another because their `typeof` differs.
      expect(deepEqual(BigInt(1), BigInt(1))).toBe(true);
      expect(deepEqual(BigInt(1), BigInt(2))).toBe(false);
      expect(deepEqual(BigInt(1), Object(BigInt(1)))).toBe(false);
      expect(deepEqual(Object(BigInt(1)), BigInt(1))).toBe(false);
    });

    test.each([
      { name: 'deepEqual', equal: deepEqual },
      { name: 'strictDeepEqual', equal: strictDeepEqual },
      { name: 'circularDeepEqual', equal: circularDeepEqual },
      { name: 'strictCircularDeepEqual', equal: strictCircularDeepEqual },
    ])('compares boxed `Symbol` values with $name', ({ equal }) => {
      const symbol = Symbol('a');

      expect(equal(Object(symbol), Object(symbol))).toBe(true);
      expect(equal({ a: [Object(symbol)] }, { a: [Object(symbol)] })).toBe(true);
      expect(equal(new Set([Object(symbol)]), new Set([Object(symbol)]))).toBe(true);
      // Symbols are unique, so wrappers of different symbols are not equal, even with the same description.
      expect(equal(Object(symbol), Object(Symbol('a')))).toBe(false);
      expect(equal(Object(Symbol.for('a')), Object(Symbol.for('b')))).toBe(false);
      expect(equal(symbol, Object(symbol))).toBe(false);
      expect(equal(Object(symbol), symbol)).toBe(false);
    });
  });

  describe('TypedArray', () => {
    test('treats `NaN` as equal to itself, matching all other numeric comparisons', () => {
      expect(deepEqual(new Float64Array([NaN, 1]), new Float64Array([NaN, 1]))).toBe(true);
      expect(deepEqual(new Float32Array([NaN]), new Float32Array([NaN]))).toBe(true);
      expect(deepEqual({ value: NaN }, { value: NaN })).toBe(true);
    });

    test('still reports `NaN` as unequal to a number', () => {
      expect(deepEqual(new Float64Array([NaN]), new Float64Array([1]))).toBe(false);
      expect(deepEqual(new Float64Array([1]), new Float64Array([NaN]))).toBe(false);
    });

    test('treats `-0` and `0` as equal, matching SameValueZero', () => {
      expect(deepEqual(new Float64Array([-0]), new Float64Array([0]))).toBe(true);
    });

    test('compares elements wherever the views start in their buffers', () => {
      // Small Node.js `Buffer`s are slices of one shared pool, so each starts at a different offset.
      const a = Buffer.from('abc');
      const b = Buffer.from('abc');

      expect(a.byteOffset).not.toBe(b.byteOffset);
      expect(deepEqual(a, b)).toBe(true);
      expect(strictDeepEqual(a, b)).toBe(true);
      expect(deepEqual({ data: a }, { data: b })).toBe(true);
      expect(deepEqual(a, Buffer.from('abd'))).toBe(false);

      const buffer = new ArrayBuffer(8);

      new Uint8Array(buffer).set([1, 2], 4);

      expect(deepEqual(new DataView(buffer, 4, 2), new DataView(new Uint8Array([1, 2]).buffer))).toBe(true);
      expect(deepEqual(new DataView(buffer, 4, 2), new DataView(new Uint8Array([1, 3]).buffer))).toBe(false);
    });

    describe('strict', () => {
      const withHidden = <Value extends object>(object: Value, property: string, value: unknown) =>
        Object.defineProperty(object, property, { configurable: true, enumerable: false, value, writable: true });

      test.each([
        { name: 'strictDeepEqual', equal: strictDeepEqual },
        { name: 'strictCircularDeepEqual', equal: strictCircularDeepEqual },
      ])('compares own properties after the elements with $name', ({ equal }) => {
        const symbol = Symbol('tag');
        const withMeta = (meta: string) => Object.assign(new Uint8Array([1, 2]), { meta });
        const withSymbol = (value: number) => Object.assign(new Uint8Array([1, 2]), { [symbol]: value });

        expect(equal(withMeta('a'), withMeta('a'))).toBe(true);
        expect(equal(withMeta('a'), withMeta('b'))).toBe(false);
        expect(equal(withMeta('a'), new Uint8Array([1, 2]))).toBe(false);
        expect(equal(new Uint8Array([1, 2]), withMeta('a'))).toBe(false);
        expect(equal(Object.assign(new Uint8Array([1]), { x: 1 }), Object.assign(new Uint8Array([1]), { y: 1 }))).toBe(
          false,
        );

        expect(equal(withSymbol(1), withSymbol(1))).toBe(true);
        expect(equal(withSymbol(1), withSymbol(2))).toBe(false);

        expect(equal(withMeta('a'), withHidden(new Uint8Array([1, 2]), 'meta', 'a'))).toBe(false);
      });

      test('compares elements but not offsets as in loose mode', () => {
        const buffer = new ArrayBuffer(32);

        new Float64Array(buffer).set([9, 1, 2, 9]);

        expect(strictDeepEqual(new Float64Array([1, 2, 3]), new Float64Array([1, 2, 4]))).toBe(false);
        expect(strictDeepEqual(new Float64Array([1, 2]), new Float64Array([1, 2, 3]))).toBe(false);
        expect(strictDeepEqual(new Float64Array([NaN]), new Float64Array([NaN]))).toBe(true);
        expect(strictDeepEqual(new Float64Array([-0]), new Float64Array([0]))).toBe(true);
        expect(strictDeepEqual(new Float64Array(buffer, 8, 2), new Float64Array([1, 2]))).toBe(true);
        expect(strictDeepEqual(new Float64Array(buffer, 8, 2), new Float64Array([1, 3]))).toBe(false);
      });

      test('does not compare elements again as own properties', () => {
        let calls = 0;

        const isEqual = createCustomEqual({
          createInternalComparator: (compare) => (a, b, _keyA, _keyB, _parentA, _parentB, state) => {
            ++calls;

            return compare(a, b, state);
          },
          strict: true,
        });

        expect(isEqual(new Uint8Array(100).fill(7), new Uint8Array(100).fill(7))).toBe(true);
        expect(calls).toBe(0);

        expect(
          isEqual(
            Object.assign(new Uint8Array(100).fill(7), { meta: 'a' }),
            Object.assign(new Uint8Array(100).fill(7), { meta: 'a' }),
          ),
        ).toBe(true);
        expect(calls).toBe(1);
      });

      test('handles circular own properties in strict circular mode', () => {
        type CircularArray = Uint8Array & { meta: number; self?: CircularArray };
        const createArray = (meta: number): CircularArray => {
          const array: CircularArray = Object.assign(new Uint8Array([1, 2]), { meta });
          array.self = array;
          return array;
        };
        const createPair = (meta: number) => {
          const first: Float64Array & { peer?: unknown } = new Float64Array([1]);
          first.peer = Object.assign(new Int8Array([1]), { peer: first, meta });
          return first;
        };

        expect(strictCircularDeepEqual(createArray(1), createArray(1))).toBe(true);
        expect(strictCircularDeepEqual(createArray(1), createArray(2))).toBe(false);
        expect(strictCircularDeepEqual(createPair(1), createPair(1))).toBe(true);
        expect(strictCircularDeepEqual(createPair(1), createPair(2))).toBe(false);
      });

      test('distinguishes circular own property shapes in strict circular mode', () => {
        type LinkedArray = Uint8Array & { next?: LinkedArray };
        const createSelfCycle = (): LinkedArray => {
          const array: LinkedArray = new Uint8Array([1]);
          array.next = array;
          return array;
        };
        const createTwoHopCycle = (): LinkedArray => {
          const first: LinkedArray = new Uint8Array([1]);
          const second: LinkedArray = new Uint8Array([1]);
          first.next = second;
          second.next = first;
          return first;
        };

        expect(strictCircularDeepEqual(createTwoHopCycle(), createTwoHopCycle())).toBe(true);
        expect(strictCircularDeepEqual(createSelfCycle(), createTwoHopCycle())).toBe(false);
        expect(strictCircularDeepEqual(createTwoHopCycle(), createSelfCycle())).toBe(false);
      });
    });
  });
});

describe('strict own properties on value types', () => {
  type Factory = () => AnyObject;

  const boxedSymbol = Symbol('value');

  const strictModes = [
    { name: 'strictDeepEqual', equal: strictDeepEqual },
    { name: 'strictCircularDeepEqual', equal: strictCircularDeepEqual },
  ];

  // Each factory creates a new value equal to every other value it creates.
  const factories: Array<{ name: string; create: Factory }> = [
    { name: 'ArrayBuffer', create: () => new Uint8Array([1, 2]).buffer },
    { name: 'BigInt wrapper', create: () => Object(BigInt(1)) as AnyObject },
    { name: 'Boolean wrapper', create: () => new Boolean(true) },
    { name: 'DataView', create: () => new DataView(new Uint8Array([1, 2]).buffer) },
    { name: 'Date', create: () => new Date(0) },
    { name: 'Map', create: () => new Map([['a', 1]]) },
    { name: 'Number wrapper', create: () => new Number(1) },
    { name: 'RegExp', create: () => /a+b/gi },
    { name: 'Set', create: () => new Set([1]) },
    { name: 'String wrapper', create: () => new String('abc') },
    { name: 'Symbol wrapper', create: () => Object(boxedSymbol) as AnyObject },
    { name: 'TypedArray', create: () => new Uint8Array([1, 2]) },
    { name: 'URL', create: () => new URL('https://example.com/path?a=1') },
    { name: 'URLSearchParams', create: () => new URLSearchParams('a=1&b=2') },
  ];

  describe.each(factories)('$name', ({ create }) => {
    const withMeta = (meta: unknown) => Object.assign(create(), { meta });

    test.each(strictModes)('compares own properties with $name', ({ equal }) => {
      const symbol = Symbol('tag');
      const withSymbol = (value: number) => Object.assign(create(), { [symbol]: value });
      const withHidden = (value: unknown) =>
        Object.defineProperty(create(), 'meta', { configurable: true, enumerable: false, value, writable: true });

      expect(equal(create(), create())).toBe(true);
      expect(equal(withMeta({ value: 1 }), withMeta({ value: 1 }))).toBe(true);
      expect(equal(withMeta({ value: 1 }), withMeta({ value: 2 }))).toBe(false);
      expect(equal(withMeta('a'), create())).toBe(false);
      expect(equal(create(), withMeta('a'))).toBe(false);
      expect(equal(Object.assign(create(), { x: 1 }), Object.assign(create(), { y: 1 }))).toBe(false);
      expect(equal(withSymbol(1), withSymbol(1))).toBe(true);
      expect(equal(withSymbol(1), withSymbol(2))).toBe(false);
      expect(equal(withMeta('a'), withHidden('a'))).toBe(false);
      expect(equal(withHidden('a'), withHidden('a'))).toBe(true);
    });

    test.each([
      { name: 'deepEqual', equal: deepEqual },
      { name: 'circularDeepEqual', equal: circularDeepEqual },
    ])('ignores own properties with $name', ({ equal }) => {
      // Loose mode only compares own properties of containers, and is unchanged here.
      if (create() instanceof Map || create() instanceof Set) {
        return;
      }

      expect(equal(withMeta('a'), withMeta('b'))).toBe(true);
    });

    test('handles own properties referencing the value in strict circular mode', () => {
      type Linked = AnyObject & { meta: number; next?: Linked };
      const createSelfCycle = (meta: number): Linked => {
        const value: Linked = Object.assign(create(), { meta });
        value.next = value;
        return value;
      };
      const createTwoHopCycle = (meta: number): Linked => {
        const first: Linked = Object.assign(create(), { meta });
        const second: Linked = Object.assign(create(), { meta });
        first.next = second;
        second.next = first;
        return first;
      };
      const createIndirectCycle = (meta: number) => {
        const value: AnyObject = create();
        value.owner = { meta, value };
        return value;
      };

      expect(strictCircularDeepEqual(createSelfCycle(1), createSelfCycle(1))).toBe(true);
      expect(strictCircularDeepEqual(createSelfCycle(1), createSelfCycle(2))).toBe(false);
      expect(strictCircularDeepEqual(createTwoHopCycle(1), createTwoHopCycle(1))).toBe(true);
      expect(strictCircularDeepEqual(createTwoHopCycle(1), createTwoHopCycle(2))).toBe(false);
      expect(strictCircularDeepEqual(createSelfCycle(1), createTwoHopCycle(1))).toBe(false);
      expect(strictCircularDeepEqual(createTwoHopCycle(1), createSelfCycle(1))).toBe(false);
      expect(strictCircularDeepEqual(createIndirectCycle(1), createIndirectCycle(1))).toBe(true);
      expect(strictCircularDeepEqual(createIndirectCycle(1), createIndirectCycle(2))).toBe(false);
    });

    test('preserves an explicitly configured comparator in strict mode', () => {
      const value = create();
      const key = (
        {
          '[object ArrayBuffer]': 'areArrayBuffersEqual',
          '[object BigInt]': 'arePrimitiveWrappersEqual',
          '[object Boolean]': 'arePrimitiveWrappersEqual',
          '[object DataView]': 'areDataViewsEqual',
          '[object Date]': 'areDatesEqual',
          '[object Map]': 'areMapsEqual',
          '[object Number]': 'arePrimitiveWrappersEqual',
          '[object RegExp]': 'areRegExpsEqual',
          '[object Set]': 'areSetsEqual',
          '[object String]': 'arePrimitiveWrappersEqual',
          '[object Symbol]': 'arePrimitiveWrappersEqual',
          '[object Uint8Array]': 'areTypedArraysEqual',
          '[object URL]': 'areUrlsEqual',
          '[object URLSearchParams]': 'areUrlSearchParamsEqual',
        } as const
      )[Object.prototype.toString.call(value) as '[object Date]'];
      const equal = createCustomEqual({ createCustomConfig: () => ({ [key]: () => true }), strict: true });

      expect(equal(Object.assign(create(), { meta: 1 }), Object.assign(create(), { meta: 2 }))).toBe(true);
    });
  });

  describe('String wrapper', () => {
    test('compares the wrapped value', () => {
      expect(strictDeepEqual(new String('abc'), new String('abd'))).toBe(false);
      expect(strictDeepEqual(new String('abc'), new String('abcd'))).toBe(false);
      expect(strictDeepEqual(new String(''), new String(''))).toBe(true);
    });

    test('does not compare characters again as own properties', () => {
      let calls = 0;

      const isEqual = createCustomEqual({
        createInternalComparator: (compare) => (a, b, _keyA, _keyB, _parentA, _parentB, state) => {
          ++calls;

          return compare(a, b, state);
        },
        strict: true,
      });

      expect(isEqual(new String('x'.repeat(100)), new String('x'.repeat(100)))).toBe(true);
      // Nor `length`, which follows the characters and is implied by them.
      expect(calls).toBe(0);

      expect(
        isEqual(
          Object.assign(new String('x'.repeat(100)), { meta: 'a' }),
          Object.assign(new String('x'.repeat(100)), { meta: 'a' }),
        ),
      ).toBe(true);
      // `length` and `meta`, since there are own properties beyond the intrinsic ones.
      expect(calls).toBe(2);
    });

    test('compares index properties added after the characters', () => {
      const withIndex = (value: string) => Object.assign(new String('ab'), { 5: value });

      expect(strictDeepEqual(withIndex('x'), withIndex('x'))).toBe(true);
      expect(strictDeepEqual(withIndex('x'), withIndex('y'))).toBe(false);
    });

    test('compares characters when `valueOf` is overridden', () => {
      const valueOf = () => 'zzz';
      const withValueOf = (value: string) => Object.assign(new String(value), { valueOf });

      expect(strictDeepEqual(withValueOf('abc'), withValueOf('abc'))).toBe(true);
      expect(strictDeepEqual(withValueOf('abc'), withValueOf('abd'))).toBe(false);

      class Constant extends String {
        override valueOf() {
          return 'zzz';
        }
      }

      expect(strictDeepEqual(new Constant('abc'), new Constant('abc'))).toBe(true);
      expect(strictDeepEqual(new Constant('abc'), new Constant('abd'))).toBe(false);
    });

    test('compares String wrappers from another realm', () => {
      const ForeignString = runInNewContext('String') as StringConstructor;
      const foreign = (value: string) => new ForeignString(value);

      expect(strictDeepEqual(foreign('abc'), foreign('abc'))).toBe(true);
      expect(strictDeepEqual(foreign('abc'), foreign('abd'))).toBe(false);
      expect(
        strictDeepEqual(Object.assign(foreign('abc'), { meta: 1 }), Object.assign(foreign('abc'), { meta: 2 })),
      ).toBe(false);
    });
  });

  describe('RegExp', () => {
    test('compares `lastIndex`, which is an own property', () => {
      const withLastIndex = (lastIndex: number) => Object.assign(/a/g, { lastIndex });

      expect(strictDeepEqual(withLastIndex(1), withLastIndex(1))).toBe(true);
      expect(strictDeepEqual(withLastIndex(0), withLastIndex(1))).toBe(false);
      expect(deepEqual(withLastIndex(0), withLastIndex(1))).toBe(true);
    });

    test('compares `lastIndex` by value when it is not a number', () => {
      const withLastIndex = (lastIndex: unknown) => Object.assign(/a/g, { lastIndex });

      expect(strictDeepEqual(withLastIndex({ value: 1 }), withLastIndex({ value: 1 }))).toBe(true);
      expect(strictDeepEqual(withLastIndex({ value: 1 }), withLastIndex({ value: 2 }))).toBe(false);
    });

    test('compares the descriptor of `lastIndex`', () => {
      expect(strictDeepEqual(Object.freeze(/a/), /a/)).toBe(false);
      expect(strictDeepEqual(Object.freeze(/a/), Object.freeze(/a/))).toBe(true);
    });

    test('compares index properties, which are listed before `lastIndex`', () => {
      const withIndex = (value: string) => Object.assign(/a/, { 0: value });

      expect(strictDeepEqual(withIndex('x'), withIndex('x'))).toBe(true);
      expect(strictDeepEqual(withIndex('x'), withIndex('y'))).toBe(false);
    });
  });

  test('compares own properties without `Reflect`', async () => {
    vi.resetModules();
    vi.stubGlobal('Reflect', undefined);

    try {
      const { strictCircularDeepEqual: equal } = await import('../src/index.js');
      const symbol = Symbol('tag');
      const create = (value: number) => {
        const date: AnyObject = Object.assign(new Date(0), { meta: value, [symbol]: value });
        date.self = date;
        return date;
      };

      expect(equal(create(1), create(1))).toBe(true);
      expect(equal(create(1), create(2))).toBe(false);
      expect(equal(Object.assign(new String('ab'), { meta: 1 }), Object.assign(new String('ab'), { meta: 1 }))).toBe(
        true,
      );
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});

describe.each([
  { name: 'deepEqual', equal: deepEqual },
  { name: 'shallowEqual', equal: shallowEqual },
  { name: 'circularDeepEqual', equal: circularDeepEqual },
  { name: 'circularShallowEqual', equal: circularShallowEqual },
  { name: 'strictDeepEqual', equal: strictDeepEqual },
  { name: 'strictShallowEqual', equal: strictShallowEqual },
  { name: 'strictCircularDeepEqual', equal: strictCircularDeepEqual },
  { name: 'strictCircularShallowEqual', equal: strictCircularShallowEqual },
])('$name floating TypedArrays across realms', ({ equal }) => {
  test.each(
    [Float32Array, Float64Array, ...(typeof Float16Array === 'undefined' ? [] : [Float16Array])].map((Constructor) => ({
      name: Constructor.name,
      Constructor,
    })),
  )('compares $name values consistently within each realm', ({ name, Constructor }) => {
    const localA = new Constructor([NaN, 1]);
    const localB = new Constructor([NaN, 1]);
    const localNumber = new Constructor([2, 1]);
    const [foreignA, foreignB, foreignNumber] = runInNewContext(`[
      new ${name}([NaN, 1]),
      new ${name}([NaN, 1]),
      new ${name}([2, 1]),
    ]`) as [Float64Array, Float64Array, Float64Array];

    expect(equal(localA, localB)).toBe(true);
    expect(equal(foreignA, foreignB)).toBe(true);
    expect(equal(localA, localNumber)).toBe(false);
    expect(equal(localNumber, localA)).toBe(false);
    expect(equal(foreignA, foreignNumber)).toBe(false);
    expect(equal(foreignNumber, foreignA)).toBe(false);

    // Different realms have different constructors, which remain unequal.
    expect(equal(localA, foreignA)).toBe(false);
    expect(equal(foreignA, localA)).toBe(false);
  });

  test('compares floating TypedArray subclasses from another realm', () => {
    const [a, b, number] = runInNewContext(`
      class CustomFloatArray extends Float64Array {}
      [new CustomFloatArray([NaN]), new CustomFloatArray([NaN]), new CustomFloatArray([1])];
    `) as [Float64Array, Float64Array, Float64Array];

    expect(equal(a, b)).toBe(true);
    expect(equal(a, number)).toBe(false);
    expect(equal(number, a)).toBe(false);
  });
});

describe('sameValueEqual', () => {
  Object.keys(primitiveValues).forEach((key) => {
    test(`has ${key} be equal by SameValue`, () => {
      expect(
        sameValueEqual(
          primitiveValues[key as keyof typeof primitiveValues],
          mainValues[key as keyof typeof primitiveValues],
        ),
      ).toBe(true);
    });
  });

  Object.keys(mainValues).forEach((key) => {
    if (!Object.prototype.hasOwnProperty.call(primitiveValues, key)) {
      test(`has ${key} be equal by SameValue`, () => {
        expect(
          sameValueEqual(mainValues[key as keyof typeof mainValues], mainValues[key as keyof typeof mainValues]),
        ).toBe(true);
      });
    }
  });

  Object.keys(alternativeValues).forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(mainValues, key)) {
      test(`has ${key} not be equal by SameValue`, () => {
        expect(
          sameValueEqual(
            alternativeValues[key as keyof typeof alternativeValues],
            mainValues[key as keyof typeof alternativeValues],
          ),
        ).toBe(false);
      });
    }
  });
});

describe('sameValueZeroEqual', () => {
  Object.keys(primitiveValues).forEach((key) => {
    test(`has ${key} be equal by SameValueZero`, () => {
      expect(
        sameValueZeroEqual(
          primitiveValues[key as keyof typeof primitiveValues],
          mainValues[key as keyof typeof primitiveValues],
        ),
      ).toBe(true);
    });
  });

  Object.keys(mainValues).forEach((key) => {
    if (!Object.prototype.hasOwnProperty.call(primitiveValues, key)) {
      test(`has ${key} be equal by SameValueZero`, () => {
        expect(
          sameValueZeroEqual(mainValues[key as keyof typeof mainValues], mainValues[key as keyof typeof mainValues]),
        ).toBe(true);
      });
    }
  });

  Object.keys(alternativeValues).forEach((key) => {
    if (key === 'zero') {
      test(`has ${key} be equal by SameValueZero`, () => {
        expect(
          sameValueZeroEqual(
            alternativeValues[key as keyof typeof alternativeValues],
            mainValues[key as keyof typeof alternativeValues],
          ),
        ).toBe(true);
      });
    } else if (Object.prototype.hasOwnProperty.call(mainValues, key)) {
      test(`has ${key} not be equal by SameValueZero`, () => {
        expect(
          sameValueZeroEqual(
            alternativeValues[key as keyof typeof alternativeValues],
            mainValues[key as keyof typeof alternativeValues],
          ),
        ).toBe(false);
      });
    }
  });
});

describe('strictNullPrototypeComparison', () => {
  interface Attrs {
    aspectRatio: number;
    dynamicContent: boolean;
    self?: object;
  }

  const dictionary = (): Attrs => {
    const attrs: Attrs = { aspectRatio: 16 / 9, dynamicContent: false };

    Object.setPrototypeOf(attrs, null);

    return attrs;
  };

  test('is strict by default', () => {
    const attrs = dictionary();

    expect(deepEqual(attrs, { ...attrs })).toBe(false);
    expect(createCustomEqual()(attrs, { ...attrs })).toBe(false);
    expect(createCustomEqual({ strictNullPrototypeComparison: true })(attrs, { ...attrs })).toBe(false);
  });

  test.each([false, true])('compares dictionaries with plain objects with circular=%s', (circular) => {
    const equal = createCustomEqual({ circular, strictNullPrototypeComparison: false });
    const attrs = dictionary();
    const pairs: Array<[unknown, unknown, boolean]> = [
      [attrs, { ...attrs }, true],
      [{ ...attrs }, attrs, true],
      [{ attrs }, { attrs: { ...attrs } }, true],
      [[attrs], [{ ...attrs }], true],
      [new Map([['attrs', attrs]]), new Map([['attrs', { ...attrs }]]), true],
      [new Set([attrs]), new Set([{ ...attrs }]), true],
      [Object.create(null), {}, true],
      [{}, Object.create(null), true],
      [attrs, { ...attrs, aspectRatio: 2 }, false],
      [attrs, { aspectRatio: attrs.aspectRatio }, false],
      [attrs, { ...attrs, extra: undefined }, false],
    ];

    for (const [a, b, expected] of pairs) {
      expect(equal(a, b)).toBe(expected);
    }
  });

  test('supports mixed-prototype cycles and detects changed values', () => {
    const equal = createCustomEqual({ circular: true, strictNullPrototypeComparison: false });
    const a = dictionary();
    const b = { ...a };

    a.self = a;
    b.self = b;

    expect(equal(a, b)).toBe(true);
    expect(equal(b, a)).toBe(true);

    b.aspectRatio = 2;

    expect(equal(a, b)).toBe(false);
  });

  test('retains descriptor checks in strict mode', () => {
    const equal = createCustomEqual({ strict: true, strictNullPrototypeComparison: false });
    const a = dictionary();
    const b = { ...a };

    expect(equal(a, b)).toBe(true);

    Object.defineProperty(b, 'aspectRatio', { writable: false });

    expect(equal(a, b)).toBe(false);
  });

  test('still compares own constructor properties as data', () => {
    const equal = createCustomEqual({ strictNullPrototypeComparison: false });

    expect(equal(Object.assign(Object.create(null), { constructor: 1 }), { constructor: 1 })).toBe(true);
    expect(equal(Object.assign(Object.create(null), { constructor: 1 }), { constructor: 2 })).toBe(false);

    const attrs = Object.assign(Object.create(null), { constructor: { id: 1 } });

    expect(equal(attrs, { constructor: { id: 1 } })).toBe(true);
    expect(equal({ constructor: { id: 1 } }, attrs)).toBe(true);
    expect(equal(attrs, { constructor: { id: 2 } })).toBe(false);
    expect(equal(attrs, Object.assign(new Date(0), { constructor: { id: 1 } }))).toBe(false);
    expect(deepEqual(attrs, { constructor: { id: 1 } })).toBe(false);
  });

  test('compares with plain objects from another realm', () => {
    const equal = createCustomEqual({ strictNullPrototypeComparison: false });
    const foreign = runInNewContext('({ aspectRatio: 16 / 9, dynamicContent: false })');

    expect(equal(dictionary(), foreign)).toBe(true);
    expect(equal(foreign, dictionary())).toBe(true);
  });

  test('keeps constructor checks for everything else', () => {
    class A {
      value = 1;
    }
    class B {
      value = 1;
    }

    const equal = createCustomEqual({ strictNullPrototypeComparison: false });

    expect(equal(new A(), new B())).toBe(false);
    expect(equal(new A(), { value: 1 })).toBe(false);
    expect(equal({ value: 1 }, new A())).toBe(false);
    expect(equal(new Date(1), {})).toBe(false);
    expect(equal([], {})).toBe(false);
  });

  test('rejects incompatible types for null-prototype objects in either argument order', () => {
    const equal = createCustomEqual({ strictNullPrototypeComparison: false });
    const empty = Object.create(null);
    const others = [[], new Map(), new Set(), new Date(0), /a/, new Uint8Array(0), Promise.resolve(), Math.max];

    for (const other of others) {
      expect(equal(empty, other)).toBe(false);
      expect(equal(other, empty)).toBe(false);
    }
  });

  test('allows custom config to override the setting', () => {
    const attrs = dictionary();
    const loosened = createCustomEqual({
      createCustomConfig: (config) => {
        expect(config.strictNullPrototypeComparison).toBe(true);

        return { strictNullPrototypeComparison: false };
      },
    });
    const tightened = createCustomEqual({
      createCustomConfig: (config) => {
        expect(config.strictNullPrototypeComparison).toBe(false);

        return { strictNullPrototypeComparison: true };
      },
      strictNullPrototypeComparison: false,
    });

    expect(loosened(attrs, { ...attrs })).toBe(true);
    expect(tightened(attrs, { ...attrs })).toBe(false);
  });

  test('uses the configured object comparator', () => {
    const equal = createCustomEqual({
      createCustomConfig: () => ({ areObjectsEqual: (a, b) => a.id === b.id }),
      strictNullPrototypeComparison: false,
    });
    const a = Object.assign(Object.create(null), { id: 1, label: 'before' });

    expect(equal(a, { id: 1, label: 'after' })).toBe(true);
    expect(equal(a, { id: 2, label: 'before' })).toBe(false);
  });
});
