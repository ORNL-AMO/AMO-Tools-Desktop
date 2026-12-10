import { ConvertUnitsService } from '../../shared/convert-units/convert-units.service';
import { ConvertValue } from '../../shared/convert-units/ConvertValue';
import { PHAST, PhastResults } from '../../shared/models/phast/phast';
import { Settings } from '../../shared/models/settings';
import { withEnergySource } from '../../process-heating-assessment/services/scenario-settings.util';
import { Co2SavingsPhastService } from '../losses/operations/co2-savings-phast/co2-savings-phast.service';
import { PhastResultsService } from '../phast-results.service';
import { PhastService } from '../phast.service';
import { ExecutiveSummaryService } from './executive-summary.service';

describe('ExecutiveSummaryService.getSummary', () => {
  const HOURS = 8000;
  let service: ExecutiveSummaryService;

  function buildPhast(): PHAST {
    return {
      losses: {},
      operatingHours: { hoursPerYear: HOURS },
      operatingCosts: { fuelCost: 5, steamCost: 7, electricityCost: 0.1 },
    } as PHAST;
  }

  beforeEach(() => {
    const phastService = jasmine.createSpyObj<PhastService>('PhastService', ['sumChargeMaterialFeedRate']);
    phastService.sumChargeMaterialFeedRate.and.returnValue(0);
    service = new ExecutiveSummaryService(
      phastService,
      jasmine.createSpyObj<PhastResultsService>('PhastResultsService', ['getResults']),
      new ConvertUnitsService(),
      jasmine.createSpyObj<Co2SavingsPhastService>('Co2SavingsPhastService', ['setCo2EmissionsResults']),
    );
  });

  it('prices a fuel baseline at its fuel cost and a modification switched to electricity at its electricity cost', () => {
    const settings = { energySourceType: 'Fuel', energyResultUnit: 'MMBtu', unitsOfMeasure: 'Imperial', currency: '$' } as Settings;
    const modificationSettings = withEnergySource(settings, { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' });
    const baseline = buildPhast();
    const modification = buildPhast();

    const baselineSummary = service.getSummary(baseline, false, settings, baseline, undefined, { grossHeatInput: 10 } as PhastResults);
    const modificationSummary = service.getSummary(modification, true, modificationSettings, baseline, baselineSummary,
      { grossHeatInput: 4, electricalHeatDelivered: 4 } as PhastResults);

    const electricityKwh = new ConvertValue(4, 'MMBtu', 'kWh').convertedValue * HOURS;
    expect(baselineSummary.annualCost).toBeCloseTo(10 * HOURS * 5, 4);
    expect(modificationSummary.annualCost).toBeCloseTo(electricityKwh * 0.1, 4);
    expect(modificationSummary.annualCostSavings).toBeCloseTo(10 * HOURS * 5 - electricityKwh * 0.1, 4);
    expect(modificationSummary.annualEnergySavings).toBeCloseTo((10 - 4) * HOURS, 4);
  });

  it('prices a steam baseline at its steam cost and a modification switched to Custom Electrotechnology by its gross heat input', () => {
    const settings = { energySourceType: 'Steam', energyResultUnit: 'MMBtu', unitsOfMeasure: 'Imperial', currency: '$' } as Settings;
    const modificationSettings = withEnergySource(settings, { energySourceType: 'Electricity', furnaceType: 'Custom Electrotechnology' });
    const baseline = buildPhast();
    const modification = buildPhast();

    const baselineSummary = service.getSummary(baseline, false, settings, baseline, undefined, { grossHeatInput: 10 } as PhastResults);
    const modificationSummary = service.getSummary(modification, true, modificationSettings, baseline, baselineSummary, { grossHeatInput: 6 } as PhastResults);

    expect(baselineSummary.annualCost).toBeCloseTo(10 * HOURS * 7, 4);
    expect(modificationSummary.annualCost).toBeCloseTo(new ConvertValue(6, 'MMBtu', 'kWh').convertedValue * HOURS * 0.1, 4);
  });

  it('prices an electric assessment already in kWh unchanged', () => {
    const settings = { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared', energyResultUnit: 'kWh', unitsOfMeasure: 'Imperial', currency: '$' } as Settings;
    const phast = buildPhast();

    const summary = service.getSummary(phast, false, settings, phast, undefined, { grossHeatInput: 500, electricalHeatDelivered: 400 } as PhastResults);

    expect(summary.annualCost).toBeCloseTo(400 * HOURS * 0.1, 4);
  });
});
