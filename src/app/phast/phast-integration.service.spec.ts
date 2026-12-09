import { IntegratedAssessment } from '../shared/assessment-integration/assessment-integration.service';
import { ConvertUnitsService } from '../shared/convert-units/convert-units.service';
import { ConvertValue } from '../shared/convert-units/ConvertValue';
import { Assessment } from '../shared/models/assessment';
import { EAFResults, EnergyUseReportData, ExecutiveSummary, PHAST, PhastCo2EmissionsOutput, PhastResults } from '../shared/models/phast/phast';
import { Settings } from '../shared/models/settings';
import { ExecutiveSummaryService } from './phast-report/executive-summary.service';
import { PhastIntegrationService } from './phast-integration.service';
import { PhastResultsService } from './phast-results.service';

describe('PhastIntegrationService', () => {
  const settings = { energySourceType: 'Electricity', furnaceType: 'Electric Arc Furnace (EAF)', energyResultUnit: 'kWh', unitsOfMeasure: 'Imperial' } as Settings;
  const treasureHuntSettings = { energyResultUnit: 'kWh', unitsOfMeasure: 'Imperial' } as Settings;

  let service: PhastIntegrationService;
  let resultsByPhast: Map<PHAST, Partial<PhastResults>>;
  let phastResultsService: jasmine.SpyObj<PhastResultsService>;
  let executiveSummaryService: jasmine.SpyObj<ExecutiveSummaryService>;

  function buildResults(grossHeatInput: number): Partial<PhastResults> {
    return {
      grossHeatInput,
      hourlyEAFResults: { electricEnergyUsed: 0, coalCarbonUsed: 0, electrodeEnergyUsed: 0, otherFuelUsed: 0 } as EAFResults,
      co2EmissionsOutput: {} as PhastCo2EmissionsOutput,
    };
  }

  beforeEach(() => {
    resultsByPhast = new Map();
    phastResultsService = jasmine.createSpyObj<PhastResultsService>('PhastResultsService', ['getResults', 'getEnergyUseReportData']);
    phastResultsService.getResults.and.callFake(phast => resultsByPhast.get(phast) as PhastResults);
    // Resolves on a later task, so energy options are only complete if every modification's results are awaited
    phastResultsService.getEnergyUseReportData.and.callFake(() => new Promise(resolve => setTimeout(() => resolve({}))) as never);
    executiveSummaryService = jasmine.createSpyObj<ExecutiveSummaryService>('ExecutiveSummaryService', ['getSummary']);
    executiveSummaryService.getSummary.and.returnValue({ annualCost: 0, co2EmissionsOutput: {} } as ExecutiveSummary);
    service = new PhastIntegrationService(executiveSummaryService, jasmine.createSpyObj<ConvertUnitsService>('ConvertUnitsService', ['convertValue']), phastResultsService);
  });

  it('annualizes EAF gross heat input by each scenario\'s own operating hours', async () => {
    const modificationPhast = { name: 'Fewer hours', operatingHours: { hoursPerYear: 4000 } } as PHAST;
    const phast = {
      name: 'Baseline',
      operatingHours: { hoursPerYear: 8000 },
      modifications: [{ id: 'mod-1', phast: modificationPhast }],
    } as PHAST;
    resultsByPhast.set(phast, buildResults(10));
    resultsByPhast.set(modificationPhast, buildResults(8));
    const integratedAssessment = { assessment: { phast } as Assessment } as IntegratedAssessment;

    await service.setIntegratedAssessmentData(integratedAssessment, settings, treasureHuntSettings);

    expect(integratedAssessment.energyOptions.baseline.annualEnergy).toBe(10 * 8000);
    expect(integratedAssessment.energyOptions.modifications[0].annualEnergy).toBe(8 * 4000);
  });

  it('calculates a modification switched to electricity with its own energy source and reports its electricity in kWh', async () => {
    const fuelSettings = { energySourceType: 'Fuel', energyResultUnit: 'MMBtu', unitsOfMeasure: 'Imperial' } as Settings;
    const electricPhast = { name: 'Electric', operatingHours: { hoursPerYear: 8000 } } as PHAST;
    const phast = {
      name: 'Baseline',
      operatingHours: { hoursPerYear: 8000 },
      modifications: [{ id: 'electric', phast: electricPhast, energySource: { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' } }],
    } as PHAST;
    resultsByPhast.set(phast, buildResults(10));
    resultsByPhast.set(electricPhast, { ...buildResults(4), electricalHeatDelivered: 4 });
    executiveSummaryService.getSummary.and.callFake((scenario: PHAST) =>
      ({ annualCost: 0, annualElectricityCost: scenario === electricPhast ? 1234 : undefined, co2EmissionsOutput: {} } as ExecutiveSummary));
    const integratedAssessment = { assessment: { phast } as Assessment } as IntegratedAssessment;

    await service.setIntegratedAssessmentData(integratedAssessment, fuelSettings, { energyResultUnit: 'MMBtu', unitsOfMeasure: 'Imperial' } as Settings);

    const modificationSettings = phastResultsService.getResults.calls.allArgs().find(([scenario]) => scenario === electricPhast)[1];
    expect(modificationSettings).toEqual(jasmine.objectContaining({ energySourceType: 'Electricity', furnaceType: 'Electrical Infrared', energyResultUnit: 'MMBtu' }));
    expect(executiveSummaryService.getSummary).toHaveBeenCalledWith(electricPhast, true, modificationSettings, phast);
    const [electricity] = integratedAssessment.modificationEnergyUseItems[0].energies;
    expect(electricity.type).toBe('Electricity');
    expect(electricity.amount).toBeCloseTo(new ConvertValue(4, 'MMBtu', 'kWh').convertedValue * 8000, 4);
    expect(electricity.integratedEnergyCost).toBe(1234);
    expect(integratedAssessment.baselineEnergyUseItems.map(item => item.type)).not.toContain('Electricity');
  });

  function buildSwitchedAssessment(energySource: { energySourceType: string, furnaceType: string }, modificationResults: Partial<PhastResults>) {
    const modificationPhast = { name: 'Switched', operatingHours: { hoursPerYear: 8000 } } as PHAST;
    const phast = {
      name: 'Baseline',
      operatingHours: { hoursPerYear: 8000 },
      modifications: [{ id: 'switched', phast: modificationPhast, energySource }],
    } as PHAST;
    resultsByPhast.set(phast, buildResults(10));
    resultsByPhast.set(modificationPhast, { ...buildResults(0), ...modificationResults });
    executiveSummaryService.getSummary.and.callFake((scenario: PHAST) =>
      ({ annualCost: 0, annualElectricityCost: scenario === modificationPhast ? 567 : 89, co2EmissionsOutput: {} } as ExecutiveSummary));
    return { modificationPhast, integratedAssessment: { assessment: { phast } as Assessment } as IntegratedAssessment };
  }

  it('lists a modification switched from EAF to another electric furnace with its own energy types and electricity cost', async () => {
    const { modificationPhast, integratedAssessment } = buildSwitchedAssessment(
      { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' }, { electricalHeatDelivered: 6 });

    await service.setIntegratedAssessmentData(integratedAssessment, settings, treasureHuntSettings);

    const modificationSettings = phastResultsService.getResults.calls.allArgs().find(([scenario]) => scenario === modificationPhast)[1];
    expect(modificationSettings).toEqual(jasmine.objectContaining({ energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' }));
    const energies = integratedAssessment.modificationEnergyUseItems[0].energies;
    expect(energies.map(energy => energy.type)).toEqual(['Electricity']);
    expect(energies[0].amount).toBe(6 * 8000);
    expect(energies[0].integratedEnergyCost).toBe(567);
    expect(integratedAssessment.baselineEnergyUseItems.map(item => item.type)).toContain('Other Fuel');
  });

  it('lists a modification switched from steam to Custom Electrotechnology with its gross heat input as electricity', async () => {
    const steamSettings = { energySourceType: 'Steam', energyResultUnit: 'kWh', unitsOfMeasure: 'Imperial' } as Settings;
    const { modificationPhast, integratedAssessment } = buildSwitchedAssessment(
      { energySourceType: 'Electricity', furnaceType: 'Custom Electrotechnology' }, { grossHeatInput: 7 });

    await service.setIntegratedAssessmentData(integratedAssessment, steamSettings, treasureHuntSettings);

    const modificationSettings = phastResultsService.getResults.calls.allArgs().find(([scenario]) => scenario === modificationPhast)[1];
    expect(modificationSettings).toEqual(jasmine.objectContaining({ energySourceType: 'Electricity', furnaceType: 'Custom Electrotechnology' }));
    const [electricity] = integratedAssessment.modificationEnergyUseItems[0].energies;
    expect(electricity.type).toBe('Electricity');
    expect(electricity.amount).toBe(7 * 8000);
    expect(electricity.integratedEnergyCost).toBe(567);
    expect(integratedAssessment.baselineEnergyUseItems.map(item => item.type)).not.toContain('Electricity');
  });

  describe('gas amount of a non-EAF electric scenario', () => {
    const phast = { operatingHours: { hoursPerYear: 8000 } } as PHAST;
    const phastResults = { electricalHeatDelivered: 0, co2EmissionsOutput: {} } as PhastResults;
    const executiveSummary = { annualTotalFuelCost: 100, annualElectricityCost: 0 } as ExecutiveSummary;

    function gasAmount(fuelEnergyUsed: number, energyResultUnit: string, treasureHuntUnit: string): number {
      const convertingService = new PhastIntegrationService(executiveSummaryService, new ConvertUnitsService(), phastResultsService);
      const electricSettings = { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared', energyResultUnit, unitsOfMeasure: 'Imperial' } as Settings;
      const energies = convertingService.setEnergyUseItems(phast, { fuelEnergyUsed } as EnergyUseReportData, phastResults, executiveSummary, electricSettings, { energyResultUnit: treasureHuntUnit } as Settings);
      return energies.find(energy => energy.type === 'Gas').amount;
    }

    it('keeps an amount already in the Treasure Hunt unit', () => {
      expect(gasAmount(2, 'MMBtu', 'MMBtu')).toBeCloseTo(2 * 8000, 6);
    });

    it('converts once from the scenario\'s energy result unit', () => {
      expect(gasAmount(100, 'kWh', 'MMBtu')).toBeCloseTo(new ConvertValue(100 * 8000, 'kWh', 'MMBtu').convertedValue, 6);
    });
  });
});
