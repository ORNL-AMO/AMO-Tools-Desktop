import { PHAST } from '../models/phast';
import { ProcessHeatingModification } from '../models/modification';
import { WallLoss } from '../../shared/models/phast/losses/wallLoss';
import { FlueGas } from '../../shared/models/phast/losses/flueGas';
import { AuxiliaryEquipmentItem } from '../../shared/models/phast/auxEquipment';
import { pairLossEntriesForPhast, propagateAuxiliaryEquipmentChange, propagateLossListChange } from './loss-pairing.util';

const wall = (id: string, surfaceArea = 100): WallLoss => ({ id, name: id, surfaceArea });

function modification(id: string, wallLosses: WallLoss[] | undefined): ProcessHeatingModification {
  return { id, scenarioOverrides: { name: id, losses: { wallLosses } } } as ProcessHeatingModification;
}

function wallIds(phast: PHAST, scenario: string): string[] {
  const losses = scenario === 'baseline'
    ? phast.losses
    : (phast.modifications as ProcessHeatingModification[]).find(mod => mod.id === scenario).scenarioOverrides.losses;
  return (losses.wallLosses ?? []).map(loss => loss.id);
}

describe('propagateLossListChange', () => {
  let phast: PHAST;

  beforeEach(() => {
    phast = {
      losses: { wallLosses: [wall('w1')] },
      modifications: [modification('mod-1', [wall('w1', 50)]), modification('mod-2', [wall('w1', 60)])],
    };
  });

  it('copies an entry added to the baseline to the end of every modification', () => {
    const added = wall('w2', 200);

    const result = propagateLossListChange(phast, 'baseline', 'wallLosses', [wall('w1'), added]);

    expect(wallIds(result, 'mod-1')).toEqual(['w1', 'w2']);
    expect(wallIds(result, 'mod-2')).toEqual(['w1', 'w2']);
    const copy = (result.modifications[0] as ProcessHeatingModification).scenarioOverrides.losses.wallLosses[1];
    expect(copy).toEqual(added);
    expect(copy).not.toBe(added);
  });

  it('copies an entry added in a modification to the baseline and the other modifications, keeping their own values', () => {
    const result = propagateLossListChange(phast, 'mod-1', 'wallLosses', [wall('w1', 50), wall('w2', 300)]);

    expect(wallIds(result, 'baseline')).toEqual(['w1', 'w2']);
    expect(wallIds(result, 'mod-2')).toEqual(['w1', 'w2']);
    expect(result.losses.wallLosses.map(loss => loss.surfaceArea)).toEqual([100, 300]);
    expect((result.modifications[1] as ProcessHeatingModification).scenarioOverrides.losses.wallLosses[0].surfaceArea).toBe(60);
  });

  it('removes an entry removed in a modification from every scenario', () => {
    phast = propagateLossListChange(phast, 'baseline', 'wallLosses', [wall('w1'), wall('w2')]);

    const result = propagateLossListChange(phast, 'mod-2', 'wallLosses', [wall('w2')]);

    expect(wallIds(result, 'baseline')).toEqual(['w2']);
    expect(wallIds(result, 'mod-1')).toEqual(['w2']);
    expect(wallIds(result, 'mod-2')).toEqual(['w2']);
  });

  it('leaves other scenarios untouched when the write only edits values', () => {
    const result = propagateLossListChange(phast, 'mod-1', 'wallLosses', [wall('w1', 75)]);

    expect(result.losses).toBe(phast.losses);
    expect(result.modifications[1]).toBe(phast.modifications[1]);
    expect((result.modifications[0] as ProcessHeatingModification).scenarioOverrides.losses.wallLosses[0].surfaceArea).toBe(75);
  });

  it('does not write to a modification that reads the baseline lists', () => {
    const followsBaseline = { id: 'mod-3', scenarioOverrides: { name: 'mod-3' } } as ProcessHeatingModification;
    phast = { ...phast, modifications: [...phast.modifications, followsBaseline] };

    const result = propagateLossListChange(phast, 'baseline', 'wallLosses', [wall('w1'), wall('w2')]);

    expect(result.modifications[2]).toBe(followsBaseline);
  });

  it('returns the same data for an unknown modification', () => {
    expect(propagateLossListChange(phast, 'missing', 'wallLosses', [])).toBe(phast);
  });
});

describe('pairLossEntriesForPhast', () => {
  it('appends a copy of every missing entry to each scenario, without moving the entries it already has', () => {
    const phast: PHAST = {
      losses: { wallLosses: [wall('w1'), wall('w2')] },
      modifications: [modification('mod-1', [wall('w3', 30), wall('w1', 10)]), modification('mod-2', [wall('w2', 20)])],
    };

    const result = pairLossEntriesForPhast(phast);

    expect(wallIds(result, 'baseline')).toEqual(['w1', 'w2', 'w3']);
    expect(wallIds(result, 'mod-1')).toEqual(['w3', 'w1', 'w2']);
    expect(wallIds(result, 'mod-2')).toEqual(['w2', 'w1', 'w3']);
    const mod1 = (result.modifications[0] as ProcessHeatingModification).scenarioOverrides.losses.wallLosses;
    expect(mod1.map(loss => loss.surfaceArea)).toEqual([30, 10, 100]);
    expect(result.losses.wallLosses[2].surfaceArea).toBe(30);
  });

  it('returns the same reference when every loss type is already paired', () => {
    const phast: PHAST = {
      losses: { wallLosses: [wall('w1')] },
      modifications: [modification('mod-1', [wall('w1', 50)])],
    };

    expect(pairLossEntriesForPhast(phast)).toBe(phast);
  });

  it('returns the same reference when no modification has its own lists', () => {
    const phast: PHAST = { losses: { wallLosses: [wall('w1')] }, modifications: [{ id: 'mod-1', scenarioOverrides: {} } as ProcessHeatingModification] };

    expect(pairLossEntriesForPhast(phast)).toBe(phast);
  });
});

describe('position-paired loss types (first entry only)', () => {
  const flueGas = (id: string, flueGasTemperature: number): FlueGas => ({ id, flueGasByVolume: { flueGasTemperature } });

  function flueGasModification(id: string, entries: FlueGas[]): ProcessHeatingModification {
    return { id, scenarioOverrides: { name: id, losses: { flueGasLosses: entries } } } as ProcessHeatingModification;
  }

  function flueGasLosses(phast: PHAST, index: number): FlueGas[] {
    return (phast.modifications[index] as ProcessHeatingModification).scenarioOverrides.losses.flueGasLosses;
  }

  it('re-keys a modification\'s existing entry when the baseline adds one, instead of adding a second entry', () => {
    const phast: PHAST = { losses: { flueGasLosses: [] }, modifications: [flueGasModification('mod-1', [flueGas('B', 500)])] };

    const result = propagateLossListChange(phast, 'baseline', 'flueGasLosses', [flueGas('A', 400)]);

    expect(flueGasLosses(result, 0)).toEqual([flueGas('A', 500)]);
  });

  it('re-keys a modification\'s entry to the baseline\'s on open, keeping its values', () => {
    const phast: PHAST = { losses: { flueGasLosses: [flueGas('A', 400)] }, modifications: [flueGasModification('mod-1', [flueGas('B', 500)])] };

    const result = pairLossEntriesForPhast(phast);

    expect(result.losses.flueGasLosses).toBe(phast.losses.flueGasLosses);
    expect(flueGasLosses(result, 0)).toEqual([flueGas('A', 500)]);
  });

  it('gives every scenario one entry on open when only modifications had one', () => {
    const phast: PHAST = {
      losses: { flueGasLosses: [] },
      modifications: [flueGasModification('mod-1', [flueGas('B', 500)]), flueGasModification('mod-2', [flueGas('C', 600)])],
    };

    const result = pairLossEntriesForPhast(phast);

    expect(result.losses.flueGasLosses).toEqual([flueGas('B', 500)]);
    expect(flueGasLosses(result, 0)).toEqual([flueGas('B', 500)]);
    expect(flueGasLosses(result, 1)).toEqual([flueGas('B', 600)]);
  });

  it('never gives two entries in one list the same id on open when an id sits at different positions', () => {
    const phast: PHAST = {
      losses: { flueGasLosses: [flueGas('A', 400)] },
      modifications: [
        flueGasModification('mod-1', [flueGas('B', 500), flueGas('A', 510)]),
        flueGasModification('mod-2', [flueGas('C', 600), flueGas('D', 610)]),
      ],
    };

    const result = pairLossEntriesForPhast(phast);

    expect(result.losses.flueGasLosses).toEqual([flueGas('A', 400), flueGas('B', 500), flueGas('D', 610)]);
    expect(flueGasLosses(result, 0)).toEqual([flueGas('B', 500), flueGas('A', 510), flueGas('D', 610)]);
    expect(flueGasLosses(result, 1)).toEqual([flueGas('A', 600), flueGas('D', 610), flueGas('B', 500)]);
  });
});

describe('propagateAuxiliaryEquipmentChange', () => {
  const equipment = (id: string, units = 1): AuxiliaryEquipmentItem => ({ id, name: id, units } as AuxiliaryEquipmentItem);

  function equipmentModification(id: string, auxiliaryEquipment: AuxiliaryEquipmentItem[] | undefined): ProcessHeatingModification {
    return { id, scenarioOverrides: { name: id, auxiliaryEquipment } } as ProcessHeatingModification;
  }

  function equipmentIds(phast: PHAST, scenario: string): string[] | undefined {
    const items = scenario === 'baseline'
      ? phast.auxiliaryEquipment
      : (phast.modifications as ProcessHeatingModification[]).find(mod => mod.id === scenario).scenarioOverrides.auxiliaryEquipment;
    return items?.map(item => item.id);
  }

  let phast: PHAST;

  beforeEach(() => {
    phast = {
      auxiliaryEquipment: [equipment('a1')],
      modifications: [equipmentModification('mod-1', [equipment('a1', 2)]), equipmentModification('mod-2', [equipment('a1', 3)])],
    };
  });

  it('copies equipment added to the baseline to every modification', () => {
    const added = equipment('a2', 5);

    const result = propagateAuxiliaryEquipmentChange(phast, 'baseline', [equipment('a1'), added]);

    expect(equipmentIds(result, 'mod-1')).toEqual(['a1', 'a2']);
    expect(equipmentIds(result, 'mod-2')).toEqual(['a1', 'a2']);
    const copy = (result.modifications[0] as ProcessHeatingModification).scenarioOverrides.auxiliaryEquipment[1];
    expect(copy).toEqual(added);
    expect(copy).not.toBe(added);
  });

  it('copies equipment added in a modification to the baseline and the other modifications, keeping their own values', () => {
    const result = propagateAuxiliaryEquipmentChange(phast, 'mod-1', [equipment('a1', 2), equipment('a2')]);

    expect(equipmentIds(result, 'baseline')).toEqual(['a1', 'a2']);
    expect(equipmentIds(result, 'mod-2')).toEqual(['a1', 'a2']);
    expect((result.modifications[1] as ProcessHeatingModification).scenarioOverrides.auxiliaryEquipment[0].units).toBe(3);
  });

  it('removes equipment removed in any scenario from every scenario', () => {
    const result = propagateAuxiliaryEquipmentChange(phast, 'mod-2', []);

    expect(equipmentIds(result, 'baseline')).toEqual([]);
    expect(equipmentIds(result, 'mod-1')).toEqual([]);
  });

  it('does not give a list to a modification that reads the baseline equipment', () => {
    phast.modifications = [equipmentModification('mod-1', undefined)];

    const result = propagateAuxiliaryEquipmentChange(phast, 'baseline', [equipment('a1'), equipment('a2')]);

    expect(result.modifications[0]).toBe(phast.modifications[0]);
  });

  it('gives a modification its own copy of the baseline list without changing other scenarios', () => {
    phast.modifications = [equipmentModification('mod-1', undefined), equipmentModification('mod-2', [equipment('a1', 3)])];

    const result = propagateAuxiliaryEquipmentChange(phast, 'mod-1', [equipment('a1')]);

    expect(equipmentIds(result, 'mod-1')).toEqual(['a1']);
    expect(result.auxiliaryEquipment).toBe(phast.auxiliaryEquipment);
    expect(result.modifications[1]).toBe(phast.modifications[1]);
  });

  it('returns the same data for an unknown modification', () => {
    expect(propagateAuxiliaryEquipmentChange(phast, 'missing', [])).toBe(phast);
  });
});
