# fast-equals CHANGELOG

## 6.4.4

- [#250](https://github.com/planttheidea/fast-equals/pull/249) - Fix boxed `Symbol` from being considered inequal, which
  did not align with other primitive wrappers (thanks [@bardrop](https://github.com/bardrop))
- [#247](https://github.com/planttheidea/fast-equals/pull/247) - Fix React/Preact elements not being compared
  symmetrically (thanks [@anlonely](https://github.com/anlonely))

## 5.4.8

- [#250](https://github.com/planttheidea/fast-equals/pull/250) - Backport fix from
  [#249](https://github.com/planttheidea/fast-equals/pull/249) for boxed `Symbol` not using primitive wrapper
  comparator.
- [#251](https://github.com/planttheidea/fast-equals/pull/251) - Backport fix from
  [#247](https://github.com/planttheidea/fast-equals/pull/247) to ensure symmetry of React element equality.

## 6.4.3

- [#242](https://github.com/planttheidea/fast-equals/pull/242) - Fixed custom comparators losing circular reference
  handling in `strict` + `circular` mode when they replace the comparator for a type that holds its value internally
  (`Date`, `RegExp`, TypedArrays, primitive wrappers, `URL`, etc.). For example, `areDatesEqual: areObjectsEqual` would
  overflow the stack on a `Date` that references itself. Default comparators still only track circular references when
  the object has own properties beyond its value, so the common case is unaffected. (thanks
  [@fernandezbaptiste](https://github.com/fernandezbaptiste) for raising this in
  [#241](https://github.com/planttheidea/fast-equals/issues/241))
- [#242](https://github.com/planttheidea/fast-equals/pull/242) - Fixed `circular` comparisons overflowing the stack when
  an object still being compared further up was compared against a different object in the meantime (a `Set` or `Map`
  trying candidates, or a shared reference). That inner comparison discarded the outer pairing, so the outer comparison
  could no longer detect its own cycle.

## 5.4.7

- [#243](https://github.com/planttheidea/fast-equals/pull/243) - Backport fix from
  [#242](https://github.com/planttheidea/fast-equals/pull/242) for `circular` comparisons overflowing the stack when an
  object still being compared further up was compared against a different object in the meantime (a `Set` or `Map`
  trying candidates, or a shared reference). That inner comparison discarded the outer pairing, so the outer comparison
  could no longer detect its own cycle.

## 6.4.2

- [#236](https://github.com/planttheidea/fast-equals/pull/236) - Fixed `URL` comparisons treating some different URLs as
  equal. Two URLs are now equal when their serializations (`href`) match, except that the order of the query's pairs is
  still not significant. This matches how other libraries and the URL Standard compare URLs, apart from that ordering.
  URLs that were previously equal but no longer are (thanks [@bardrop](https://github.com/bardrop)):
  - `https://foo.com/#` vs `https://foo.com/` (an empty fragment vs none)
  - `https://foo.com/?` vs `https://foo.com/` (an empty query vs none)
  - `https://foo.com/?a` vs `https://foo.com/?a=` (a name without `=` vs one with an empty value)
  - `https://foo.com/?a=%41` vs `https://foo.com/?a=A` (the same character, written differently)

  Empty pairs count like any other pair: `?a=1&` is not equal to `?a=1`, but `?a=1&&b=2` is equal to `?a=1&b=2&`.
  `URLSearchParams` comparisons are unchanged, and follow the same rule applied to their serialization. Because
  `URLSearchParams` only keeps the decoded pairs, the params of the URLs above are still equal: equal URLs always have
  equal `searchParams`, but not the reverse. See
  [Comparing `URL`s and `URLSearchParams`](./README.md#comparing-urls-and-urlsearchparams) for the full rules.

- [#237](https://github.com/planttheidea/fast-equals/pull/237) - Faster `URL` and `URLSearchParams` comparisons when
  they are not identical, by rejecting serializations of different lengths before anything else, comparing the parts of
  a URL outside its query directly from `href`, and comparing sorted query pairs one by one rather than joining them.
  Results are unchanged.

## 5.4.6

- [#238](https://github.com/planttheidea/fast-equals/pull/238) - Backport fixes from
  [#236](https://github.com/planttheidea/fast-equals/pull/236) and
  [#237](https://github.com/planttheidea/fast-equals/pull/237) for `URL` comparison correctness. Two URLs are now equal
  when their serializations (`href`) match, except that the order of the query's pairs is still not significant. URLs
  that were previously equal but no longer are:
  - `https://foo.com/#` vs `https://foo.com/` (an empty fragment vs none)
  - `https://foo.com/?` vs `https://foo.com/` (an empty query vs none)
  - `https://foo.com/?a` vs `https://foo.com/?a=` (a name without `=` vs one with an empty value)
  - `https://foo.com/?a=%41` vs `https://foo.com/?a=A` (the same character, written differently)

  Empty pairs count like any other pair: `?a=1&` is not equal to `?a=1`, but `?a=1&&b=2` is equal to `?a=1&b=2&`. See
  [Comparing `URL`s](https://github.com/planttheidea/fast-equals/blob/v5/README.md#comparing-urls) for the full rules.

- [#239](https://github.com/planttheidea/fast-equals/pull/239) - Backport fixes from
  [#223](https://github.com/planttheidea/fast-equals/pull/223) and
  [#227](https://github.com/planttheidea/fast-equals/pull/227) for `TypedArray` comparison correctness:
  - `TypedArray` and `DataView` objects whose elements are equal but start at different positions in their buffers
    (`byteOffset`) are now equal. Notably, this caused equal Node.js `Buffer`s to be unequal, since they are slices of a
    shared pool. (thanks [@bardrop](https://github.com/bardrop))
  - Fixed a stack overflow in `strictCircularDeepEqual` when a `TypedArray` has own properties that reference itself.
    (thanks [@youdie006](https://github.com/youdie006))

## 6.4.1

- [#233](https://github.com/planttheidea/fast-equals/pull/233) - Look up the comparator for tagged objects by their
  `Symbol.toStringTag` when it is a non-empty string, falling back to `Object.prototype.toString()` otherwise. This
  avoids building the full tag string for objects like `TypedArray`, `ArrayBuffer`, `DataView`, `Map`, `Set` and `URL`,
  which makes their comparisons faster. (thanks [@g4lb](https://github.com/g4lb))

## 6.4.0

- [#230](https://github.com/planttheidea/fast-equals/pull/230) - Added support for comparing `URLSearchParams` objects
  by value, using the same comparison already applied to the query of `URL` objects: param order is not significant, but
  repeated keys are. Own properties are compared in `strict` mode, and the comparison can be customized with the new
  `areUrlSearchParamsEqual` configuration option. Previously, `URLSearchParams` objects were only equal when they were
  the same reference. (thanks [@bardrop](https://github.com/bardrop) for raising this in
  [#229](https://github.com/planttheidea/fast-equals/issues/229))

## 6.3.0

- [#227](https://github.com/planttheidea/fast-equals/pull/227) - Fixed false negatives when comparing `TypedArray` and
  `DataView` objects whose elements are equal but start at different positions in their buffers (`byteOffset`), which
  was not part of their value. Notably, this caused equal Node.js `Buffer`s to be unequal, since they are slices of a
  shared pool. Comparisons of such views that previously returned `false` now return `true`. (thanks
  [@bardrop](https://github.com/bardrop))
- [#228](https://github.com/planttheidea/fast-equals/pull/228) - Fixed false positives in `strict` mode for objects that
  hold their value internally, whose own properties were not all compared. Own properties are now compared on every such
  type rather than one type at a time: `RegExp` (including `lastIndex`), `URL`, primitive wrappers, `ArrayBuffer` and
  `DataView` objects join `Date`, `Map`, `Set` and `TypedArray` objects. Own properties that reference the object are
  supported in `strict` circular mode. (thanks [@mayankdhingra02](https://github.com/mayankdhingra02) for raising this
  in [#225](https://github.com/planttheidea/fast-equals/pull/225))
- [#228](https://github.com/planttheidea/fast-equals/pull/228) - Only track circular references for these objects when
  they have own properties beyond their intrinsic ones, which makes `strict` circular comparisons of `Date` and
  `TypedArray` objects faster.
- [#228](https://github.com/planttheidea/fast-equals/pull/228) - Avoid comparing the characters (or `length`) of
  `String` wrappers twice in `strict` mode.

## 6.2.2

- [#223](https://github.com/planttheidea/fast-equals/pull/223) - Fixed a stack overflow in `strictCircularDeepEqual`
  when a `TypedArray` has own properties that reference itself (thanks [@youdie006](https://github.com/youdie006))
- [#224](https://github.com/planttheidea/fast-equals/pull/224) - Added test coverage for differently shaped circular
  `TypedArray` own properties in `strict` circular mode.

## 6.2.1

- [#214](https://github.com/planttheidea/fast-equals/pull/214) - Ensure `AggregateError` instance `.errors` property is
  checked (thanks [@feritcemkahraman](https://github.com/feritcemkahraman))
- [#217](https://github.com/planttheidea/fast-equals/pull/217) - Fixed `Error` comparisons to compare `cause` / `errors`
  once and symmetrically, regardless of enumerability.
- [#218](https://github.com/planttheidea/fast-equals/pull/218) - Fixed asymmetric object comparisons when a property was
  enumerable on one side but non-enumerable on the other.
- [#220](https://github.com/planttheidea/fast-equals/pull/220) - Use `Array` instead of `Uint8Array` to track matched
  `Map` / `Set` entries, which is faster for typical sizes.
- [#221](https://github.com/planttheidea/fast-equals/pull/221) - Avoid comparing `TypedArray` elements twice in `strict`
  mode.

## 5.4.5

- [#219](https://github.com/planttheidea/fast-equals/pull/219) - Backport fixes from
  [#214](https://github.com/planttheidea/fast-equals/pull/214),
  [#217](https://github.com/planttheidea/fast-equals/pull/217) and
  [#218](https://github.com/planttheidea/fast-equals/pull/218) for `Error` and object comparison correctness.

## 6.2.0

- [#216](https://github.com/planttheidea/fast-equals/pull/216) - Check own properties on `Date` objects when using
  `strict` mode ([thanks @xiehuanyi](https://github.com/xiehuanyi))

## 6.1.1

- [#210](https://github.com/planttheidea/fast-equals/pull/210) - Fix support for cross-realm float array handling
  (thanks [@pravlav-25](https://github.com/pralav-25))

## 5.4.4

- [#212](https://github.com/planttheidea/fast-equals/pull/212) - Backport fix from
  [#210](https://github.com/planttheidea/fast-equals/pull/210) for cross-realm float array handling.

## 6.1.0

- [#207](https://github.com/planttheidea/fast-equals/pull/207) - Add `strictNullPrototypeComparison` configuration
  option (thanks [@erictheswift](https://github.com/erictheswift))
- [#208](https://github.com/planttheidea/fast-equals/pull/208) - Skip the `getUnsupportedCustomComparator` check for
  tag-based comparisons when no getter is configured.

## 6.0.4

- [#204](https://github.com/planttheidea/fast-equals/pull/204) - Use a more efficient comparison for pure objects
  (`Object.create(null)`).

## 5.4.3

- [#205](https://github.com/planttheidea/fast-equals/pull/205) - Use a more efficient comparison for pure objects
  (`Object.create(null)`).

## 6.0.3

- [#201](https://github.com/planttheidea/fast-equals/pull/201) - Fixed `URL` comparisons ignoring query strings. Query
  parameter order remains insignificant, with repeated keys counted.
- [#201](https://github.com/planttheidea/fast-equals/pull/201) - Fixed `Error` comparisons ignoring own enumerable
  properties.
- [#201](https://github.com/planttheidea/fast-equals/pull/201) - Fixed `Error.cause` to compare by value and added
  circular reference tracking for errors.
- [#201](https://github.com/planttheidea/fast-equals/pull/201) - Fixed boxed `BigInt` values to compare by value rather
  than identity.
- [#201](https://github.com/planttheidea/fast-equals/pull/201) - Fixed `TypedArray` comparisons to treat `NaN` as equal
  to itself, matching SameValueZero semantics.

## 5.4.2

- [#202](https://github.com/planttheidea/fast-equals/pull/202) - Fixed `URL` comparisons ignoring query strings. Query
  parameter order remains insignificant, with repeated keys counted.
- [#202](https://github.com/planttheidea/fast-equals/pull/202) - Fixed `Error` comparisons ignoring own enumerable
  properties.
- [#202](https://github.com/planttheidea/fast-equals/pull/202) - Fixed `Error.cause` to compare by value and added
  circular reference tracking for errors.
- [#202](https://github.com/planttheidea/fast-equals/pull/202) - Fixed `TypedArray` comparisons to treat `NaN` as equal
  to itself, matching SameValueZero semantics.
- [#202](https://github.com/planttheidea/fast-equals/pull/202) - Use `length` instead of `byteLength` to bound
  `TypedArray` comparisons, avoiding redundant iterations on non-8-bit views.

## 6.0.2

- [#197](https://github.com/planttheidea/fast-equals/pull/197) - Remove transitive dependencies with security
  vulnerabilities

## 5.4.1

- [#198](https://github.com/planttheidea/fast-equals/pull/198) - Update build tools to improve consumer typings

## 6.0.1

- [#195](https://github.com/planttheidea/fast-equals/pull/195) - Use `.length` instead of `byteLength` for TypedArrays,
  which avoids V8 slow path on non-8-bit arrays
- [#195](https://github.com/planttheidea/fast-equals/pull/195) - Use `Uint8Array` instead of `Array` for
  `matchedIndices` storage for denser uninitialized loads
- [#195](https://github.com/planttheidea/fast-equals/pull/195) - Avoid unnecessary `concat` when no symbols exist on
  strict comparisons

## 6.0.0

### Breaking changes

- [#164](https://github.com/planttheidea/fast-equals/pull/164) - Drop UMD support and distribution of source maps (see
  [#161](https://github.com/planttheidea/fast-equals/pull/164) for reasoning)
- [#166](https://github.com/planttheidea/fast-equals/pull/166) - Remove `unsupportedTagComparators` object in favor of
  `getUnsupportedCustomComparator` method
- Add `sameValueEqual` method (`Object.is` with ponyfill for legacy environments) and make it the default number
  comparison (formerly used `sameValueZeroEqual`)
- [#170](https://github.com/planttheidea/fast-equals/pull/170) - Add `strictEqual` method for convenience and
  completeness

### Enhancements

- `BigInt` support added (uses same handlers as normal numbers)
- Faster!
- More flexibility for methods not included by default via `getUnsupportedCustomComparator`

## 5.4.0

- [#163](https://github.com/planttheidea/fast-equals/pull/163) - Fix handling of `TypedArray`-based checks, and add
  `areArrayBuffersEqual` and `areDataViewsEqual` to checks

## 5.3.4

- Update build infrastructure to ensure legacy types align with types built from source code

## 5.3.3

- [#147](https://github.com/planttheidea/fast-equals/pull/147) - Fix type resolution when using `Node16` as
  `moduleResolution` in TypeScript (fixes [#145](https://github.com/planttheidea/fast-equals/issues/145))

## 5.3.2

- [#154](https://github.com/planttheidea/fast-equals/pull/154) - Use include with `"files"` instead of exclude with
  `.npmignore` (Thanks [@43081j](https://github.com/43081j))
- [#155](https://github.com/planttheidea/fast-equals/pull/155) - Upgrade build dependencies to resolve security
  vulnerabilities

## 5.3.1

- [#153](https://github.com/planttheidea/fast-equals/pull/153) - Avoid publishing `.yarn` folder

## 5.3.0

- [#150](https://github.com/planttheidea/fast-equals/pull/150/files) - Add support for `unknownTagComparators` in custom
  configuration (thanks to @mrcljx for the idea)

## 5.2.2

- [#139](https://github.com/planttheidea/fast-equals/pull/139/files) - Add file extensions to type definition files to
  allow it to work in projects with `NodeNext` module resolution

## 5.2.1

### Bugfixes

- [#138](https://github.com/planttheidea/fast-equals/pull/138) - Actually fix reference to `src` code in `index.d.ts` by
  flattening types in file

## 5.2.0

### Enhancements

- Support Preact objects in equality comparison

### Bugfixes

- [#137](https://github.com/planttheidea/fast-equals/pull/137) - Fix circular React references in object comparisons

## 5.1.3

### Enhancements

- [#136](https://github.com/planttheidea/fast-equals/pull/136) - More than double speed of iterables (`Map` / `Set`)
  equality comparisons

### Maintenance

- [#135](https://github.com/planttheidea/fast-equals/pull/135) - Include `dequal` and `dequal/lite` in benchmark
  comparisons

## 5.1.2

### Maintenance

Re-release of `5.1.0` with correct pre-release setup.

## 5.1.1

**DO NOT USE**

This was an accidental pre-release when cleaning up release setup.

## 5.1.0

### Enhancements

- [#127](https://github.com/planttheidea/fast-equals/pull/127) - Add support for custom `Function` instance comparisons
  (resolves [#118](https://github.com/planttheidea/fast-equals/issues/118))
- [#128](https://github.com/planttheidea/fast-equals/pull/128) - Add support for `URL` instance comparisons (resolves
  [#121](https://github.com/planttheidea/fast-equals/issues/121))
- [#129](https://github.com/planttheidea/fast-equals/pull/129) - Add support for `Error` instance comparisons (resolves
  [#123](https://github.com/planttheidea/fast-equals/issues/123))
- [#130](https://github.com/planttheidea/fast-equals/pull/130) - Add support for custom `Number` instance comparisons
  (resolves [#112](https://github.com/planttheidea/fast-equals/issues/112))

### Bugfixes

- [#132](https://github.com/planttheidea/fast-equals/pull/126) - Fix `assert.deepEqual` check in benchmark (resolves
  [#125](https://github.com/planttheidea/fast-equals/issues/125))
- [#126](https://github.com/planttheidea/fast-equals/pull/132) - Export explicit types via `export type` (attempts to
  resolve [#114](https://github.com/planttheidea/fast-equals/issues/114))

## 5.0.1

### Bugfixes

- Fix reference to `metaOverride` in typings and documentation (holdover from temporary API in v5 beta)

## 5.0.0

### Breaking changes

#### `constructor` equality now required

To align with other implementations common in the community, but also to be more functionally correct, the two objects
being compared now must have equal `constructor`s.

#### `Map` / `Set` comparisons no longer support IE11

In previous verisons, `.forEach()` was used to ensure that support for `Symbol` was not required, as IE11 did not have
`Symbol` and therefore both `Map` and `Set` did not have iterator-based methods such as `.values()` or `.entries()`.
Since IE11 is no longer a supported browser, and support for those methods is present in all browsers and Node for quite
a while, the comparison has moved to use these methods. This results in a ~20% performance increase.

#### `createCustomEqual` contract has changed

To better facilitate strict comparisons, but also to allow for `meta` use separate from caching, the contract for
`createCustomEqual` has changed. See the [README documentation](./README.md#createcustomequal) for more details, but
froma high-level:

- `meta` is no longer passed through to equality comparators, but rather a general `state` object which contains `meta`
- `cache` now also lives on the `state` object, which allows for use of the `meta` property separate from but in
  parallel with the circular cache
- `equals` is now on `state`, which prevents the need to pass through the separate `isEqual` method for the equality
  comparator

#### `createCustomCircularEqual` has been removed

You can create a custom circular equality comparator through `createCustomEqual` now by providing `circular: true` to
the options.

#### Custom `meta` values are no longer passed at callsite

To use `meta` properties for comparisons, they must be returned in a `createState` method.

#### Deep links have changed

If you were deep-linking into a specific asset type (ESM / CJS / UMD), they have changed location.

**NOTE**: You may no longer need to deep-link, as [the build resolution has improved](#better-build-system-resolution).

### Enhancements

#### New "strict" comparators available

The following new comparators are available:

- `strictDeepEqual`
- `strictShallowEqual`
- `strictCircularDeepEqual`
- `strictCircularShallowEqual`

This will perform the same comparisons as their non-strict counterparts, but will verify additional properties
(non-enumerable properties on objects, keyed objects on `Array` / `Map` / `Set`) and that the descriptors for the
properties align.

#### `TypedArray` support

Support for comparing all typed array values is now supported, and you can provide a custom comparator via the new
`areTypedArraysEqual` option in the `createCustomEqual` configuration.

#### Better build system resolution

The library now leverages the `exports` property in the `package.json` to provide builds specific to your method of
consumption (ESM / CommonJS / UMD). There is still a minified UMD version available if you want to use it instead.

#### `arePrimitiveWrappersEqual` option added to `createCustomEqual` configuration

If you want a custom comparator for primitive wrappers (`new Boolean()` / `new Number()` / `new String()`) it is now
available.

## 4.0.3

- Remove unnecessary second strict equality check for objects in edge-case scenarios

## 4.0.2

- [#85](https://github.com/planttheidea/fast-equals/issues/85) - `createCustomCircularEqual` typing is incorrect

## 4.0.1

- [#81](https://github.com/planttheidea/fast-equals/issues/81) - Fix typing issues related to importing in `index.d.ts`
  file

## 4.0.0

### Breaking Changes

#### Certain ES2015 features are now required

In previous versions, there were automatic fallbacks for certain ES2015 features if they did not exist:

- [`RegExp.prototype.flags`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/RegExp/flags)
- [`WeakMap`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakMap)

Due to the omnipresence of support in both browser and NodeJS, these have been deprecated. There is still an option if
you require support for these legacy environments, however; see [`createCustomEqual`](./README.md#createcustomequal) and
[`createCustomCircularEqual`](./README.md#createcustomcircularequal) for more details.

#### `createCustomEqual` contract has changed

To allow more flexibility and customizability for a variety of edge cases, `createCustomEqual` now allows override of
specific type value comparisons in addition to the general comparator it did prior. See
[the documentation](./README.md#createcustomequal) for more details.

### Enhancements

#### `createCustomCircularEqual` added

Like `createCustomEqual`, it will create a custom equality comparator, with the exception that it will handle circular
references. See [the documentation](./README.md#createcustomcircularequal) for more details.

#### Cross-realm comparisons are now supported

Prior to `4.x.x.`, `instanceof` was used internally for checking of object classes, which only worked when comparing
objects from the same [Realm](https://262.ecma-international.org/6.0/#sec-code-realms). This has changed to instead use
an object's
[StringTag](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Symbol/toStringTag), which
is not realm-specific.

#### TypeScript typings improved

For better typing in edge-case scenarios like custom comparators with `meta` values, typings have been refactored for
accuracy and better narrow flow-through.

## 3.0.3

- Fix [#77](https://github.com/planttheidea/fast-equals/issues/73) - better circular object validation

## 3.0.2

- Fix [#73](https://github.com/planttheidea/fast-equals/issues/73) - support comparison of primitive wrappers
- [#76](https://github.com/planttheidea/fast-equals/pull/76) - improve speed and accuracy of `RegExp` comparison in
  modern environments

## 3.0.1

- Fix [#71](https://github.com/planttheidea/fast-equals/pull/71) - use generic types for better type flow-through

## 3.0.0

### Breaking changes

When creating a custom equality comparator via `createCustomEqual`, the equality method has an expanded contract:

```ts
// Before
type EqualityComparator = (objectA: any, objectB: any, meta: any) => boolean;

// After
type InternalEqualityComparator = (
  objectA: any,
  objectB: any,
  indexOrKeyA: any,
  indexOrKeyB: any,
  parentA: any,
  parentB: any,
  meta: any,
) => boolean;
```

If you have a custom equality comparator, you can ignore the differences by just passing additional `undefined`
parameters, or you can use the parameters to further improve / clarify the logic.

- Add [#57](https://github.com/planttheidea/fast-equals/pull/57) - support additional metadata for custom equality
  comparators

## 2.0.4

- Fix [#58](https://github.com/planttheidea/fast-equals/issues/58) - duplicate entries in `Map` / `Set` can create false
  equality success
- [#60](https://github.com/planttheidea/fast-equals/issues/60) - Add documentation for key equality of `Map` being a
  part of `deepEqual`

## 2.0.3

- Fix [#50](https://github.com/planttheidea/fast-equals/pull/50) - copy-pasta in cacheable check

## 2.0.2

- Optimize iterables comparisons to not double-iterate
- Optimize loop-based comparisons for speed
- Improve cache handling in circular handlers
- Improve stability of memory by reducing variable instantiation

## 2.0.1

- Fix [#41](https://github.com/planttheidea/fast-equals/pull/41) - prevent `.rpt2_cache` directory from being published
  for better CI environment support (thanks [@herberttn](https://github.com/herberttn))

## 2.0.0

### Breaking changes

- There are longer `fast-equals/es`, `fast-equals/lib`, `fast-equals/mjs` locations
  - Instead, there are 3 builds in `dist` for different consumption types:
    - `fast-equals.js` (UMD / `browser`)
    - `fast-equals.esm.js` (ESM / `module`)
    - `fast-equals.cjs.js` (CommonJS / `main`)
- There is no default export anymore, only the previously-existing named exports
  - To get all into a namespace, use `import * as fe from 'fast-equals`

### Updates

- Rewritten completely in TypeScript
- Improve speed of `Map` / `Set` comparisons
- Improve speed of React element comparisons

### Fixes

- Consider pure objects (`Object.create(null)`) to be plain objects
- Fix typings for `createCustomEqual`

## 1.6.3

- Check the size of the iterable before converting to arrays

## 1.6.2

- Fix [#23](https://github.com/planttheidea/fast-equals/issues/23) - false positives for map
- Replace `uglify` with `terser`
- Use `rollup` to build all the distributables (`main`, `module`, and `browser`)
  - Maintain `lib` and `es` transpilations in case consumers were deep-linking

## 1.6.1

- Upgrade to `babel@7`
- Add `"sideEffects": false` to `package.json` for better tree-shaking in `webpack`

## 1.6.0

- Add ESM support for NodeJS with separate [`.mjs` extension](https://nodejs.org/api/esm.html) exports

## 1.5.3

- Fix `Map` / `Set` comparison to not require order to match to be equal

## 1.5.2

- Improve speed of object comparison through custom `hasKey` method

## 1.5.1

- Fix lack of support for `unicode` and `sticky` RegExp flag checks

## 1.5.0

- Add [`circularDeepEqual`](README.md#circulardeepequal) and [`circularShallowEqual`](README.md#circularshallowequal)
  methods
- Add `meta` third parameter to `comparator` calls, for use with `createCustomEqual` method

## 1.4.1

- Fix issue where `lastIndex` was not being tested on `RegExp` objects

## 1.4.0

- Add support for comparing promise-like objects (strict equality only)

## 1.3.1

- Make `react` comparison more accurate, and a touch faster

## 1.3.0

- Add support for deep-equal comparisons between `react` elements
- Add comparison with `react-fast-compare`
- Use `rollup` for `dist` file builds

## 1.2.1

- Fix errors from TypeScript typings in strict mode (thanks [@HitoriSensei](https://github.com/HitoriSensei))

## 1.2.0

- Surface `isSameValueZero` as [`sameValueZeroEqual`](#samevaluezeroequal) option

## 1.1.0

- Add TypeScript typings (thanks [@josh-sachs](https://github.com/josh-sachs))

## 1.0.6

- Support invalid date equality via `isSameValueZero`

## 1.0.5

- Replace `isStrictlyEqual` with `isSameValueZero` to ensure that `shallowEqual` accounts for `NaN` equality

## 1.0.4

- Only check values when comparing `Set` objects (improves performance of `Set` check by ~12%)

## 1.0.3

- Make `Map` and `Set` comparisons more explicit

## 1.0.2

- Fix symmetrical comparison of iterables
- Reduce footprint

## 1.0.1

- Prevent babel transpilation of `typeof` into helper for faster runtime

## 1.0.0

- Initial release

```

```
