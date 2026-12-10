import { Settings } from '../../shared/models/settings';
import { PHAST } from '../models/phast';
import { scenarioSettingsFor, withEnergySource } from './scenario-settings.util';

describe('scenarioSettingsFor', () => {
  const settings = { energySourceType: 'Fuel', unitsOfMeasure: 'Imperial' } as Settings;
  const phast = {
    modifications: [{ id: 'electric', energySource: { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' } }, { id: 'same' }],
  } as unknown as PHAST;

  it('returns the assessment settings for the baseline and for a modification without its own energy source', () => {
    expect(scenarioSettingsFor(settings, phast, 'baseline')).toBe(settings);
    expect(scenarioSettingsFor(settings, phast, 'same')).toBe(settings);
  });

  it("applies a modification's own energy source", () => {
    expect(scenarioSettingsFor(settings, phast, 'electric')).toEqual(jasmine.objectContaining({
      energySourceType: 'Electricity', furnaceType: 'Electrical Infrared', unitsOfMeasure: 'Imperial',
    }));
  });
});

describe('withEnergySource', () => {
  const settings = { energySourceType: 'Fuel', energyResultUnit: 'MMBtu' } as Settings;

  it('returns the same settings when the modification has no energy source of its own', () => {
    expect(withEnergySource(settings, undefined)).toBe(settings);
  });

  it('applies the energy source and keeps the other settings', () => {
    const switched = withEnergySource(settings, { energySourceType: 'Electricity', furnaceType: 'Custom Electrotechnology', customFurnaceName: 'Kiln' });

    expect(switched).toEqual(jasmine.objectContaining({
      energySourceType: 'Electricity', furnaceType: 'Custom Electrotechnology', customFurnaceName: 'Kiln', energyResultUnit: 'MMBtu',
    }));
    expect(settings.energySourceType).toBe('Fuel');
  });
});
