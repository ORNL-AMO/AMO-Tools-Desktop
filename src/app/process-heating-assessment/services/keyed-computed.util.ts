import { computed, CreateComputedOptions, Signal } from '@angular/core';

/** `compute` and the reader `keyedComputed` returns share this shape: key parts in, value out. */
type KeyedRead<KeyParts extends readonly string[], Value> = (...keyParts: KeyParts) => Value;

/**
 * A `computed` that takes arguments. Each distinct set of key parts gets its own `computed`, created on first read,
 * so a consumer that reads one key depends only on the signals that key read.
 *
 * Entries are never removed, so key parts should come from a small, bounded set such as scenarios and loss keys.
 *
 * @example
 * const readLoss = keyedComputed(
 *   (scenario: AssessmentScenario, lossKey: keyof Losses) => scenarioPhast(scenario)?.losses?.[lossKey],
 *   { equal: isEqual },
 * );
 * readLoss('baseline', 'wallLosses'); // consumers update only when the baseline's wall losses change
 *
 * @template KeyParts the reader's arguments, joined with ':' into the cache key, so no part may contain ':'
 * @template Value the value `compute` returns for one key
 * @param compute builds one key's value; the signals it reads become that key's dependencies
 * @param options passed to each key's `computed`, such as `equal`
 * @returns a reader that takes the same arguments as `compute`
 */
export function keyedComputed<KeyParts extends readonly string[], Value>(
  compute: KeyedRead<KeyParts, Value>,
  options?: CreateComputedOptions<Value>,
): KeyedRead<KeyParts, Value> {
  const computedByKey = new Map<string, Signal<Value>>();
  return (...keyParts: KeyParts) => {
    const cacheKey = keyParts.join(':');
    let keyComputed = computedByKey.get(cacheKey);
    if (!keyComputed) {
      keyComputed = computed(() => compute(...keyParts), options);
      computedByKey.set(cacheKey, keyComputed);
    }
    return keyComputed();
  };
}
