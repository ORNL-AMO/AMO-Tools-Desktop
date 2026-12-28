import { TestBed } from '@angular/core/testing';

import { PhastRollupFurnaceSummaryTableComponent } from './phast-rollup-furnace-summary-table.component';
import { PhastReportRollupService } from '../../phast-report-rollup.service';
import { PhastResultsData } from '../../report-rollup-models';
import { PhastResultsService } from '../../../phast/phast-results.service';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../shared/models/settings';

function makeResult(costSavings: number, implementationCosts: number): PhastResultsData {
  return {
    name: 'Furnace',
    modName: 'Reduce excess air',
    settings: { energyResultUnit: 'MMBtu' },
    baselineResults: { annualCost: 500000, energyPerMass: 1 },
    modificationResults: {
      annualCost: 500000 - costSavings,
      energyPerMass: 1,
      implementationCosts,
      paybackPeriod: (implementationCosts / costSavings) * 12,
    },
  } as PhastResultsData;
}

describe('PhastRollupFurnaceSummaryTableComponent', () => {
  let component: PhastRollupFurnaceSummaryTableComponent;
  let rollupService: { selectedPhastResults: Array<PhastResultsData> };

  beforeEach(() => {
    rollupService = { selectedPhastResults: [] };
    TestBed.configureTestingModule({
      declarations: [PhastRollupFurnaceSummaryTableComponent],
      providers: [
        ConvertUnitsService,
        { provide: PhastResultsService, useValue: { getAvailableHeat: () => 50 } },
        { provide: PhastReportRollupService, useValue: rollupService },
      ],
    }).overrideTemplate(PhastRollupFurnaceSummaryTableComponent, '');
    component = TestBed.createComponent(PhastRollupFurnaceSummaryTableComponent).componentInstance;
    component.settings = { currency: '$', phastRollupUnit: 'MMBtu' } as Settings;
  });

  it('matches the row payback in months when there is one row', () => {
    rollupService.selectedPhastResults = [makeResult(10000, 5000)];
    component.ngOnInit();
    expect(component.totalPaybackPeriod).toBeCloseTo(6);
    expect(component.totalPaybackPeriod).toBeCloseTo(component.tableData[0].paybackPeriod);
  });

  it('calculates total payback in months from summed costs and savings', () => {
    rollupService.selectedPhastResults = [makeResult(10000, 5000), makeResult(20000, 25000)];
    component.ngOnInit();
    expect(component.totalPaybackPeriod).toBeCloseTo(12);
  });
});
