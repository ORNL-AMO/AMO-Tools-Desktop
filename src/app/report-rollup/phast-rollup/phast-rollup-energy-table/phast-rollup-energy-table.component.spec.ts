import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlueGasMaterialDbService } from '../../../indexedDb/flue-gas-material-db.service';
import { SolidLiquidMaterialDbService } from '../../../indexedDb/solid-liquid-material-db.service';
import { buildSwitchedPhast, ELECTRIC_INFRARED, FUEL_FIRED_SETTINGS } from '../../../phast/phast-report/switched-scenarios.fixture';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { SharedPipesModule } from '../../../shared/shared-pipes/shared-pipes.module';
import { Assessment } from '../../../shared/models/assessment';
import { ExecutiveSummary, PhastResults } from '../../../shared/models/phast/phast';
import { Settings } from '../../../shared/models/settings';
import { withEnergySource } from '../../../process-heating-assessment/services/scenario-settings.util';
import { PhastReportRollupService } from '../../phast-report-rollup.service';
import { PhastResultsData } from '../../report-rollup-models';
import { ReportRollupService } from '../../report-rollup.service';
import { PhastRollupEnergyTableComponent } from './phast-rollup-energy-table.component';

describe('PhastRollupEnergyTableComponent', () => {
  let component: PhastRollupEnergyTableComponent;
  let selectedPhastResults: PhastResultsData[];

  beforeEach(() => {
    selectedPhastResults = [];
    TestBed.configureTestingModule({
      imports: [SharedPipesModule],
      declarations: [PhastRollupEnergyTableComponent],
      providers: [
        ConvertUnitsService,
        { provide: ReportRollupService, useValue: { checkSettings: (settings: Settings) => settings } },
        { provide: PhastReportRollupService, useValue: { get selectedPhastResults() { return selectedPhastResults; } } },
        { provide: SolidLiquidMaterialDbService, useValue: {} },
        { provide: FlueGasMaterialDbService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    component = TestBed.createComponent(PhastRollupEnergyTableComponent).componentInstance;
    component.settings = { phastRollupUnit: 'MMBtu', unitsOfMeasure: 'Imperial' } as Settings;
  });

  // Fuel rows are added from async callbacks
  const fuelRowsSettled = () => new Promise(resolve => setTimeout(resolve));

  function buildResult(modificationSettings: Settings): PhastResultsData {
    const phast = buildSwitchedPhast(ELECTRIC_INFRARED);
    phast.modifications[0].phast.operatingCosts.electricityCost = 0.08;
    return {
      assessment: { name: 'Furnace', phast } as Assessment,
      settings: FUEL_FIRED_SETTINGS,
      modificationSettings,
      modificationPhast: phast.modifications[0].phast,
      modName: 'Electric',
      name: 'Furnace',
      assessmentId: 1,
      baselineResults: {} as ExecutiveSummary,
      modificationResults: {} as ExecutiveSummary,
      baselineResultData: { grossHeatInput: 10 } as PhastResults,
      modificationResultData: { grossHeatInput: 3, electricalHeatDelivered: 3, energyInputHeatDelivered: 0, totalExhaustGas: 0 } as PhastResults,
    };
  }

  it('lists a modification switched to electricity under Electricity, with its own unit cost', async () => {
    selectedPhastResults = [buildResult(withEnergySource(FUEL_FIRED_SETTINGS, ELECTRIC_INFRARED))];

    component.ngOnInit();
    await fuelRowsSettled();

    expect(component.electricitySummary.energyUsed).toBeCloseTo(3, 6);
    expect(component.electricitySummary.cost).toBe(0.08);
    expect(component.fuelSummary.find(item => item.name === 'Fuel')?.energyUsed).toBe(0);
  });

  it('lists only the baseline\'s energy when the selected modification is on the same energy source', async () => {
    selectedPhastResults = [buildResult(FUEL_FIRED_SETTINGS)];

    component.ngOnInit();
    await fuelRowsSettled();

    expect(component.electricitySummary.energyUsed).toBe(0);
    expect(component.fuelSummary.length).toBe(1);
  });
});
