import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createCustomEqual, deepEqual } from '../dist/es/index.mjs';

// A custom configuration retains the generic matching path, providing a baseline with the same
// recursive equality semantics as deepEqual. Build first: yarn build && node benchmark/deep-collections.js
const baseline = createCustomEqual({ createCustomConfig: () => ({}) });
const rounds = 5;
const results = [];

function measure(compare, a, b, iterations, expected) {
  let result;
  const start = performance.now();

  for (let i = 0; i < iterations; i++) {
    result = compare(a, b);
  }

  const elapsed = performance.now() - start;
  assert.equal(result, expected);

  return elapsed;
}

function calibrate(compare, a, b, expected) {
  let iterations = 1;

  while (iterations < 1048576 && measure(compare, a, b, iterations, expected) < 20) {
    iterations *= 2;
  }

  return iterations;
}

function median(values) {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

function createCollection(type, shape, size, order, unequal) {
  const entries = Array.from({ length: size }, (_, i) => {
    const key = shape === 'objects' || (shape === 'mixed' && i % 10 === 0) ? { id: i } : String(i);

    return type === 'Map' ? [key, { values: [i] }] : key;
  });

  if (unequal) {
    entries[size - 1] = type === 'Map' ? ['missing', { values: [size] }] : 'missing';
  }

  if (order === 'reversed') {
    entries.reverse();
  }

  return type === 'Map' ? new Map(entries) : new Set(entries);
}

for (const type of ['Map', 'Set']) {
  for (const shape of ['primitives', 'mixed', 'objects']) {
    // Object comparisons remain quadratic in the worst case; smaller controls keep this practical.
    const sizes = shape === 'primitives' ? [10, 100, 1000, 5000, 10000] : [10, 100, 1000];

    for (const size of sizes) {
      for (const order of ['same', 'reversed']) {
        // Include late mismatches for the optimized workload as well as equal collections.
        for (const unequal of shape === 'primitives' ? [false, true] : [false]) {
          const a = createCollection(type, shape, size, 'same', false);
          const b = createCollection(type, shape, size, order, unequal);
          const expected = !unequal;

          for (let i = 0; i < 10; i++) {
            assert.equal(baseline(a, b), expected);
            assert.equal(deepEqual(a, b), expected);
          }

          const iterations = {
            baseline: calibrate(baseline, a, b, expected),
            optimized: calibrate(deepEqual, a, b, expected),
          };
          const samples = { baseline: [], optimized: [] };

          for (let round = 0; round < rounds; round++) {
            for (const name of round % 2 ? ['optimized', 'baseline'] : ['baseline', 'optimized']) {
              samples[name].push(
                measure(name === 'baseline' ? baseline : deepEqual, a, b, iterations[name], expected)
                  / iterations[name],
              );
            }
          }

          const baselineMs = median(samples.baseline);
          const optimizedMs = median(samples.optimized);

          results.push({
            type,
            shape,
            size,
            order,
            equal: expected,
            baselineMs,
            optimizedMs,
            speedup: baselineMs / optimizedMs,
            iterations,
            samples,
          });
        }
      }
    }
  }
}

console.log(JSON.stringify({ node: process.version, rounds, results }, null, 2));
