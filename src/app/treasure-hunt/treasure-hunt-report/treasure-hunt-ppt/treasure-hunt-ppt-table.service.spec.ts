import { TestBed } from '@angular/core/testing';
import { TreasureHuntPptTableService } from './treasure-hunt-ppt-table.service';
import { TreasureHuntReportService } from '../treasure-hunt-report.service';
import { FeatureFlagService } from '../../../shared/feature-flag.service';
import { OpportunityCardData } from '../../treasure-chest/opportunity-cards/opportunity-cards.service';
import { Settings } from '../../../shared/models/settings';

describe('TreasureHuntPptTableService', () => {
  let service: TreasureHuntPptTableService;
  const imperial = { unitsOfMeasure: 'Imperial' } as Settings;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        TreasureHuntPptTableService,
        { provide: TreasureHuntReportService, useValue: {} },
        { provide: FeatureFlagService, useValue: {} },
      ]
    });
    service = TestBed.inject(TreasureHuntPptTableService);
  });

  function mixedWaterCard(additionalSavings: number): OpportunityCardData {
    return {
      annualCostSavings: 52560 + 105120 + additionalSavings,
      implementationCost: 1000,
      paybackPeriod: 0.5,
      annualEnergySavings: [
        { savings: 10512, label: 'Water', energyUnit: 'kgal' },
        { savings: 10512, label: 'Waste Water', energyUnit: 'kgal' }
      ],
      percentSavings: [
        { percent: 10, label: 'Water', baselineCost: 100000, modificationCost: 100000 - 52560 },
        { percent: 10, label: 'Waste Water', baselineCost: 200000, modificationCost: 200000 - 105120 }
      ],
      opportunitySheet: { opportunityCost: { material: 600, labor: 400 } }
    } as OpportunityCardData;
  }

  it('shows each utility its own cost savings on opportunity slides', () => {
    const rows = service.getOpportunitySlideRows(mixedWaterCard(0), imperial);

    expect(rows.map(row => row[0])).toEqual(['Water', 'Wastewater']);
    expect(rows[0][3]).toBe('$52,560.00');
    expect(rows[1][3]).toBe('$105,120.00');
  });

  it('puts shared costs, payback, and non-utility savings on the first row only', () => {
    const rows = service.getOpportunitySlideRows(mixedWaterCard(500), imperial);

    expect(rows[0][3]).toBe('$53,060.00');
    expect(rows[0][4]).toBe('$600.00');
    expect(rows[0][7]).toBe('$1,000.00');
    expect(rows[1].slice(4)).toEqual(['', '', '', '', '']);
  });

  it('shows water unit cost per kgal or m3, rounded', () => {
    expect(service.getWaterUnitCost(0.0024999999999999996)).toBe('$2.50');
    expect(service.getWaterUnitCost(undefined)).toBe('-');
  });
});
