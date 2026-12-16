import { TestBed } from '@angular/core/testing';
import { TreasureHuntReportService } from './treasure-hunt-report.service';
import { OpportunitySummaryService } from './opportunity-summary.service';
import { TreasureChestMenuService } from '../treasure-chest/treasure-chest-menu/treasure-chest-menu.service';
import { ConvertUnitsService } from '../../shared/convert-units/convert-units.service';
import { Settings } from '../../shared/models/settings';
import { EnergyUsage, OpportunitySummary, TreasureHunt, TreasureHuntResults } from '../../shared/models/treasure-hunt';

describe('TreasureHuntReportService', () => {
  let service: TreasureHuntReportService;
  const metric = { unitsOfMeasure: 'Metric', emissionsUnit: 'Metric' } as Settings;

  // Metric facility water usage is stored in L
  const treasureHunt = {
    currentEnergyUsage: {
      waterUsage: 151416472,
      waterCosts: 100000,
      waterCO2OutputRate: 0.001,
      wasteWaterUsage: 0,
      wasteWaterCosts: 0,
    } as EnergyUsage,
  } as TreasureHunt;

  // Water Reduction savings are m³ in Metric
  const waterReductionSummary = {
    utilityType: 'Water',
    selected: true,
    totalEnergySavings: 1000,
    costSavings: 660,
    totalCost: 0,
  } as OpportunitySummary;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        TreasureHuntReportService,
        ConvertUnitsService,
        { provide: OpportunitySummaryService, useValue: {} },
        { provide: TreasureChestMenuService, useValue: {} },
      ],
    });
    service = TestBed.inject(TreasureHuntReportService);
  });

  it('reports Metric facility water usage in m³ so Projected Use subtracts m³ savings', () => {
    const results: TreasureHuntResults = service.setTreasureHuntResults([waterReductionSummary], treasureHunt, metric);
    expect(results.water.baselineEnergyUsage).toBeCloseTo(151416.472, 3);
    expect(results.water.modifiedEnergyUsage).toBeCloseTo(150416.472, 3);
  });

  it('computes Metric water CO2 from the stored kg/L rate', () => {
    const results: TreasureHuntResults = service.setTreasureHuntResults([waterReductionSummary], treasureHunt, metric);
    const carbonResults = service.calculateCO2Results(treasureHunt, results, metric);
    // 0.001 kg/L x 151,416,472 L = 151,416.472 kg = 151.416 tonne
    expect(carbonResults.waterCO2CurrentUse).toBeCloseTo(151.416, 3);
    expect(carbonResults.waterCO2ProjectedUse).toBeCloseTo(150.416, 3);
  });

  it('reports water unit cost per usage unit ($/m³ Metric, $/kgal Imperial)', () => {
    expect(service.getReportWaterUnitCost(0.00066, metric)).toBeCloseTo(0.66, 6);
    expect(service.getReportWaterUnitCost(0.0025, { unitsOfMeasure: 'Imperial' } as Settings)).toBeCloseTo(2.5, 6);
  });
});
