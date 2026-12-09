import { AssessmentOpportunity, EnergyUseItem } from '../../shared/models/treasure-hunt';
import { Settings } from '../../shared/models/settings';
import { AssessmentOpportunityService } from './assessment-opportunity.service';

describe('AssessmentOpportunityService', () => {
  const service = new AssessmentOpportunityService();
  const settings = {} as Settings;

  function opportunity(baselineEnergyUseItems: EnergyUseItem[], modificationEnergyUseItems: EnergyUseItem[]): AssessmentOpportunity {
    return { ...service.initAssessmentOpportunity(), baselineEnergyUseItems, modificationEnergyUseItems };
  }

  it('counts an energy type only the modification uses against the savings', () => {
    const results = service.getResults(opportunity(
      [{ type: 'Gas', amount: 1000, integratedEnergyCost: 5000 }],
      [{ type: 'Electricity', amount: 200000, integratedEnergyCost: 3000 }],
    ), settings);

    expect(results.gasResults.energyCostSavings).toBe(5000);
    expect(results.electricityResults.modificationEnergyCost).toBe(3000);
    expect(results.electricityResults.energyCostSavings).toBe(-3000);
    expect(results.totalCostSavings).toBe(2000);
  });

  it('compares the same energy type across baseline and modification', () => {
    const results = service.getResults(opportunity(
      [{ type: 'Gas', amount: 1000, integratedEnergyCost: 5000 }],
      [{ type: 'Gas', amount: 800, integratedEnergyCost: 4000 }],
    ), settings);

    expect(results.gasResults.energySavings).toBe(200);
    expect(results.electricityResults.modificationItems).toBe(0);
    expect(results.totalCostSavings).toBe(1000);
  });
});
