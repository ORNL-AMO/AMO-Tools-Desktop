import { TestBed } from '@angular/core/testing';
import { FeatureFlagService } from '../../shared/feature-flag.service';
import { CompressedAirDryerTreasureHuntService } from './compressed-air-dryer-treasure-hunt.service';
import { CompressedAirDryerService } from '../../calculator/compressed-air/compressed-air-dryer/compressed-air-dryer.service';
import { ConvertCompressedAirDryerService } from '../../calculator/compressed-air/compressed-air-dryer/convert-compressed-air-dryer.service';
import { ConvertUnitsService } from '../../shared/convert-units/convert-units.service';
import { DryerOperatingCostInput, DryerOperatingCostOutput, DryerType } from '../../shared/models/standalone';
import { CompressedAirDryerTreasureHunt, EnergyUsage, Treasure, TreasureHunt } from '../../shared/models/treasure-hunt';
import { Settings } from '../../shared/models/settings';
import { OpportunitySummaryService } from '../treasure-hunt-report/opportunity-summary.service';
import { OpportunitySheetService } from '../calculators/standalone-opportunity-sheet/opportunity-sheet.service';
import { TreasureHuntReportService } from '../treasure-hunt-report/treasure-hunt-report.service';
import { TreasureHuntPptTableService } from '../treasure-hunt-report/treasure-hunt-ppt/treasure-hunt-ppt-table.service';

function output(overrides: Partial<DryerOperatingCostOutput>): DryerOperatingCostOutput {
  return {
    waterRemoved: 5, heaterPower: 0, heatingHoursPerDay: 0, purgeRate: 0,
    designDDCPercentage: 0, purgeFlowRate: 0, motorPower: 0, regenerationCycleLength: 0,
    totalCostPerYear: 0, electricityCostPerYear: 0, coolingWaterCostPerYear: 0, purgeAirCostPerYear: 0,
    electricityConsumptionPerYear: 0, coolingWaterConsumptionPerYear: 0, purgeAirConsumptionPerYear: 0,
    ...overrides,
  };
}

describe('Compressed air dryer Treasure Hunt utility integration', () => {
  const imperial = { unitsOfMeasure: 'Imperial', currency: '$' } as Settings;
  const metric = { ...imperial, unitsOfMeasure: 'Metric' } as Settings;
  let dryer: jasmine.SpyObj<CompressedAirDryerService>;
  let service: CompressedAirDryerTreasureHuntService;
  let summaries: OpportunitySummaryService;
  let opportunity: CompressedAirDryerTreasureHunt;
  let baseline: DryerOperatingCostOutput;
  let modification: DryerOperatingCostOutput;

  const usage = {
    electricityUsage: 10000, electricityCosts: 1000, compressedAirUsage: 10000, compressedAirCosts: 2000,
    waterUsage: 1000, waterCosts: 500, wasteWaterUsage: 0, wasteWaterCosts: 0,
    naturalGasUsage: 0, naturalGasCosts: 0, otherFuelUsage: 0, otherFuelCosts: 0, steamUsage: 0, steamCosts: 0,
  } as EnergyUsage;

  beforeEach(() => {
    const units = new ConvertUnitsService();
    dryer = jasmine.createSpyObj<CompressedAirDryerService>('dryer', ['calculate']);
    service = new CompressedAirDryerTreasureHuntService(dryer, new ConvertCompressedAirDryerService(units));
    const sheet = new OpportunitySheetService(units);
    opportunity = {
      opportunityType: Treasure.compressedAirDryer, selected: true,
      baseline: { dryerType: DryerType.Heatless } as DryerOperatingCostInput,
      modification: { dryerType: DryerType.Refrigerated } as DryerOperatingCostInput,
      opportunitySheet: sheet.initOpportunitySheet(),
    };
    opportunity.opportunitySheet.opportunityCost = {
      engineeringServices: 0, labor: 100, material: 200, additionalAnnualSavings: { cost: 50 },
    };
    baseline = output({ totalCostPerYear: 1000, electricityCostPerYear: 100, purgeAirCostPerYear: 900,
      electricityConsumptionPerYear: 1000, purgeAirConsumptionPerYear: 1000 });
    modification = output({ totalCostPerYear: 500, electricityCostPerYear: 300, coolingWaterCostPerYear: 200,
      electricityConsumptionPerYear: 3000, coolingWaterConsumptionPerYear: 100000 });
    dryer.calculate.and.callFake(input => input.dryerType === DryerType.Heatless ? baseline : modification);
    summaries = makeSummaryService(sheet, service);
  });

  it('splits mixed savings, retaining negative components and counting implementation and additional savings once', () => {
    const summary = summaries.getIndividualOpportunitySummary(opportunity, imperial);
    expect(dryer.calculate).toHaveBeenCalledTimes(2);
    expect(summary.utilityType).toBe('Mixed');
    expect(summary.costSavings).toBe(500);
    expect(summary.totalEnergySavings).toBe(0);
    expect(summary.payback).toBeCloseTo(300 / 550, 8);
    expect(summary.mixedIndividualResults.map(result => [result.utilityType, result.costSavings, result.totalEnergySavings]))
      .toEqual([['Electricity', -200, -2000], ['Water', -200, -100], ['Compressed Air', 900, 1000]]);
    expect(summary.mixedIndividualResults.reduce((sum, result) => sum + result.costSavings, 0)).toBe(summary.costSavings);
    expect(summary.mixedIndividualResults.reduce((sum, result) => sum + result.totalCost, 0)).toBe(300);
    expect(summary.mixedIndividualResults.reduce((sum, result) => sum + (result.opportunityCost?.additionalAnnualSavings?.cost || 0), 0)).toBe(50);

    const reportService = new TreasureHuntReportService(summaries, null, new ConvertUnitsService());
    const results = reportService.setTreasureHuntResults([summary], { currentEnergyUsage: usage } as TreasureHunt, imperial);
    expect(results.electricity.costSavings).toBe(-200);
    expect(results.water.costSavings).toBe(-200);
    expect(results.compressedAir.costSavings).toBe(900);
    expect(results.water.modifiedEnergyUsage).toBe(1100);
    expect(results.totalImplementationCost).toBe(300);
    expect(results.totalSavings).toBe(550);

    const card = service.getCompressedAirDryerCardData(opportunity, summary, 0, usage, imperial);
    expect(card.utilityType).toEqual(['Electricity', 'Water', 'Compressed Air']);
    expect(card.annualCostSavings).toBe(550);
    expect(card.percentSavings.map(result => result.percent)).toEqual([-20, -40, 45]);
    expect(card.annualEnergySavings.map(result => result.energyUnit)).toEqual(['kWh/yr', 'kgal/yr', 'kscf/yr']);

    TestBed.configureTestingModule({ providers: [
      { provide: TreasureHuntReportService, useValue: reportService },
      { provide: FeatureFlagService, useValue: {} },
    ] });
    const ppt = TestBed.runInInjectionContext(() => new TreasureHuntPptTableService());
    const rows = ppt.getOpportunityTableRows([], summary, imperial, true);
    expect(rows.reduce((sum, row) => sum + (parseFloat(row[8].replace(/[^0-9.-]/g, '')) || 0), 0)).toBe(300);
  });

  it('converts Metric calculator liters to report m3 and normalizes facility liters without mutating saved usage', () => {
    modification.coolingWaterConsumptionPerYear = 378541.1784;
    baseline.purgeAirConsumptionPerYear = 28316.846592;
    const summary = summaries.getIndividualOpportunitySummary(opportunity, metric);
    expect(summary.mixedIndividualResults[1].totalEnergySavings).toBeCloseTo(-378.5411784, 6);
    const metricUsage = { ...usage, waterUsage: 1000000 };
    const report = new TreasureHuntReportService(summaries, null, new ConvertUnitsService())
      .setTreasureHuntResults([summary], { currentEnergyUsage: metricUsage } as TreasureHunt, metric);
    expect(report.water.baselineEnergyUsage).toBe(1000);
    expect(report.water.modifiedEnergyUsage).toBeCloseTo(1378.5411784, 6);
    expect(metricUsage.waterUsage).toBe(1000000);
    expect(service.getCompressedAirDryerCardData(opportunity, summary, 0, metricUsage, metric)
      .annualEnergySavings.map(result => result.energyUnit)).toEqual(['kWh/yr', 'm3/yr', 'm3/yr']);
  });

  it('scales parent and utility report costs to thousands of dollars without changing saved costs or consumption', () => {
    const summary = summaries.getIndividualOpportunitySummary(opportunity, imperial);
    const reportService = new TreasureHuntReportService(summaries, null, new ConvertUnitsService());
    const report = reportService.setTreasureHuntResults([summary], { currentEnergyUsage: usage } as TreasureHunt, imperial);
    reportService.setCostResults(report, { ...imperial, currency: '$k' });
    expect(report.totalSavings).toBe(0.55);
    expect(report.totalImplementationCost).toBe(0.3);
    expect(report.totalAdditionalSavings).toBe(0.05);
    expect(report.water.costSavings).toBe(-0.2);
    expect(summary.costSavings).toBe(0.5);
    expect(summary.mixedIndividualResults.map(child => child.costSavings)).toEqual([-0.2, -0.2, 0.9]);
    expect(summary.opportunityCost.material).toBe(0.2);
    expect(summary.mixedIndividualResults[0].opportunityCost.material).toBe(0.2);
    expect(opportunity.opportunitySheet.opportunityCost.material).toBe(200);
    expect(summary.mixedIndividualResults.map(child => child.totalEnergySavings)).toEqual([-2000, -100, 1000]);
  });

  it('uses unscaled water and air volumes with their emission rates in both unit systems', () => {
    const reportService = new TreasureHuntReportService(summaries, null, new ConvertUnitsService());
    for (const settings of [imperial, metric]) {
      const inputUsage = { ...usage, waterCO2OutputRate: 0.01, compressedAirCO2OutputRate: 0.001 };
      const hunt = { currentEnergyUsage: inputUsage } as TreasureHunt;
      const summary = summaries.getIndividualOpportunitySummary(opportunity, settings);
      const results = reportService.setTreasureHuntResults([summary], hunt, settings);
      const emissions = reportService.calculateCO2Results(hunt, results, { ...settings, emissionsUnit: 'Metric' });
      // Each calculator fixture consumes 100,000 gallons or liters of cooling water.
      expect(emissions.waterCO2Savings).toBeCloseTo(-1, 6);
      // Air savings are 1,000 kscf (Imperial) or 1,000 m3 (Metric) in these display fixtures.
      expect(emissions.compressedAirCO2Savings).toBeCloseTo(settings.unitsOfMeasure === 'Imperial' ? 1 : 0.001, 6);
    }
  });

  it('keeps zero-rate consumption savings and percentages finite when facility costs are zero', () => {
    for (const result of [baseline, modification]) {
      result.totalCostPerYear = result.electricityCostPerYear = result.coolingWaterCostPerYear = result.purgeAirCostPerYear = 0;
    }
    const summary = summaries.getIndividualOpportunitySummary(opportunity, imperial);
    const zeroCosts = { ...usage, electricityCosts: 0, waterCosts: 0, compressedAirCosts: 0 };
    const card = service.getCompressedAirDryerCardData(opportunity, summary, 0, zeroCosts, imperial);
    expect(card.annualEnergySavings.map(result => result.savings)).toEqual([-2000, -100, 1000]);
    expect(card.percentSavings.map(result => result.percent)).toEqual([0, 0, 0]);
    const report = new TreasureHuntReportService(summaries, null, new ConvertUnitsService())
      .setTreasureHuntResults([summary], { currentEnergyUsage: zeroCosts } as TreasureHunt, imperial);
    expect([report.percentSavings, report.electricity.percentSavings, report.water.percentSavings, report.compressedAir.percentSavings]).toEqual([0, 0, 0, 0]);
  });

  it('omits inactive utilities and returns no savings without a modification', () => {
    opportunity.modification = undefined;
    const result = service.getOpportunityResults(opportunity, imperial);
    expect(result.total.costSavings).toBe(0);
    expect(result.utilities.map(item => item.utilityType)).toEqual(['Electricity', 'Compressed Air']);
    expect(result.utilities.every(item => item.energySavings === 0 && item.costSavings === 0)).toBeTrue();
    expect(dryer.calculate).toHaveBeenCalledTimes(1);
  });

  it('recalculates equivalent results after serializing and reopening an opportunity', () => {
    const saved = JSON.parse(JSON.stringify(opportunity)) as CompressedAirDryerTreasureHunt;
    service.setCalculatorInputFromOpportunity(saved);
    expect(dryer.lastUnitsOfMeasure).toBeUndefined();
    expect(summaries.getIndividualOpportunitySummary(saved, imperial))
      .toEqual(summaries.getIndividualOpportunitySummary(opportunity, imperial));
  });
});

function makeSummaryService(sheet: OpportunitySheetService, dryer: CompressedAirDryerTreasureHuntService): OpportunitySummaryService {
  return new OpportunitySummaryService(sheet,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, dryer);
}
