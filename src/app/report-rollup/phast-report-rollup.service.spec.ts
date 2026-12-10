import { ConvertUnitsService } from '../shared/convert-units/convert-units.service';
import { Assessment } from '../shared/models/assessment';
import { ExecutiveSummary, PHAST, PhastResults } from '../shared/models/phast/phast';
import { Settings } from '../shared/models/settings';
import { ExecutiveSummaryService } from '../phast/phast-report/executive-summary.service';
import { buildSwitchedPhast, EAF_SETTINGS, ELECTRIC_ARC_FURNACE, ELECTRIC_INFRARED, FUEL_FIRED_SETTINGS } from '../phast/phast-report/switched-scenarios.fixture';
import { ConvertValue } from '../shared/convert-units/ConvertValue';
import { PhastResultsService } from '../phast/phast-results.service';
import { PhastReportRollupService } from './phast-report-rollup.service';
import { ReportItem } from './report-rollup-models';

describe('PhastReportRollupService', () => {
  let service: PhastReportRollupService;
  let executiveSummaryService: jasmine.SpyObj<ExecutiveSummaryService>;
  let phastResultsService: jasmine.SpyObj<PhastResultsService>;
  let phast: PHAST;
  let item: ReportItem;

  beforeEach(() => {
    phast = { ...buildSwitchedPhast(ELECTRIC_INFRARED), setupDone: true };
    item = { assessment: { id: 1, name: 'Furnace', phast } as Assessment, settings: FUEL_FIRED_SETTINGS };
    executiveSummaryService = jasmine.createSpyObj<ExecutiveSummaryService>('ExecutiveSummaryService', ['getSummary']);
    executiveSummaryService.getSummary.and.callFake((scenario: PHAST) => scenario === phast
      ? { annualCost: 400, annualEnergyUsed: 80000, annualEnergySavings: 0 } as ExecutiveSummary
      : { annualCost: 100, annualCostSavings: 300, annualEnergyUsed: 16000, annualEnergySavings: 64000 } as ExecutiveSummary);
    phastResultsService = jasmine.createSpyObj<PhastResultsService>('PhastResultsService', ['getResults']);
    phastResultsService.getResults.and.callFake((scenario: PHAST) => scenario === phast
      ? { grossHeatInput: 10 } as PhastResults
      : { grossHeatInput: 2, electricalHeatDelivered: 2, energyInputHeatDelivered: 0, totalExhaustGas: 0 } as PhastResults);
    service = new PhastReportRollupService(executiveSummaryService, phastResultsService, new ConvertUnitsService());
  });

  function selectCheapest(): void {
    service.phastAssessments.next([item]);
    service.setAllPhastResults([item]);
    service.initPhastCompare();
    service.setPhastResultsFromSelected(service.selectedPhasts.value);
  }

  const modificationPhast = () => phast.modifications[0].phast;

  it('summarizes each modification with its own energy source', () => {
    service.setAllPhastResults([item]);

    const [, , settings] = executiveSummaryService.getSummary.calls.allArgs().find(([scenario]) => scenario === modificationPhast());
    expect(settings).toEqual(jasmine.objectContaining({ ...ELECTRIC_INFRARED, energyResultUnit: 'MMBtu' }));
  });

  it('selects a switched modification, so the furnace summary no longer shows the baseline as the modification', () => {
    selectCheapest();

    const [selected] = service.selectedPhasts.value;
    expect(selected.selectedIndex).toBe(0);
    expect(selected.modification).toBe(modificationPhast());
    expect(selected.modificationSettings).toEqual(jasmine.objectContaining(ELECTRIC_INFRARED));
    expect(selected.settings).toBe(FUEL_FIRED_SETTINGS);
  });

  it('calculates the selected modification with its own settings and keeps them for the rollup tables', () => {
    selectCheapest();

    const [result] = service.selectedPhastResults;
    expect(phastResultsService.getResults).toHaveBeenCalledWith(modificationPhast(), result.modificationSettings);
    expect(result.modificationSettings).toEqual(jasmine.objectContaining(ELECTRIC_INFRARED));
    expect(result.modificationPhast).toBe(modificationPhast());
  });

  it('keeps the baseline\'s settings when the baseline is picked as the modification', () => {
    selectCheapest();

    service.updateSelectedPhasts(item, -1);

    expect(service.selectedPhasts.value[0].modificationSettings).toBe(FUEL_FIRED_SETTINGS);
  });

  it('counts the switched modification\'s annual electricity as electricity and the rest of the baseline\'s energy as fuel', () => {
    selectCheapest();

    service.setTotals({ phastRollupUnit: 'MMBtu' } as Settings);

    const annualElectricity = 2 * 8000;
    expect(service.totals.electricityEnergy).toBeCloseTo(annualElectricity, 6);
    expect(service.totals.fuelEnergy).toBeCloseTo(80000 - annualElectricity, 6);
    expect(service.totals.totalEnergy).toBeCloseTo(annualElectricity, 6);
    expect(service.totals.energySavingsPotential).toBeCloseTo(64000, 6);
    expect(service.totals.savingPotential).toBe(300);
  });

  it('counts a switched EAF modification\'s electricity from kWh, whatever the baseline\'s energy result unit', () => {
    phast = { ...buildSwitchedPhast(ELECTRIC_ARC_FURNACE), setupDone: true };
    item = { assessment: { id: 1, name: 'Furnace', phast } as Assessment, settings: FUEL_FIRED_SETTINGS };
    phastResultsService.getResults.and.callFake((scenario: PHAST) => scenario === phast
      ? { grossHeatInput: 10 } as PhastResults
      : { annualEAFResults: { electricEnergyUsed: 1000000, totalFuelEnergyUsed: 5 } } as PhastResults);
    selectCheapest();

    service.setTotals({ phastRollupUnit: 'MMBtu' } as Settings);

    const electricityMMBtu = new ConvertValue(1000000, 'kWh', 'MMBtu').convertedValue;
    expect(service.totals.electricityEnergy).toBeCloseTo(electricityMMBtu, 6);
    expect(service.totals.totalEnergy).toBeCloseTo(5 + electricityMMBtu, 6);
    expect(service.totals.fuelEnergy).toBeCloseTo(80000 - electricityMMBtu, 6);
  });

  it('splits an EAF baseline and a non-EAF electric modification by each one\'s own energy source', () => {
    phast = { ...buildSwitchedPhast(ELECTRIC_INFRARED), setupDone: true };
    item = { assessment: { id: 1, name: 'Furnace', phast } as Assessment, settings: EAF_SETTINGS };
    phastResultsService.getResults.and.callFake((scenario: PHAST) => scenario === phast
      ? { annualEAFResults: { electricEnergyUsed: 50000, totalFuelEnergyUsed: 4 } } as PhastResults
      : { electricalHeatDelivered: 3, energyInputHeatDelivered: 1, totalExhaustGas: 1 } as PhastResults);
    selectCheapest();

    service.setTotals({ phastRollupUnit: 'kWh' } as Settings);

    const modificationElectricity = 3 * 8000;
    const modificationFuel = 2 * 8000;
    const baselineEnergy = new ConvertValue(4, 'MMBtu', 'kWh').convertedValue + 50000;
    expect(service.totals.electricityEnergy).toBeCloseTo(modificationElectricity, 6);
    expect(service.totals.totalEnergy).toBeCloseTo(modificationFuel + modificationElectricity, 6);
    expect(service.totals.fuelEnergy).toBeCloseTo(baselineEnergy - modificationElectricity, 4);
  });
});
