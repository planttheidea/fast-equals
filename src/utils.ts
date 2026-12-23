import type { AnyObject, Cache, CircularState, EqualityComparator, State } from './internalTypes.js';

const { getOwnPropertyDescriptor, getOwnPropertyNames, getOwnPropertySymbols, getPrototypeOf } = Object;
const { hasOwnProperty, propertyIsEnumerable, toString } = Object.prototype;

/**
 * Compare the pair while it is tracked in the cache, so that reaching it again further down returns
 * whether it was reached as the same pair rather than recursing. This is the single implementation
 * of circular tracking, shared by `createIsCircular` and `areOwnPropertiesEqualStrict`.
 */
function areCircularItemsEqual(
  a: any,
  b: any,
  state: CircularState<Cache<any, any>>,
  areItemsEqual: (a: any, b: any, state: CircularState<Cache<any, any>>, start: number) => boolean,
  start: number,
): boolean {
  const { cache } = state;

  const cachedA = cache.get(a);
  const cachedB = cache.get(b);

  if (cachedA && cachedB) {
    return cachedA === b && cachedB === a;
  }

  cache.set(a, b);
  cache.set(b, a);

  const result = areItemsEqual(a, b, state, start);

  // Either object may already be paired with another further up the stack (a `Set` / `Map` trying
  // candidates, or a shared reference). Restoring that pairing, rather than deleting it, keeps the
  // outer comparison able to detect its own cycle once this one returns.
  if (cachedA) {
    cache.set(a, cachedA);
  } else {
    cache.delete(a);
  }

  if (cachedB) {
    cache.set(b, cachedB);
  } else {
    cache.delete(b);
  }

  return result;
}

/**
 * Whether the own properties from `end` onward are equal with strict property checking, where the
 * caller has already verified that both objects have the same number of own properties.
 */
export function areStrictPropertiesEqual(
  a: AnyObject,
  b: AnyObject,
  state: State<any>,
  properties: Array<string | symbol>,
  end: number,
): boolean {
  let index = properties.length;
  let property: string | symbol;
  let descriptorA: ReturnType<typeof getOwnPropertyDescriptor>;
  let descriptorB: ReturnType<typeof getOwnPropertyDescriptor>;

  // Decrementing `while` showed faster results than either incrementing or
  // decrementing `for` loop and than an incrementing `while` loop. Declarative
  // methods like `some` / `every` were not used to avoid incurring the garbage
  // cost of anonymous callbacks.
  while (index-- > end) {
    property = properties[index]!;
    descriptorA = getOwnPropertyDescriptor(a, property);
    descriptorB = getOwnPropertyDescriptor(b, property);

    if (
      !descriptorA
      || !descriptorB
      || descriptorA.configurable !== descriptorB.configurable
      || descriptorA.enumerable !== descriptorB.enumerable
      || descriptorA.writable !== descriptorB.writable
    ) {
      return false;
    }

    if (property === 'callee' && descriptorA.get && descriptorA.get === descriptorA.set) {
      // Strict mode `arguments`: getter and setter are both `%ThrowTypeError%`, so reading throws.
      if (descriptorB.get !== descriptorB.set) {
        return false;
      }
    } else if (
      !isReactProperty(a, b, property)
      && !state.equals(a[property], b[property], property, property, a, b, state)
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Whether the own properties of objects whose value is compared by other means (`Date`, `RegExp`,
 * TypedArrays, primitive wrappers, etc.) are equal with strict property checking. Own properties
 * before `start` are intrinsic to the type and already covered by the value comparison, so only the
 * ones after them are compared. When `intrinsic` properties have been compared by the caller but are
 * not guaranteed to be listed first (`RegExp`'s `lastIndex`), objects with only those return early,
 * and otherwise every property from `start` is compared.
 *
 * @note
 * When `circular` is `true`, the pair is tracked for circular references, but only once it is known
 * to have own properties beyond the intrinsic ones. These objects rarely have any, so the common case
 * never touches the cache. Only the default strict comparators used in strict circular mode pass
 * `true`; replaced comparators are wrapped with `createIsCircular` instead.
 */
export function areOwnPropertiesEqualStrict(
  a: AnyObject,
  b: AnyObject,
  state: State<any>,
  start: number,
  intrinsic: number,
  circular: boolean,
): boolean {
  const properties = getOwnKeys(a);
  const { length } = properties;

  if (getOwnKeys(b).length !== length) {
    return false;
  }

  if (length === intrinsic) {
    return true;
  }

  return circular
    ? areCircularItemsEqual(a, b, state as CircularState<Cache<any, any>>, areStrictPropertiesFrom, start)
    : areStrictPropertiesEqual(a, b, state, properties, start);
}

/**
 * Wrap the provided `areItemsEqual` method to manage the circular state, allowing
 * for circular references to be safely included in the comparison without creating
 * stack overflows.
 */
export function createAreCircularItemsEqual<AreItemsEqual extends EqualityComparator<any>>(
  areItemsEqual: AreItemsEqual,
): AreItemsEqual {
  return function (a: any, b: any, state: CircularState<Cache<any, any>>) {
    return a && b && typeof a === 'object' && typeof b === 'object'
      ? areCircularItemsEqual(a, b, state, areItemsEqual, 0)
      : areItemsEqual(a, b, state);
  } as AreItemsEqual;
}

/**
 * Whether the own properties from `start` onward are equal with strict property checking, in the
 * shape `areCircularItemsEqual` calls. The keys are read again, which only happens for objects with own
 * properties beyond their intrinsic ones.
 */
function areStrictPropertiesFrom(a: AnyObject, b: AnyObject, state: State<any>, start: number): boolean {
  return areStrictPropertiesEqual(a, b, state, getOwnKeys(a), start);
}

/**
 * Get the properties to strictly examine, which include both own properties that are
 * not enumerable and symbol properties.
 */
export function getStrictProperties(object: AnyObject): Array<string | symbol> {
  const symbols = getOwnPropertySymbols(object);

  return symbols.length
    ? (getOwnPropertyNames(object) as Array<string | symbol>).concat(symbols)
    : getOwnPropertyNames(object);
}

/**
 * Identify the element type of TypedArrays across realms and subclasses.
 */
export const getTypedArrayTag = getOwnPropertyDescriptor(
  Object.getPrototypeOf(Int8Array.prototype),
  Symbol.toStringTag,
)!.get!;

/**
 * Get all own properties of the object, both strings and symbols, in the same order as
 * `getStrictProperties`. `Reflect.ownKeys` is used when available because it is faster for objects
 * like `Date` / `RegExp` / TypedArrays in V8. It is slower for plain objects without symbols, which
 * is why `getStrictProperties` is still used directly for those.
 */
const getOwnKeys: (object: AnyObject) => Array<string | symbol> =
  (typeof Reflect !== 'undefined' && Reflect.ownKeys) || getStrictProperties;

/**
 * Whether the object contains the property passed as an own property.
 */
export const hasOwn =
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  Object.hasOwn || ((object: AnyObject, property: number | string | symbol) => hasOwnProperty.call(object, property));

/**
 * Whether both objects have `constructor` as an own enumerable key, and the same prototype. The key
 * hides the inherited constructor, so the prototypes are what tells if the types match. A plain and a
 * null-prototype object also match when `strictNullPrototypeComparison` is `false`.
 */
export function hasOwnConstructorKeys(a: any, b: any, strictNullPrototypeComparison: boolean | undefined): boolean {
  if (!propertyIsEnumerable.call(a, 'constructor') || !propertyIsEnumerable.call(b, 'constructor')) {
    return false;
  }

  const aPrototype = getPrototypeOf(a);
  const bPrototype = getPrototypeOf(b);

  return (
    aPrototype === bPrototype
    || (!strictNullPrototypeComparison
      && (aPrototype === null || aPrototype === Object.prototype)
      && (bPrototype === null || bPrototype === Object.prototype))
  );
}

/**
 * Whether a null-prototype object is being compared with a plain object. Only one side can be
 * null-prototype when the constructors differ. The other side must be a plain object by
 * constructor, or by tag when it comes from another realm.
 */
export function isNullPrototypeComparable(a: any, b: any): boolean {
  const aConstructor = a.constructor;
  const bConstructor = b.constructor;

  if (aConstructor == null) {
    return bConstructor === Object || toString.call(b) === '[object Object]';
  }

  if (bConstructor == null) {
    return aConstructor === Object || toString.call(a) === '[object Object]';
  }

  return false;
}

/**
 * Whether the property passed is a property specific to React/Preact elements. These are ignored in comparison, as they
 * are deeply circular and will return frequent false negatives for the comparison that matters, which is often the
 * React element's aspects (`props`, `type`, etc.).
 */
export function isReactProperty(a: AnyObject, b: AnyObject, property: string | symbol): boolean {
  return (
    // _owner -> React owner
    // __o -> Preact owner
    // __v -> Preact vnode
    (property === '_owner' || property === '__o' || property === '__v') && !!(a.$$typeof || b.$$typeof)
  );
}

/**
 * Whether two serialized query strings hold the same pairs, regardless of the order they appear in.
 *
 * @note
 * Every `&` separates pairs, so splitting on it recovers exactly the pairs and nothing else. This
 * holds for both inputs this receives: `URLSearchParams` serialization percent-encodes `&` inside
 * a name or a value, and in a URL's query as written the parser treats every `&` as a separator.
 * Empty pairs (from `a=1&` or `a=1&&b=2`) are kept, so they count like any other pair.
 *
 * Callers only reach this once they know the strings differ, so it does not check `===` first.
 */
export function areSortedPairsEqual(serializedA: string, serializedB: string): boolean {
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
