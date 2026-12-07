import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createCustomEqual, sameValueEqual, shallowEqual } from '../dist/es/index.mjs';

const baseline = process.argv[2]
  ? (await import(pathToFileURL(resolve(process.argv[2])).href)).shallowEqual
  : createCustomEqual({ createInternalComparator: () => sameValueEqual });
const iterations = 5;
const rounds = 5;
const results = [];

function measure(compare, a, b) {
  const start = performance.now();

  for (let i = 0; i < iterations; i++) {
    assert.equal(compare(a, b), true);
  }

  return (performance.now() - start) / iterations;
}

function median(values) {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

for (const size of [1000, 5000, 10000]) {
  const entries = Array.from({ length: size }, (_, i) => [String(i), i]);

  for (const order of ['same', 'reversed']) {
    const a = new Map(entries);
    const b = new Map(order === 'same' ? entries : [...entries].reverse());

    for (let i = 0; i < 5; i++) {
      assert.equal(baseline(a, b), true);
      assert.equal(shallowEqual(a, b), true);
    }

    const samples = { baseline: [], optimized: [] };

    for (let round = 0; round < rounds; round++) {
      for (const name of round % 2 ? ['optimized', 'baseline'] : ['baseline', 'optimized']) {
        samples[name].push(measure(name === 'baseline' ? baseline : shallowEqual, a, b));
      }
    }

    const baselineMs = median(samples.baseline);
    const optimizedMs = median(samples.optimized);

    results.push({ size, order, baselineMs, optimizedMs, speedup: baselineMs / optimizedMs, samples });
  }
}

console.log(JSON.stringify({ node: process.version, iterations, rounds, results }, null, 2));
