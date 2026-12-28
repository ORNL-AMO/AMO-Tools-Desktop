import { TestBed } from '@angular/core/testing';

import { RollupSummaryTableComponent, RollupSummaryTableData } from './rollup-summary-table.component';

function makeRow(costSavings: number, implementationCosts: number): RollupSummaryTableData {
  return {
    equipmentName: 'Steam assessment',
    modificationName: 'Boiler economizer',
    baselineEnergyUse: 100,
    modificationEnergyUse: 90,
    baselineCost: 500000,
    modificationCost: 500000 - costSavings,
    costSavings,
    implementationCosts,
    payBackPeriod: (implementationCosts / costSavings) * 12,
    currencyUnit: '$',
  };
}

describe('RollupSummaryTableComponent', () => {
  let component: RollupSummaryTableComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [RollupSummaryTableComponent],
    }).overrideTemplate(RollupSummaryTableComponent, '');
    component = TestBed.createComponent(RollupSummaryTableComponent).componentInstance;
    component.equipmentType = 'Steam System';
  });

  it('matches the row payback in months when there is one row', () => {
    component.tableData = [makeRow(156776, 500000)];
    component.ngOnInit();
    expect(component.totalPaybackPeriod).toBeCloseTo(38.27, 2);
    expect(component.totalPaybackPeriod).toBeCloseTo(component.tableData[0].payBackPeriod);
  });

  it('calculates total payback in months from summed costs and savings', () => {
    component.tableData = [makeRow(10000, 5000), makeRow(20000, 25000)];
    component.ngOnInit();
    expect(component.totalPaybackPeriod).toBeCloseTo(12);
  });

  it('shows zero total payback when there are no implementation costs', () => {
    component.tableData = [makeRow(10000, 0)];
    component.ngOnInit();
    expect(component.totalPaybackPeriod).toBe(0);
  });
});
