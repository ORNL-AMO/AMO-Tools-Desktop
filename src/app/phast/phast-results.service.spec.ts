import { Settings } from '../shared/models/settings';
import { PhastResultsService } from './phast-results.service';
import { EAF_SETTINGS, FUEL_FIRED_SETTINGS } from './phast-report/switched-scenarios.fixture';

describe('PhastResultsService.getAnyScenarioResultCategories', () => {
  // Result categories depend on settings only, so no injected service is used
  const service = new (PhastResultsService as unknown as new () => PhastResultsService)();

  it('keeps a single scenario\'s categories', () => {
    expect(service.getAnyScenarioResultCategories([FUEL_FIRED_SETTINGS])).toEqual(service.getResultCategories(FUEL_FIRED_SETTINGS));
  });

  it('shows a category when any scenario uses it', () => {
    const categories = service.getAnyScenarioResultCategories([FUEL_FIRED_SETTINGS, EAF_SETTINGS]);

    expect(categories.showFlueGas).toBeTrue();
    expect(categories.showSlag).toBeTrue();
    expect(categories.showElectricalDelivered).toBeTrue();
    expect(categories.showSystemEff).toBeFalse();
  });

  it('does not change the per-scenario categories it combines', () => {
    service.getAnyScenarioResultCategories([FUEL_FIRED_SETTINGS, { energySourceType: 'Steam' } as Settings]);

    expect(service.getResultCategories(FUEL_FIRED_SETTINGS).showSystemEff).toBeFalse();
  });
});
