import type { AnyObject, EqualityComparator, PrimitiveWrapper, State, TypedArray } from './internalTypes.js';
import {
  areOwnPropertiesEqualStrict,
  areSortedPairsEqual,
  areStrictPropertiesEqual,
  getStrictProperties,
  getTypedArrayTag,
  isReactProperty,
} from './utils.js';

/**
 * Above this many keys, out-of-position keys are checked with `propertyIsEnumerable` rather than by
 * scanning the other object's keys. Measured in V8: scanning wins up to 50 keys and loses from 100.
 */
const MAX_SCANNED_PROPERTIES = 64;

const { getOwnPropertyDescriptor, keys } = Object;
const { propertyIsEnumerable } = Object.prototype;
const { valueOf: stringValueOf } = String.prototype;
const mapEntries = typeof Map === 'undefined' ? undefined : Map.prototype.entries;
const mapGet = typeof Map === 'undefined' ? undefined : Map.prototype.get;
const mapHas = typeof Map === 'undefined' ? undefined : Map.prototype.has;
const setHas = typeof Set === 'undefined' ? undefined : Set.prototype.has;
const setValues = typeof Set === 'undefined' ? undefined : Set.prototype.values;

/**
 * Native collection lookup agrees with default deep equality for primitives. Functions are left
 * with the object candidates so that this optimization is limited to primitive keys and members.
 */
function isPrimitive(value: unknown): boolean {
  return value === null || (typeof value !== 'object' && typeof value !== 'function');
}

/**
 * Create a strict comparator for types whose own properties are all compared after the value
 * (`ArrayBuffer`, `DataView`, `Date`, `URL`, `URLSearchParams`), from the comparator for the value.
 *
 * @note
 * Each type gets two comparators from this: the standard one (`circular` is `false`), which is also
 * the default handed to `createCustomConfig`, and one that tracks circular references in the own
 * properties (`circular` is `true`), used in its place in strict circular mode when the default has
 * not been replaced. The circular ones must never be handed to `createCustomConfig`: a replacement is
 * wrapped with `createIsCircular`, so if it delegated to one, the pair would already be tracked and
 * the own properties would not be compared.
 */
function createStrictComparatorDefault<Item extends AnyObject>(
  areItemsEqual: EqualityComparator<any>,
  circular: boolean,
) {
  return function (a: Item, b: Item, state: State<any>): boolean {
    return areItemsEqual(a, b, state) && areOwnPropertiesEqualStrict(a, b, state, 0, 0, circular);
  };
}

/**
 * Whether the values passed are equal based on a [SameValue](https://262.ecma-international.org/7.0/#sec-samevalue) basis.
 * Simplified, this maps to if the two values are referentially equal to one another (`a === b`) or both are `NaN`.
 *
 * @note
 * When available in the environment, this is just a re-export of the global
 * [`Object.is`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/is) method.
 */
export const sameValueEqual =
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  Object.is
  || function sameValueEqual(a: any, b: any): boolean {
    return a === b ? a !== 0 || 1 / a === 1 / b : a !== a && b !== b;
  };

/**
 * Whether the values passed are equal based on a [SameValue](https://262.ecma-international.org/7.0/#sec-samevaluezero) basis.
 * Simplified, this maps to if the two values are referentially equal to one another (`a === b`), both are `NaN`, or both
 * are either positive or negative zero.
 */
export function sameValueZeroEqual(a: any, b: any): boolean {
  return a === b || (a !== a && b !== b);
}

/**
 * Whether the values passed are equal based on a
 * [Strict Equality Comparison](https://262.ecma-international.org/7.0/#sec-strict-equality-comparison) basis.
 * Simplified, this maps to if the two values are referentially equal to one another (`a === b`).
 *
 * @note
 * This is mainly available as a convenience function, such as being a default when a function to determine equality between
 * two objects is used.
 */
export function strictEqual(a: any, b: any): boolean {
  return a === b;
}

/**
 * Whether the array buffers are equal in value.
 */
export function areArrayBuffersEqual(a: ArrayBuffer, b: ArrayBuffer): boolean {
  return a.byteLength === b.byteLength && areTypedArraysEqual(new Uint8Array(a), new Uint8Array(b));
}

/**
 * Whether the array buffers are equal in value with strict property checking.
 */
export const areArrayBuffersEqualStrict = createStrictComparatorDefault<ArrayBuffer>(areArrayBuffersEqual, false);

/**
 * Same as `areArrayBuffersEqualStrict`, tracking circular references in its own properties.
 */
export const areArrayBuffersEqualStrictCircular = createStrictComparatorDefault<ArrayBuffer>(
  areArrayBuffersEqual,
  true,
);

/**
 * Whether the arrays are equal in value.
 */
export function areArraysEqual(a: any[], b: any[], state: State<any>) {
  let index = a.length;

  if (b.length !== index) {
    return false;
  }

  while (index-- > 0) {
    if (!state.equals(a[index], b[index], index, index, a, b, state)) {
      return false;
    }
  }

  return true;
}

/**
 * Whether the dataviews are equal in value.
 */
export function areDataViewsEqual(a: DataView, b: DataView): boolean {
  return (
    a.byteLength === b.byteLength
    && areTypedArraysEqual(
      new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
      new Uint8Array(b.buffer, b.byteOffset, b.byteLength),
    )
  );
}

/**
 * Whether the dataviews are equal in value with strict property checking.
 */
export const areDataViewsEqualStrict = createStrictComparatorDefault<DataView>(areDataViewsEqual, false);

/**
 * Same as `areDataViewsEqualStrict`, tracking circular references in its own properties.
 */
export const areDataViewsEqualStrictCircular = createStrictComparatorDefault<DataView>(areDataViewsEqual, true);

/**
 * Whether the dates passed are equal in value.
 */
export function areDatesEqual(a: Date, b: Date): boolean {
  return sameValueEqual(a.getTime(), b.getTime());
}

/**
 * Whether the dates passed are equal in value with strict property checking.
 */
export const areDatesEqualStrict = createStrictComparatorDefault<Date>(areDatesEqual, false);

/**
 * Same as `areDatesEqualStrict`, tracking circular references in its own properties.
 */
export const areDatesEqualStrictCircular = createStrictComparatorDefault<Date>(areDatesEqual, true);

/**
 * Whether the errors passed are equal in value.
 *
 * @note
 * `name`, `message` and `stack` are own properties but are not enumerable, so they are compared
 * explicitly. `cause` and `errors` are compared by value rather than by reference, matching how
 * every other nested value in the comparison is treated. They are compared exactly once, regardless
 * of whether they were assigned (enumerable) or set by the constructor (non-enumerable). Other own
 * enumerable properties (which custom `Error` subclasses commonly add) are compared afterward.
 *
 * The own property comparison is inlined rather than extracted, which measured faster in V8 when
 * recursing through `cause`. Keep the bytecode under V8's 460-byte TurboFan inlining limit (383 bytes
 * at time of writing; check with `node --print-bytecode --print-bytecode-filter=areErrorsEqual`), or
 * this stops being inlined into its callers.
 */
export function areErrorsEqual(a: Error, b: Error, state: State<any>): boolean {
  if (a.name !== b.name || a.message !== b.message || a.stack !== b.stack) {
    return false;
  }

  const causeA = a.cause;
  const causeB = b.cause;

  if (causeA !== causeB && !state.equals(causeA, causeB, 'cause', 'cause', a, b, state)) {
    return false;
  }

  const errorsA = (a as AggregateError).errors;
  const errorsB = (b as AggregateError).errors;

  if (errorsA !== errorsB && !state.equals(errorsA, errorsB, 'errors', 'errors', a, b, state)) {
    return false;
  }

  const propertiesA = keys(a);
  const propertiesB = keys(b);

  let index = propertiesA.length;

  // Constructed errors rarely have enumerable own properties.
  if (!index && !propertiesB.length) {
    return true;
  }

  let compared = 0;
  let property: string;

  while (index-- > 0) {
    property = propertiesA[index]!;

    // Already compared above regardless of enumerability, so we can ignore them.
    if (property === 'cause' || property === 'errors') {
      continue;
    }

    // `propertyIsEnumerable` rather than `hasOwn`, so that a non-enumerable own property on `b` cannot
    // stand in for an enumerable one. Keys in the same position are trivially enumerable on `b`.
    if (
      (property !== propertiesB[index] && !propertyIsEnumerable.call(b, property))
      || !state.equals((a as AnyObject)[property], (b as AnyObject)[property], property, property, a, b, state)
    ) {
      return false;
    }

    ++compared;
  }

  // Every compared key is enumerable on `b`, so any of `b`'s keys left over must be `cause` / `errors`.
  const remaining = propertiesB.length - compared;

  return (
    !remaining
    || remaining === (propertyIsEnumerable.call(b, 'cause') ? 1 : 0) + (propertyIsEnumerable.call(b, 'errors') ? 1 : 0)
  );
}

/**
 * Whether the errors passed are equal in value.
 *
 * @note
 * `name`, `message` and `stack` are own properties but are not enumerable, so they are compared
 * explicitly. `cause` and `errors` are own properties, so `areObjectsEqualStrict` compares them along
 * with every other own property; they are not compared explicitly to avoid comparing them twice.
 */
export function areErrorsEqualStrict(a: Error, b: Error, state: State<any>): boolean {
  return a.name === b.name && a.message === b.message && a.stack === b.stack && areObjectsEqualStrict(a, b, state);
}

/**
 * Whether the `Map`s are equal in value.
 */
export function areMapsEqual(a: Map<any, any>, b: Map<any, any>, state: State<any>): boolean {
  const size = a.size;

  if (size !== b.size) {
    return false;
  }

  if (!size) {
    return true;
  }

  const matchedIndices = new Array<true | undefined>(size);
  const aIterable = a.entries();

  let aResult: IteratorResult<[any, any]>;
  let bResult: IteratorResult<[any, any]>;
  let index = 0;

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  while ((aResult = aIterable.next())) {
    if (aResult.done) {
      break;
    }

    const bIterable = b.entries();

    let hasMatch = false;
    let matchIndex = 0;

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    while ((bResult = bIterable.next())) {
      if (bResult.done) {
        break;
      }

      if (matchedIndices[matchIndex]) {
        matchIndex++;
        continue;
      }

      const aEntry = aResult.value;
      const bEntry = bResult.value;

      if (
        state.equals(aEntry[0], bEntry[0], index, matchIndex, a, b, state)
        && state.equals(aEntry[1], bEntry[1], aEntry[0], bEntry[0], a, b, state)
      ) {
        hasMatch = matchedIndices[matchIndex] = true;
        break;
      }

      matchIndex++;
    }

    if (!hasMatch) {
      return false;
    }

    index++;
  }

  return true;
}

/**
 * Whether the `Map`s are equal in value with strict property checking.
 *
 * @note
 * The entries can be circular, so this is wrapped with `createIsCircular` in circular mode like
 * other containers, and the own properties are compared without additional tracking.
 */
export function areMapsEqualStrict(a: Map<any, any>, b: Map<any, any>, state: State<any>): boolean {
  return areMapsEqual(a, b, state) && areObjectsEqualStrict(a, b, state);
}

/**
 * Compare maps using native lookup for primitive keys and one-to-one matching for other keys.
 * Only used with the default nested comparators; custom comparisons use `areMapsEqual` instead.
 */
export function areMapsDeepEqual(a: Map<any, any>, b: Map<any, any>, state: State<any>): boolean {
  const size = a.size;

  if (size !== b.size) {
    return false;
  }

  if (!size) {
    return true;
  }

  // Overridden iteration can project keys or repeat them, so native lookup would change its
  // meaning. Cross-realm iteration conservatively uses the same fallback.
  if (!mapGet || !mapHas || a.entries !== mapEntries || b.entries !== mapEntries) {
    return areMapsEqual(a, b, state);
  }

  let candidates: Array<{ entry: [any, any]; index: number } | undefined> | undefined;
  let index = 0;
  const iterator = a.entries();

  for (let item = iterator.next(); !item.done; item = iterator.next(), index++) {
    const [key, value] = item.value;

    if (isPrimitive(key)) {
      const otherValue = mapGet.call(b, key);

      if (
        (otherValue === undefined && !mapHas.call(b, key))
        || !state.equals(value, otherValue, key, key, a, b, state)
      ) {
        return false;
      }

      continue;
    }

    // Allocate and collect candidates only if a nonprimitive key is encountered. Primitive keys
    // cannot match these candidates under default equality, so they need no match tracking.
    if (!candidates) {
      candidates = [];
      const otherIterator = b.entries();
      let otherIndex = 0;

      for (let other = otherIterator.next(); !other.done; other = otherIterator.next(), otherIndex++) {
        if (!isPrimitive(other.value[0])) {
          candidates.push({ entry: other.value, index: otherIndex });
        }
      }
    }

    let matched = false;

    for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex++) {
      const candidate = candidates[candidateIndex];

      if (
        candidate
        && state.equals(key, candidate.entry[0], index, candidate.index, a, b, state)
        && state.equals(value, candidate.entry[1], key, candidate.entry[0], a, b, state)
      ) {
        candidates[candidateIndex] = undefined;
        matched = true;
        break;
      }
    }

    if (!matched) {
      return false;
    }
  }

  return true;
}

/**
 * Compare map entries using primitive lookups, followed by strict own-property comparison.
 */
export function areMapsDeepEqualStrict(a: Map<any, any>, b: Map<any, any>, state: State<any>): boolean {
  return areMapsDeepEqual(a, b, state) && areObjectsEqualStrict(a, b, state);
}

/**
 * Whether the objects are equal in value.
 */
export function areObjectsEqual(a: AnyObject, b: AnyObject, state: State<any>): boolean {
  const properties = keys(a);
  const propertiesB = keys(b);

  let index = properties.length;

  if (propertiesB.length !== index) {
    return false;
  }

  const isScannable = index <= MAX_SCANNED_PROPERTIES;

  let property: string;

  // Decrementing `while` showed faster results than either incrementing or
  // decrementing `for` loop and than an incrementing `while` loop. Declarative
  // methods like `some` / `every` were not used to avoid incurring the garbage
  // cost of anonymous callbacks.
  while (index-- > 0) {
    property = properties[index]!;

    if (isReactProperty(a, b, property)) {
      continue;
    }

    // Objects built the same way list their keys in the same order, in which case the key is
    // already known to be an own enumerable property of `b` and the lookup can be skipped.
    // Otherwise, `propertiesB` is exactly `b`'s own enumerable keys. Scanning it is faster than
    // `propertyIsEnumerable` for smaller objects, but it is linear per key, so larger objects
    // (where reordering would make it quadratic) use the lookup instead.
    if (
      (property !== propertiesB[index]
        && !(isScannable ? propertiesB.includes(property) : propertyIsEnumerable.call(b, property)))
      || !state.equals(a[property], b[property], property, property, a, b, state)
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Whether the objects are equal in value with strict property checking.
 */
export function areObjectsEqualStrict(a: AnyObject, b: AnyObject, state: State<any>): boolean {
  const properties = getStrictProperties(a);

  return getStrictProperties(b).length === properties.length && areStrictPropertiesEqual(a, b, state, properties, 0);
}

/**
 * Whether the primitive wrappers passed are equal in value.
 */
export function arePrimitiveWrappersEqual(a: PrimitiveWrapper, b: PrimitiveWrapper): boolean {
  return sameValueEqual(a.valueOf(), b.valueOf());
}

/**
 * Create the strict comparator for primitive wrappers, with or without circular tracking of the own
 * properties. See `createStrictComparatorDefault` for how the two are used.
 */
function createStrictComparatorPrimitiveWrappers(circular: boolean) {
  return function (a: PrimitiveWrapper, b: PrimitiveWrapper, state: State<any>): boolean {
    const value = a.valueOf();

    if (!sameValueEqual(value, b.valueOf())) {
      return false;
    }

    // `length` follows the characters, so a native `String` wrapper without other own properties has one more.
    return typeof value === 'string' && a.valueOf === stringValueOf && b.valueOf === stringValueOf
      ? areOwnPropertiesEqualStrict(a, b, state, value.length, value.length + 1, circular)
      : areOwnPropertiesEqualStrict(a, b, state, 0, 0, circular);
  };
}

/**
 * Whether the primitive wrappers passed are equal in value with strict property checking.
 *
 * @note
 * A `String` wrapper's characters are own index properties, listed first and in order, followed
 * by `length`. They are covered by the value comparison, so they are skipped, but only when the
 * value comes from the native `valueOf`. Otherwise (overridden or cross-realm `valueOf`) the value
 * may not reflect the characters, so they are compared as properties.
 */
export const arePrimitiveWrappersEqualStrict = createStrictComparatorPrimitiveWrappers(false);

/**
 * Same as `arePrimitiveWrappersEqualStrict`, tracking circular references in its own properties.
 */
export const arePrimitiveWrappersEqualStrictCircular = createStrictComparatorPrimitiveWrappers(true);

/**
 * Whether the regexps passed are equal in value.
 */
export function areRegExpsEqual(a: RegExp, b: RegExp): boolean {
  return a.source === b.source && a.flags === b.flags;
}

/**
 * Create the strict comparator for regexps, with or without circular tracking of the own properties.
 * See `createStrictComparatorDefault` for how the two are used.
 */
function createStrictComparatorRegExp<Item extends RegExp>(circular: boolean) {
  return function (a: Item, b: Item, state: State<any>): boolean {
    if (!areRegExpsEqual(a, b)) {
      return false;
    }

    // Environments that predate (or polyfill around) `lastIndex` being an own property may not have
    // it, in which case there is nothing to shortcut and every own property is compared.
    const descriptorA = getOwnPropertyDescriptor(a, 'lastIndex');
    const descriptorB = getOwnPropertyDescriptor(b, 'lastIndex');

    return areOwnPropertiesEqualStrict(
      a,
      b,
      state,
      0,
      descriptorA
        && descriptorB
        && a.lastIndex === b.lastIndex
        && descriptorA.configurable === descriptorB.configurable
        && descriptorA.enumerable === descriptorB.enumerable
        && descriptorA.writable === descriptorB.writable
        ? 1
        : 0,
      circular,
    );
  };
}

/**
 * Whether the regexps passed are equal in value with strict property checking.
 *
 * @note
 * `lastIndex` is an own property that every regexp has, and usually the only one. It is compared
 * directly so that the common case avoids the full property comparison. If it differs in identity or
 * writability, or there are other own properties, every own property is compared (including
 * `lastIndex`, since index properties may be listed before it).
 */
export const areRegExpsEqualStrict = createStrictComparatorRegExp(false);

/**
 * Same as `areRegExpsEqualStrict`, tracking circular references in its own properties.
 */
export const areRegExpsEqualStrictCircular = createStrictComparatorRegExp(true);

/**
 * Whether the search params passed are equal in value.
 *
 * @note
 * Order is not significant, matching how the other unordered collections in the library are
 * compared. Repeated keys are, so this is a comparison of multisets rather than of sets:
 * `a=1&a=2` is equal to `a=2&a=1`, but not to `a=1&a=1`.
 *
 * This is the same rule `areUrlsEqual` applies to a URL's query, applied to the params'
 * serialization. `URLSearchParams` keeps only the decoded pairs, so differences in how a query was
 * written (`a=%41` vs `a=A`, `a` vs `a=`, a trailing `&`) are gone before they reach here. As a
 * result, URLs that are equal always have equal `searchParams`, but not the reverse.
 */
export function areUrlSearchParamsEqual(a: URLSearchParams, b: URLSearchParams): boolean {
  const serializedA = a.toString();
  const serializedB = b.toString();

  // Identical serializations are equal under any ordering, and this is by far the common case, so
  // it is worth checking before sorting anything. Reordering pairs preserves length, so a length
  // mismatch rules out equality without sorting either.
  return (
    serializedA === serializedB
    || (serializedA.length === serializedB.length && areSortedPairsEqual(serializedA, serializedB))
  );
}

/**
 * Whether the search params passed are equal in value with strict property checking.
 */
export const areUrlSearchParamsEqualStrict = createStrictComparatorDefault<URLSearchParams>(
  areUrlSearchParamsEqual,
  false,
);

/**
 * Same as `areUrlSearchParamsEqualStrict`, tracking circular references in its own properties.
 */
export const areUrlSearchParamsEqualStrictCircular = createStrictComparatorDefault<URLSearchParams>(
  areUrlSearchParamsEqual,
  true,
);

/**
 * Whether the `Set`s are equal in value.
 */
export function areSetsEqual(a: Set<any>, b: Set<any>, state: State<any>): boolean {
  const size = a.size;

  if (size !== b.size) {
    return false;
  }

  if (!size) {
    return true;
  }

  const matchedIndices = new Array<true | undefined>(size);
  const aIterable = a.values();

  let aResult: IteratorResult<any>;
  let bResult: IteratorResult<any>;

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  while ((aResult = aIterable.next())) {
    if (aResult.done) {
      break;
    }

    const bIterable = b.values();

    let hasMatch = false;
    let matchIndex = 0;

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    while ((bResult = bIterable.next())) {
      if (bResult.done) {
        break;
      }

      if (
        !matchedIndices[matchIndex]
        && state.equals(aResult.value, bResult.value, aResult.value, bResult.value, a, b, state)
      ) {
        hasMatch = matchedIndices[matchIndex] = true;
        break;
      }

      matchIndex++;
    }

    if (!hasMatch) {
      return false;
    }
  }

  return true;
}

/**
 * Whether the `Set`s are equal in value with strict property checking.
 *
 * @note
 * See `areMapsEqualStrict` for why the own properties are compared without additional tracking.
 */
export function areSetsEqualStrict(a: Set<any>, b: Set<any>, state: State<any>): boolean {
  return areSetsEqual(a, b, state) && areObjectsEqualStrict(a, b, state);
}

/**
 * Compare sets using native lookup for primitive members and one-to-one matching for other members.
 * Only used with the default nested comparators; custom comparisons use `areSetsEqual` instead.
 */
export function areSetsDeepEqual(a: Set<any>, b: Set<any>, state: State<any>): boolean {
  const size = a.size;

  if (size !== b.size) {
    return false;
  }

  if (!size) {
    return true;
  }

  if (!setHas || a.values !== setValues || b.values !== setValues) {
    return areSetsEqual(a, b, state);
  }

  let candidates: any[] | undefined;
  const iterator = a.values();

  for (let item = iterator.next(); !item.done; item = iterator.next()) {
    const value = item.value;

    if (isPrimitive(value)) {
      if (!setHas.call(b, value)) {
        return false;
      }

      continue;
    }

    if (!candidates) {
      candidates = [];
      const otherIterator = b.values();

      for (let other = otherIterator.next(); !other.done; other = otherIterator.next()) {
        if (!isPrimitive(other.value)) {
          candidates.push(other.value);
        }
      }
    }

    let matched = false;

    for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex++) {
      const candidate = candidates[candidateIndex];

      // Candidates are nonprimitive, so undefined is an unambiguous consumed marker.
      if (candidate !== undefined && state.equals(value, candidate, value, candidate, a, b, state)) {
        candidates[candidateIndex] = undefined;
        matched = true;
        break;
      }
    }

    if (!matched) {
      return false;
    }
  }

  return true;
}

/**
 * Compare set members using primitive lookups, followed by strict own-property comparison.
 */
export function areSetsDeepEqualStrict(a: Set<any>, b: Set<any>, state: State<any>): boolean {
  return areSetsDeepEqual(a, b, state) && areObjectsEqualStrict(a, b, state);
}

/**
 * Whether the TypedArray instances are equal in value.
 */
export function areTypedArraysEqual(a: TypedArray, b: TypedArray) {
  let index = a.length;

  // `byteOffset` is where the view starts in its buffer, not part of its value: two views holding
  // the same elements are equal wherever they sit, the same as `DataView` and `ArrayBuffer`
  // comparisons. Node.js `Buffer`s are views into a shared pool at varying offsets, so checking it
  // would make equal `Buffer`s compare unequal.
  if (b.length !== index) {
    return false;
  }

  // Only float-backed views can hold `NaN`, and the additional check needed to treat it as equal
  // to itself measurably slows the loop, so integer views keep the plain comparison. This is
  // hoisted out of the loop so the cost is paid once per call rather than once per element.
  const tag = getTypedArrayTag.call(a);

  if (tag === 'Float64Array' || tag === 'Float32Array' || tag === 'Float16Array') {
    while (index-- > 0) {
      // `NaN` is the only value not equal to itself, and it is treated as equal here to match
      // the SameValueZero semantics used for every other numeric comparison in the library.
      if (a[index] !== b[index] && (a[index] === a[index] || b[index] === b[index])) {
        return false;
      }
    }

    return true;
  }

  while (index-- > 0) {
    if (a[index] !== b[index]) {
      return false;
    }
  }

  return true;
}

/**
 * Create the strict comparator for TypedArrays, with or without circular tracking of the own
 * properties. See `createStrictComparatorDefault` for how the two are used.
 */
function createStrictComparatorTypedArray(circular: boolean) {
  return function (a: TypedArray, b: TypedArray, state: State<any>): boolean {
    return areTypedArraysEqual(a, b) && areOwnPropertiesEqualStrict(a, b, state, a.length, a.length, circular);
  };
}

/**
 * Whether the TypedArray instances are equal in value with strict property checking.
 *
 * @note
 * Indexed elements are also own properties, listed first and in order, with descriptors fixed by the
 * spec. They are compared once by `areTypedArraysEqual`, so only the own properties after them
 * (including symbols) are compared with strict property checking.
 */
export const areTypedArraysEqualStrict = createStrictComparatorTypedArray(false);

/**
 * Same as `areTypedArraysEqualStrict`, tracking circular references in its own properties.
 */
export const areTypedArraysEqualStrictCircular = createStrictComparatorTypedArray(true);

/**
 * Whether the URL instances are equal in value.
 */
export function areUrlsEqual(a: URL, b: URL): boolean {
  const hrefA = a.href;
  const hrefB = b.href;

  // `href` is the normalized serialization of every component, so matching hrefs are equal without
  // any further work. Only a difference in query parameter ordering can survive a mismatch here.
  if (hrefA === hrefB) {
    return true;
  }

  // Reordering the query's pairs preserves length, so equal URLs always have hrefs of equal length.
  const length = hrefA.length;

  if (length !== hrefB.length) {
    return false;
  }

  // The rest of the URL is compared as serialized, rather than through the component getters, which
  // hide some differences (`search` and `hash` are `''` for both `?` / `#` and a missing query /
  // fragment). Every component before the query percent-encodes `?`, so the first one starts the
  // query, or the fragment when there is no query.
  const start = hrefA.indexOf('?');

  if (start === -1 || start !== hrefB.indexOf('?') || hrefA.slice(0, start) !== hrefB.slice(0, start)) {
    return false;
  }

  // The query percent-encodes `#`, so the first one starts the fragment. One before the `?` means
  // that `?` is inside the fragment, so there is no query to reorder. The prefixes match, so that
  // `#` is in both hrefs.
  let end = hrefA.indexOf('#');

  if (end === -1) {
    if (hrefB.includes('#', start)) {
      return false;
    }

    end = length;
  } else if (end < start || hrefB.indexOf('#', start) !== end || hrefA.slice(end) !== hrefB.slice(end)) {
    return false;
  }

  const queryA = hrefA.slice(start + 1, end);

  // Everything outside the query matches and the hrefs differ, so the queries differ, and a query
  // with a single pair cannot be reordered.
  return queryA.includes('&') && areSortedPairsEqual(queryA, hrefB.slice(start + 1, end));
}

/**
 * Whether the URL instances are equal in value with strict property checking.
 */
export const areUrlsEqualStrict = createStrictComparatorDefault<URL>(areUrlsEqual, false);

/**
 * Same as `areUrlsEqualStrict`, tracking circular references in its own properties.
 */
export const areUrlsEqualStrictCircular = createStrictComparatorDefault<URL>(areUrlsEqual, true);
