import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { AtmosphereDbService } from '../../indexedDb/atmosphere-db.service';
import { FlueGasMaterialDbService } from '../../indexedDb/flue-gas-material-db.service';
import { GasLoadMaterialDbService } from '../../indexedDb/gas-load-material-db.service';
import { LiquidLoadMaterialDbService } from '../../indexedDb/liquid-load-material-db.service';
import { SettingsDbService } from '../../indexedDb/settings-db.service';
import { SolidLiquidMaterialDbService } from '../../indexedDb/solid-liquid-material-db.service';
import { SolidLoadMaterialDbService } from '../../indexedDb/solid-load-material-db.service';
import { WallLossesSurfaceDbService } from '../../indexedDb/wall-losses-surface-db.service';
import { FeatureFlagService } from '../../shared/feature-flag.service';
import { Assessment } from '../../shared/models/assessment';
import { ChargeMaterial } from '../../shared/models/phast/losses/chargeMaterial';
import { EnergyInputEAF } from '../../shared/models/phast/losses/energyInputEAF';
import { FlueGas } from '../../shared/models/phast/losses/flueGas';
import { ExecutiveSummary, PHAST, PhastResults, PhastValid } from '../../shared/models/phast/phast';
import { Settings } from '../../shared/models/settings';
import { SummaryTableSection } from '../../shared/report-builder/models/report-section.model';
import { ReportChartRenderService } from '../../shared/report-builder/services/report-chart-render.service';
import { ConvertPhastService } from '../convert-phast.service';
import { DesignedEnergyService } from '../designed-energy/designed-energy.service';
import { MeteredEnergyService } from '../metered-energy/metered-energy.service';
import { PhastCompareService } from '../phast-compare.service';
import { PhastResultsService } from '../phast-results.service';
import { PhastValidService } from '../phast-valid.service';
import { ExecutiveSummaryService } from './executive-summary.service';
import { PhastChartsService } from './phast-charts.service';
import { PhastReportAdapter } from './phast-report.adapter';
import { buildSwitchedPhast, ELECTRIC_ARC_FURNACE, FUEL_FIRED_SETTINGS } from './switched-scenarios.fixture';

describe('PhastReportAdapter', () => {
  let adapter: PhastReportAdapter;
  let phastResultsService: jasmine.SpyObj<PhastResultsService>;
  let executiveSummaryService: jasmine.SpyObj<ExecutiveSummaryService>;
  let resultsByPhast: Map<PHAST, Partial<PhastResults>>;

  beforeEach(() => {
    resultsByPhast = new Map();
    const realResultsService = new (PhastResultsService as unknown as new () => PhastResultsService)();
    phastResultsService = jasmine.createSpyObj<PhastResultsService>('PhastResultsService',
      ['getResults', 'getResultCategories', 'getAnyScenarioResultCategories', 'getEnergyUseReportData', 'calculatedByPhast']);
    phastResultsService.getResults.and.callFake(phast => ({ co2EmissionsOutput: {}, annualEAFResults: {}, ...resultsByPhast.get(phast) } as PhastResults));
    phastResultsService.getResultCategories.and.callFake(settings => realResultsService.getResultCategories(settings));
    phastResultsService.getAnyScenarioResultCategories.and.callFake(settings => realResultsService.getAnyScenarioResultCategories(settings));
    phastResultsService.getEnergyUseReportData.and.returnValue({} as never);
    phastResultsService.calculatedByPhast.and.returnValue({} as never);
    executiveSummaryService = jasmine.createSpyObj<ExecutiveSummaryService>('ExecutiveSummaryService', ['getSummary', 'buildSummaryNotes']);
    executiveSummaryService.getSummary.and.returnValue({} as ExecutiveSummary);
    executiveSummaryService.buildSummaryNotes.and.returnValue([]);
    const settingsDbService = jasmine.createSpyObj<SettingsDbService>('SettingsDbService', ['getByAssessmentId']);
    settingsDbService.getByAssessmentId.and.returnValue(FUEL_FIRED_SETTINGS);
    const materials = { getAllWithObservable: () => of([]), getAllMaterials: () => [], getById: (): undefined => undefined };
    TestBed.configureTestingModule({
      providers: [
        PhastReportAdapter,
        { provide: SettingsDbService, useValue: settingsDbService },
        { provide: FeatureFlagService, useValue: { showOperationalImpacts: signal(true) } },
        { provide: PhastResultsService, useValue: phastResultsService },
        { provide: PhastValidService, useValue: { checkValid: () => ({ isValid: true } as PhastValid) } },
        { provide: PhastCompareService, useValue: { getBadges: () => [] } },
        { provide: ExecutiveSummaryService, useValue: executiveSummaryService },
        { provide: ConvertPhastService, useValue: { convertEAFEnergyUsed: (results: PhastResults) => results } },
        { provide: MeteredEnergyService, useValue: {} },
        { provide: DesignedEnergyService, useValue: {} },
        { provide: SolidLiquidMaterialDbService, useValue: materials },
        { provide: FlueGasMaterialDbService, useValue: materials },
        { provide: SolidLoadMaterialDbService, useValue: materials },
        { provide: GasLoadMaterialDbService, useValue: materials },
        { provide: LiquidLoadMaterialDbService, useValue: materials },
        { provide: WallLossesSurfaceDbService, useValue: materials },
        { provide: AtmosphereDbService, useValue: materials },
        { provide: PhastChartsService, useValue: { getLossValuesAndLabels: () => [], getDeliverValuesAndLabels: () => [] } },
        { provide: ReportChartRenderService, useValue: {} },
      ],
    });
    adapter = TestBed.inject(PhastReportAdapter);
  });

  async function buildTables(phast: PHAST): Promise<SummaryTableSection[]> {
    const document = await firstValueFrom(adapter.buildDocument({ name: 'Furnace', phast } as Assessment));
    return document.sections.filter((section): section is SummaryTableSection => section.type === 'summary-table');
  }

  const tableRow = (tables: SummaryTableSection[], title: string, label: string): string[] =>
    tables.find(table => table.title === title)?.rows.find(row => row[0] === label);

  it('calculates and prices a modification switched to EAF with its own energy source', async () => {
    const phast = buildSwitchedPhast(ELECTRIC_ARC_FURNACE);

    await buildTables(phast);

    const modificationSettings: Settings = phastResultsService.getResults.calls.allArgs().find(([scenario]) => scenario === phast.modifications[0].phast)[1];
    expect(modificationSettings).toEqual(jasmine.objectContaining(ELECTRIC_ARC_FURNACE));
    expect(executiveSummaryService.getSummary).toHaveBeenCalledWith(phast.modifications[0].phast, true, modificationSettings, phast, jasmine.anything(), jasmine.anything());
  });

  it('shows each result row only for the scenarios whose energy source produces it', async () => {
    const phast = buildSwitchedPhast(ELECTRIC_ARC_FURNACE);
    resultsByPhast.set(phast, { flueGasSystemLosses: 3, energyInputHeatDelivered: 7 });
    resultsByPhast.set(phast.modifications[0].phast, { flueGasSystemLosses: 4, energyInputHeatDelivered: 9, totalSlag: 2 });

    const tables = await buildTables(phast);

    expect(tableRow(tables, 'Result Data', 'Flue Gas Losses').slice(1)).toEqual(['3', '—']);
    expect(tableRow(tables, 'Result Data', 'Fuel Heat Delivered').slice(1)).toEqual(['7', '—']);
    expect(tableRow(tables, 'Result Data', 'Electrical Heat Delivered').slice(1)).toEqual(['—', '9']);
    expect(tableRow(tables, 'Result Data', 'Slag Losses').slice(1)).toEqual(['—', '2']);
  });

  it('shows the EAF and electricity breakdowns when only a modification uses them', async () => {
    const tables = await buildTables(buildSwitchedPhast(ELECTRIC_ARC_FURNACE));

    expect(tables.map(table => table.title)).toContain('Annual Electrical and Chemical Energy Used');
    expect(tableRow(tables, 'Annual Costs', 'Natural Gas')).toBeDefined();
    expect(tableRow(tables, 'Annual Costs', 'Fuel')).toBeUndefined();
  });

  it('lists the Energy Input entries only the modification has', async () => {
    const phast = buildSwitchedPhast(ELECTRIC_ARC_FURNACE);
    phast.modifications[0].phast.losses.energyInputEAF = [{ naturalGasHeatInput: 5 } as EnergyInputEAF];

    const tables = await buildTables(phast);

    expect(tableRow(tables, 'Energy Input (EAF)', 'Natural Gas Heat Input').slice(1)).toEqual(['—', '5']);
  });

  it('exports System Efficiency when only a modification has it', async () => {
    const phast = buildSwitchedPhast({ energySourceType: 'Electricity', furnaceType: 'Custom Electrotechnology' });
    phast.modifications[0].phast.systemEfficiency = 80;

    const tables = await buildTables(phast);

    expect(tableRow(tables, 'System Efficiency', 'System Efficiency').slice(1)).toEqual(['—', '80%']);
  });

  it('exports the charge material rows of every scenario\'s material type', async () => {
    const phast = buildSwitchedPhast(ELECTRIC_ARC_FURNACE);
    phast.losses.chargeMaterials = [{ id: 'c1', chargeMaterialType: 'Gas', gasChargeMaterial: { specificHeatGas: 0.5 } } as ChargeMaterial];
    phast.modifications[0].phast.losses.chargeMaterials = [{ id: 'c1', chargeMaterialType: 'Solid', solidChargeMaterial: { meltingPoint: 900 } } as ChargeMaterial];

    const tables = await buildTables(phast);

    expect(tableRow(tables, 'Charge Material', 'Specific Heat (Gas)').slice(1)).toEqual(['0.5', '—']);
    expect(tableRow(tables, 'Charge Material', 'Melting Point').slice(1)).toEqual(['—', '900']);
  });

  it('exports the ash rows when only a modification burns a solid or liquid fuel', async () => {
    const phast = buildSwitchedPhast({ energySourceType: 'Fuel', furnaceType: undefined });
    phast.losses.flueGasLosses = [{ id: 'f1', flueGasType: 'By Volume', flueGasByVolume: {} } as FlueGas];
    phast.modifications[0].phast.losses.flueGasLosses = [{ id: 'f1', flueGasType: 'By Mass', flueGasByMass: { ashDischargeTemperature: 500 } } as FlueGas];

    const tables = await buildTables(phast);

    expect(tableRow(tables, 'Flue Gas', 'Ash Discharge Temperature').slice(1)).toEqual(['—', '500']);
  });

  it('lists Fuel Switching among a switched modification\'s modifications', async () => {
    const tables = await buildTables(buildSwitchedPhast(ELECTRIC_ARC_FURNACE));

    expect(tableRow(tables, 'Executive Summary', 'Modifications').slice(1)).toEqual(['—', 'Fuel Switching']);
  });
});
