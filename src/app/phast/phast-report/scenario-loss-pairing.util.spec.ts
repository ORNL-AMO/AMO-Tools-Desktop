import { WallLoss } from '../../shared/models/phast/losses/wallLoss';
import { findModificationLoss, pairScenarioLosses } from './scenario-loss-pairing.util';

const wall = (id: string | undefined, name: string): WallLoss => ({ id, name } as WallLoss);

describe('findModificationLoss', () => {
  it('matches by id, whatever the modification\'s order', () => {
    const modificationItems = [wall('b', 'B'), wall('a', 'A')];

    expect(findModificationLoss(wall('a', 'A'), 0, modificationItems)).toBe(modificationItems[1]);
  });

  it('finds nothing for a baseline item the modification removed', () => {
    expect(findModificationLoss(wall('a', 'A'), 0, [wall('b', 'B')])).toBeUndefined();
    expect(findModificationLoss(wall('a', 'A'), 0, undefined)).toBeUndefined();
  });

  it('matches by position when items have no ids, as legacy saved them', () => {
    const modificationItems = [wall(undefined, 'First'), wall(undefined, 'Second')];

    expect(findModificationLoss(wall(undefined, 'Second'), 1, modificationItems)).toBe(modificationItems[1]);
    expect(findModificationLoss(wall('a', 'A'), 0, modificationItems)).toBe(modificationItems[0]);
  });
});

describe('pairScenarioLosses', () => {
  it('lists one row per baseline item, with each modification\'s match', () => {
    const baseline = [wall('a', 'A'), wall('b', 'B')];
    const modification = [wall('b', 'B2'), wall('a', 'A2')];

    const rows = pairScenarioLosses(baseline, [modification, undefined]);

    expect(rows.map(row => row.baseline)).toEqual(baseline);
    expect(rows[0].modifications).toEqual([modification[1], undefined]);
    expect(rows[1].modifications).toEqual([modification[0], undefined]);
  });

  it('lists a loss type only modifications hold by position, with no baseline item', () => {
    const first = [wall('x', 'X'), wall('y', 'Y')];
    const second = [wall('z', 'Z')];

    const rows = pairScenarioLosses(undefined, [first, undefined, second]);

    expect(rows).toEqual([
      { baseline: undefined, modifications: [first[0], undefined, second[0]] },
      { baseline: undefined, modifications: [first[1], undefined, undefined] },
    ]);
  });

  it('lists nothing when no scenario holds the loss type', () => {
    expect(pairScenarioLosses([], [[], undefined])).toEqual([]);
  });
});
