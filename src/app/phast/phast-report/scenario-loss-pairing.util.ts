/**
 * A modification saved by the rebuilt Process Heating module can remove, add or reorder loss items, which it matches
 * to the baseline's by `id`. Legacy items may have no ids and always stay in the baseline's order.
 * @template T a loss item
 * @param baselineItem the baseline's loss item
 * @param baselineIndex the baseline item's position
 * @param modificationItems the modification's items of the same loss type
 * @returns the modification's matching item, or undefined when it has none
 */
export function findModificationLoss<T extends { id?: string }>(baselineItem: T, baselineIndex: number, modificationItems: T[] | undefined): T | undefined {
  if (baselineItem.id && modificationItems?.every(item => item.id)) {
    return modificationItems.find(item => item.id === baselineItem.id);
  }
  return modificationItems?.[baselineIndex];
}

export interface ScenarioLossRow<T> {
  /** undefined when only modifications hold this loss type */
  baseline: T | undefined;
  /** each modification's matching item, or undefined when it has none */
  modifications: Array<T | undefined>;
}

/**
 * Rows for a loss type's report table. A modification on a different energy source than its baseline can hold a loss
 * type the baseline doesn't; those items have no baseline counterpart, so they pair with each other by position.
 * @template T a loss item
 * @param baselineItems the baseline's items of the loss type
 * @param modificationItems each modification's items of the same loss type
 * @returns one row per baseline item, or per position among the modifications' items when the baseline has none
 */
export function pairScenarioLosses<T extends { id?: string }>(baselineItems: T[] | undefined, modificationItems: Array<T[] | undefined>): Array<ScenarioLossRow<T>> {
  if (baselineItems?.length) {
    return baselineItems.map((item, index) => ({
      baseline: item,
      modifications: modificationItems.map(items => findModificationLoss(item, index, items)),
    }));
  }
  const rowCount = Math.max(0, ...modificationItems.map(items => items?.length ?? 0));
  return Array.from({ length: rowCount }, (_, index) => ({ baseline: undefined, modifications: modificationItems.map(items => items?.[index]) }));
}
