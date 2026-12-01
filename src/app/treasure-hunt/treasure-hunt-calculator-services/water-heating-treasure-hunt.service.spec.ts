import { TestBed } from '@angular/core/testing';
import { WaterHeatingTreasureHuntService } from './water-heating-treasure-hunt.service';
import { WaterHeatingService } from '../../calculator/steam/water-heating/water-heating.service';
import { ConvertUnitsService } from '../../shared/convert-units/convert-units.service';
import { Settings } from '../../shared/models/settings';
import { WaterHeatingOutput } from '../../shared/models/steam/waterHeating';
import { EnergyUsage, OpportunitySummary, WaterHeatingTreasureHunt } from '../../shared/models/treasure-hunt';

describe('WaterHeatingTreasureHuntService', () => {
  let service: WaterHeatingTreasureHuntService;
  let convertUnitsService: ConvertUnitsService;
  const opportunity = { inputData: {}, energySourceData: { energySourceType: 'Natural Gas' } } as WaterHeatingTreasureHunt;
  const currentEnergyUsage = { naturalGasCosts: 100000, waterCosts: 100000 } as EnergyUsage;

  // The Water Heating calculator reports water saved in gal for both unit systems
  const output = { waterSaved: 1000000, costSavingsWNT: 5000, energySavedTotal: 0, costSavingsBoiler: 0, costSavingsDWH: 0 } as WaterHeatingOutput;

  beforeEach(() => {
    const waterHeatingService = jasmine.createSpyObj<WaterHeatingService>('WaterHeatingService', ['calculate'], {
      waterHeatingInput: { next: () => {} } as any,
      waterHeatingOutput: { getValue: () => output } as any,
    });
    TestBed.configureTestingModule({ providers: [ConvertUnitsService] });
    convertUnitsService = TestBed.inject(ConvertUnitsService);
    service = new WaterHeatingTreasureHuntService(waterHeatingService, convertUnitsService);
  });

  [
    { unitsOfMeasure: 'Metric', reportUnit: 'm3', label: 'm³/yr' },
    { unitsOfMeasure: 'Imperial', reportUnit: 'kgal', label: 'kgal/yr' },
  ].forEach(({ unitsOfMeasure, reportUnit, label }) => {
    it(`reports ${unitsOfMeasure} water savings in ${reportUnit}`, () => {
      const settings = { unitsOfMeasure } as Settings;
      const expected: number = convertUnitsService.value(1000000).from('gal').to(reportUnit);

      const results = service.getWaterOpportunityResults(opportunity, settings);
      const water = service.getEnergyData(opportunity, settings, currentEnergyUsage, {} as OpportunitySummary).annualEnergySavings.find(item => item.label === 'Water');

      expect(results.energySavings).toBeCloseTo(expected, 6);
      expect(water.savings).toBeCloseTo(expected, 6);
      expect(water.energyUnit).toBe(label);
    });
  });
});
