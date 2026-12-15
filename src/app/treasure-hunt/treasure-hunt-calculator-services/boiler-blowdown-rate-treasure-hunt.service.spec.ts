import { TestBed } from '@angular/core/testing';
import { BoilerBlowdownRateTreasureHuntService } from './boiler-blowdown-rate-treasure-hunt.service';
import { BoilerBlowdownRateResults, BoilerBlowdownRateService } from '../../calculator/steam/boiler-blowdown-rate/boiler-blowdown-rate.service';
import { ConvertUnitsService } from '../../shared/convert-units/convert-units.service';
import { Settings } from '../../shared/models/settings';
import { BoilerBlowdownRateTreasureHunt, EnergyUsage, OpportunitySummary } from '../../shared/models/treasure-hunt';

describe('BoilerBlowdownRateTreasureHuntService', () => {
  let service: BoilerBlowdownRateTreasureHuntService;
  let convertUnitsService: ConvertUnitsService;
  const opportunity = { baseline: { boilerUtilityType: 'Natural Gas' }, modification: {} } as BoilerBlowdownRateTreasureHunt;
  const currentEnergyUsage = { naturalGasCosts: 100000, waterCosts: 100000 } as EnergyUsage;

  // Boiler Blowdown makeup water use is gal (Metric) or kgal (Imperial); 1,000,000 saved
  const baselineResults = { makeupWaterUse: 1500000, makeupWaterCost: 3000, boilerFuelUse: 0, boilerFuelCost: 0 } as BoilerBlowdownRateResults;
  const modificationResults = { makeupWaterUse: 500000, makeupWaterCost: 1000, boilerFuelUse: 0, boilerFuelCost: 0 } as BoilerBlowdownRateResults;

  beforeEach(() => {
    const boilerBlowdownRateService = jasmine.createSpyObj<BoilerBlowdownRateService>('BoilerBlowdownRateService', ['calculateResults'], {
      baselineInputs: { next: () => {} } as any,
      modificationInputs: { next: () => {} } as any,
    });
    boilerBlowdownRateService.calculateResults.and.callFake(inputs => inputs === opportunity.baseline ? baselineResults : modificationResults);
    TestBed.configureTestingModule({ providers: [ConvertUnitsService] });
    convertUnitsService = TestBed.inject(ConvertUnitsService);
    service = new BoilerBlowdownRateTreasureHuntService(boilerBlowdownRateService, convertUnitsService);
  });

  it('reports Metric water savings in m³', () => {
    const metric = { unitsOfMeasure: 'Metric' } as Settings;
    const expected: number = convertUnitsService.value(1000000).from('gal').to('m3');

    const results = service.getWaterOpportunityResults(opportunity, metric);
    const water = service.getEnergyData(opportunity, metric, currentEnergyUsage, {} as OpportunitySummary).annualEnergySavings.find(item => item.label === 'Water');

    expect(results.energySavings).toBeCloseTo(expected, 6);
    expect(water.savings).toBeCloseTo(expected, 6);
    expect(water.energyUnit).toBe('m³/yr');
  });

  it('leaves Imperial water savings in kgal', () => {
    const imperial = { unitsOfMeasure: 'Imperial' } as Settings;

    const results = service.getWaterOpportunityResults(opportunity, imperial);
    const water = service.getEnergyData(opportunity, imperial, currentEnergyUsage, {} as OpportunitySummary).annualEnergySavings.find(item => item.label === 'Water');

    expect(results.energySavings).toBe(1000000);
    expect(water.savings).toBe(1000000);
    expect(water.energyUnit).toBe('kgal/yr');
  });
});
