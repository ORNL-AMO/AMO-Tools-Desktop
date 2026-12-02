import { Settings } from '../../shared/models/settings';
import { getEnergySourceMarker, NamedScenarioSettings, uniqueEnergySourceMarkers } from './energy-source';

const fuel = (name: string): NamedScenarioSettings => ({ name, settings: { energySourceType: 'Fuel' } as Settings });
const steam = (name: string): NamedScenarioSettings => ({ name, settings: { energySourceType: 'Steam' } as Settings });

describe('getEnergySourceMarker', () => {
  it('marks a row only some scenarios use with their names and energy source', () => {
    expect(getEnergySourceMarker([fuel('Baseline')], 2)).toEqual({
      icon: 'fa-fire',
      energySource: 'Fuel-fired',
      scenarioNames: 'Baseline',
      label: 'Only used by Baseline (Fuel-fired)',
    });
  });

  it('names every scenario that uses the row and each distinct energy source', () => {
    const marker = getEnergySourceMarker([fuel('Baseline'), fuel('Scenario 1'), steam('Scenario 2')], 4);

    expect(marker.label).toBe('Only used by Baseline, Scenario 1, Scenario 2 (Fuel-fired, Steam-based)');
  });

  it('leaves a row every scenario or no scenario uses unmarked', () => {
    expect(getEnergySourceMarker([fuel('Baseline'), steam('Scenario 1')], 2)).toBeUndefined();
    expect(getEnergySourceMarker([], 2)).toBeUndefined();
  });
});

describe('uniqueEnergySourceMarkers', () => {
  it('keeps each marker once, in row order, skipping unmarked rows', () => {
    const baseline = getEnergySourceMarker([fuel('Baseline')], 2);
    const modification = getEnergySourceMarker([steam('Scenario 1')], 2);

    expect(uniqueEnergySourceMarkers([undefined, modification, baseline, { ...modification }])).toEqual([modification, baseline]);
  });
});
