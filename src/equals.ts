import type { Dictionary, PrimitiveWrapper, State, TypedArray } from './internalTypes.js';
import { getStrictProperties, hasOwn, sameValueZeroEqual } from './utils.js';

const PREACT_VNODE = '__v';
const PREACT_OWNER = '__o';
const REACT_OWNER = '_owner';

/**
 * Above this many keys, out-of-position keys are checked with `propertyIsEnumerable` rather than by
 * scanning the other object's keys. Measured in V8: scanning wins up to 50 keys and loses from 100.
 */
const MAX_SCANNED_PROPERTIES = 64;

const { getOwnPropertyDescriptor, keys } = Object;
// eslint-disable-next-line @typescript-eslint/unbound-method
const { propertyIsEnumerable } = Object.prototype;

/**
 * Identify the element type of TypedArrays across realms and subclasses.
 */
// eslint-disable-next-line @typescript-eslint/unbound-method
const getTypedArrayTag = getOwnPropertyDescriptor(Object.getPrototypeOf(Int8Array.prototype), Symbol.toStringTag)!.get!;

/**
 * Whether the array buffers are equal in value.
 */
export function areArrayBuffersEqual(a: ArrayBuffer, b: ArrayBuffer): boolean {
  return a.byteLength === b.byteLength && areTypedArraysEqual(new Uint8Array(a), new Uint8Array(b));
}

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
 * Whether the dates passed are equal in value.
 */
export function areDatesEqual(a: Date, b: Date): boolean {
  return sameValueZeroEqual(a.getTime(), b.getTime());
}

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
      || !state.equals((a as Dictionary)[property], (b as Dictionary)[property], property, property, a, b, state)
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
 * Whether the functions passed are equal in value.
 */
export function areFunctionsEqual(a: (...args: any[]) => any, b: (...args: any[]) => any): boolean {
  return a === b;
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
 * Whether the numbers are equal in value.
 */
export const areNumbersEqual = sameValueZeroEqual;

/**
 * Whether the objects are equal in value.
 */
export function areObjectsEqual(a: Dictionary, b: Dictionary, state: State<any>): boolean {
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
export function areObjectsEqualStrict(a: Dictionary, b: Dictionary, state: State<any>): boolean {
  const properties = getStrictProperties(a);

  let index = properties.length;

  if (getStrictProperties(b).length !== index) {
    return false;
  }

  let property: string | symbol;
  let descriptorA: ReturnType<typeof getOwnPropertyDescriptor>;
  let descriptorB: ReturnType<typeof getOwnPropertyDescriptor>;

  // Decrementing `while` showed faster results than either incrementing or
  // decrementing `for` loop and than an incrementing `while` loop. Declarative
  // methods like `some` / `every` were not used to avoid incurring the garbage
  // cost of anonymous callbacks.
  while (index-- > 0) {
    property = properties[index]!;

    if (
      !isReactProperty(a, b, property)
      && (!hasOwn(b, property) || !state.equals(a[property], b[property], property, property, a, b, state))
    ) {
      return false;
    }

    descriptorA = getOwnPropertyDescriptor(a, property);
    descriptorB = getOwnPropertyDescriptor(b, property);

    if (
      (descriptorA || descriptorB)
      && (!descriptorA
        || !descriptorB
        || descriptorA.configurable !== descriptorB.configurable
        || descriptorA.enumerable !== descriptorB.enumerable
        || descriptorA.writable !== descriptorB.writable)
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Whether the primitive wrappers passed are equal in value.
 */
export function arePrimitiveWrappersEqual(a: PrimitiveWrapper, b: PrimitiveWrapper): boolean {
  return sameValueZeroEqual(a.valueOf(), b.valueOf());
}

/**
 * Whether the regexps passed are equal in value.
 */
export function areRegExpsEqual(a: RegExp, b: RegExp): boolean {
  return a.source === b.source && a.flags === b.flags;
}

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
 * Whether two serialized query strings hold the same pairs, regardless of the order they appear in.
 *
 * @note
 * Order is not significant, matching how the other unordered collections in the library are
 * compared. Repeated keys are, so this is a comparison of multisets rather than of sets:
 * `a=1&a=2` is equal to `a=2&a=1`, but not to `a=1&a=1`.
 *
 * In a URL's query as written, the parser treats every `&` as a separator, so splitting on it
 * recovers exactly the pairs and nothing else. Empty pairs (from `a=1&` or `a=1&&b=2`) are kept, so
 * they count like any other pair.
 *
 * Callers only reach this once they know the strings differ, so it does not check `===` first.
 */
function areSortedPairsEqual(serializedA: string, serializedB: string): boolean {
  const pairsA = serializedA.split('&');
  const pairsB = serializedB.split('&');
  const length = pairsA.length;

  if (length !== pairsB.length) {
    return false;
  }

  pairsA.sort();
  pairsB.sort();

  // Comparing pair by pair stops at the first difference, rather than joining both back together.
  for (let index = 0; index < length; ++index) {
    if (pairsA[index] !== pairsB[index]) {
      return false;
    }
  }

  return true;
}

function isReactProperty(a: Dictionary, b: Dictionary, property: string | symbol): boolean {
  return (
    (property === REACT_OWNER || property === PREACT_OWNER || property === PREACT_VNODE) && !!(a.$$typeof || b.$$typeof)
  );
}
