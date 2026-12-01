import { TestBed } from '@angular/core/testing';
import { OpportunityCardsService } from './opportunity-cards.service';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../shared/models/settings';
import { EnergyUsage, OpportunitySheetResults } from '../../../shared/models/treasure-hunt';

describe('OpportunityCardsService', () => {
  let service: OpportunityCardsService;
  const currentEnergyUsage = { waterCosts: 100000, wasteWaterCosts: 100000 } as EnergyUsage;

  // Opportunity Sheet water savings, stored in L for Metric and kgal for Imperial
  const results = {
    waterResults: { energySavings: 6056658.87, energyCostSavings: 4000 },
    wasteWaterResults: { energySavings: 6056658.87, energyCostSavings: 4000 },
  } as OpportunitySheetResults;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [ConvertUnitsService] });
    // Only convertUnitsService is used by getOpportunitySheetEnergySavings; skip the other ~35 constructor dependencies
    service = Object.assign(Object.create(OpportunityCardsService.prototype), {
      convertUnitsService: TestBed.inject(ConvertUnitsService),
    });
  });

  it('should report Metric water and waste water savings in m³', () => {
    const energyData = service.getOpportunitySheetEnergySavings(results, currentEnergyUsage, { unitsOfMeasure: 'Metric' } as Settings);
    const water = energyData.annualEnergySavings.find(item => item.label === 'Water');
    const wasteWater = energyData.annualEnergySavings.find(item => item.label === 'Waste Water');
    expect(water.savings).toBeCloseTo(6056.65887, 5);
    expect(water.energyUnit).toBe('m³/yr');
    expect(wasteWater.savings).toBeCloseTo(6056.65887, 5);
    expect(wasteWater.energyUnit).toBe('m³/yr');
  });

  it('should leave Imperial water savings in kgal', () => {
    const energyData = service.getOpportunitySheetEnergySavings(results, currentEnergyUsage, { unitsOfMeasure: 'Imperial' } as Settings);
    const water = energyData.annualEnergySavings.find(item => item.label === 'Water');
    expect(water.savings).toBe(6056658.87);
    expect(water.energyUnit).toBe('kgal/yr');
  });
});
