import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CashFlowResultsComponent } from './cash-flow-results.component';
import { CashFlowFinalResults, CashFlowOutputsAndResults, CashFlowResults } from '../cash-flow';

const EMPTY_VALUE = '— —';

const COST_SAVINGS_ROWS: Array<{ label: string, key: keyof CashFlowResults }> = [
  { label: 'Total Costs', key: 'totalCosts' },
  { label: 'Capital', key: 'capital' },
  { label: 'Operating', key: 'operating' },
  { label: 'Disposal', key: 'disposal' },
  { label: 'Other Costs', key: 'otherCosts' },
  { label: 'Total Savings', key: 'totalSavings' },
  { label: 'Energy', key: 'energy' },
  { label: 'Other Savings', key: 'otherSavings' },
  { label: 'Salvage', key: 'salvage' },
];

const FINAL_ROWS: Array<{ label: string, key: keyof CashFlowFinalResults, value: number, expected: string }> = [
  { label: 'Net Present Value (NPV)', key: 'netPresentValue', value: 12345.4, expected: '$12,345' },
  { label: 'Annual Worth (AW)', key: 'annualWorth', value: 1234.567, expected: '$1,234.57 /yr' },
  { label: 'Simple Payback', key: 'payback', value: 2.345, expected: '2.35 yr' },
  { label: 'Savings-to-Investment Ratio (SIR)', key: 'sir', value: 1.5, expected: '1.5' },
  { label: 'Internal Rate of Return (IRR)', key: 'irr', value: 12.345, expected: '12.35%' },
  { label: 'Return on Investment (ROI)', key: 'roi', value: 45.678, expected: '45.68%' },
];

function makeCashFlowResults(value: number): CashFlowResults {
  return {
    totalCosts: value, capital: value, operating: value, disposal: value, otherCosts: value,
    totalSavings: value, energy: value, otherSavings: value, salvage: value,
  };
}

function makeFinalResults(useValues: boolean): CashFlowFinalResults {
  const results = {} as CashFlowFinalResults;
  FINAL_ROWS.forEach(row => results[row.key] = useValues ? row.value : 0);
  return results;
}

function makeOutputsAndResults(presentValue: CashFlowResults, annualWorth: CashFlowResults, finalResults: CashFlowFinalResults): CashFlowOutputsAndResults {
  return {
    presentValueCashFlowResults: presentValue,
    annualWorthCashFlowResults: annualWorth,
    cashFlowFinalResults: finalResults,
  } as CashFlowOutputsAndResults;
}

function getRowCells(table: HTMLElement, label: string): Array<string> {
  const row = Array.from(table.querySelectorAll('tbody tr'))
    .find(tr => tr.querySelector('td')?.textContent.trim() === label);
  return Array.from(row.querySelectorAll('td')).map(td => td.textContent.replace(/\s+/g, ' ').trim());
}

describe('CashFlowResultsComponent', () => {
  let component: CashFlowResultsComponent;
  let fixture: ComponentFixture<CashFlowResultsComponent>;

  function render(outputsAndResults: CashFlowOutputsAndResults) {
    fixture.componentRef.setInput('cashFlowOutputsAndResults', outputsAndResults);
    fixture.detectChanges();
  }

  function costTable(): HTMLElement {
    return fixture.nativeElement.querySelectorAll('table')[0];
  }

  function finalTable(): HTMLElement {
    return fixture.nativeElement.querySelectorAll('table')[1];
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CashFlowResultsComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(CashFlowResultsComponent);
    component = fixture.componentInstance;
  });

  describe('initialization', () => {
    it('creates the component', () => {
      render(makeOutputsAndResults(makeCashFlowResults(1), makeCashFlowResults(1), makeFinalResults(true)));
      expect(component).toBeTruthy();
    });
  });

  describe('present value / annual worth table', () => {
    COST_SAVINGS_ROWS.forEach(row => {
      it(`shows currency values in the ${row.label} row when both values are non-zero`, () => {
        render(makeOutputsAndResults(makeCashFlowResults(1500.4), makeCashFlowResults(250.6), makeFinalResults(true)));
        const cells = getRowCells(costTable(), row.label);
        expect(cells.length).toBe(3);
        expect(cells[1]).toBe('$1,500');
        expect(cells[2]).toBe('$251');
      });

      it(`shows placeholders in the ${row.label} row when both values are zero`, () => {
        render(makeOutputsAndResults(makeCashFlowResults(0), makeCashFlowResults(0), makeFinalResults(true)));
        const cells = getRowCells(costTable(), row.label);
        expect(cells.length).toBe(3);
        expect(cells[1]).toBe(EMPTY_VALUE);
        expect(cells[2]).toBe(EMPTY_VALUE);
      });

      it(`shows a value and a placeholder in the ${row.label} row when only present value is non-zero`, () => {
        render(makeOutputsAndResults(makeCashFlowResults(1500.4), makeCashFlowResults(0), makeFinalResults(true)));
        const cells = getRowCells(costTable(), row.label);
        expect(cells.length).toBe(3);
        expect(cells[1]).toBe('$1,500');
        expect(cells[2]).toBe(EMPTY_VALUE);
      });

      it(`shows a placeholder and a value in the ${row.label} row when only annual worth is non-zero`, () => {
        render(makeOutputsAndResults(makeCashFlowResults(0), makeCashFlowResults(250.6), makeFinalResults(true)));
        const cells = getRowCells(costTable(), row.label);
        expect(cells.length).toBe(3);
        expect(cells[1]).toBe(EMPTY_VALUE);
        expect(cells[2]).toBe('$251');
      });
    });

    it('updates the rendered values when the input changes', () => {
      render(makeOutputsAndResults(makeCashFlowResults(1500.4), makeCashFlowResults(250.6), makeFinalResults(true)));
      render(makeOutputsAndResults(makeCashFlowResults(0), makeCashFlowResults(99), makeFinalResults(true)));
      const cells = getRowCells(costTable(), 'Energy');
      expect(cells[1]).toBe(EMPTY_VALUE);
      expect(cells[2]).toBe('$99');
    });
  });

  describe('final results table', () => {
    FINAL_ROWS.forEach(row => {
      it(`shows the formatted ${row.label} when non-zero`, () => {
        render(makeOutputsAndResults(makeCashFlowResults(1), makeCashFlowResults(1), makeFinalResults(true)));
        const cells = getRowCells(finalTable(), row.label);
        expect(cells.length).toBe(2);
        expect(cells[1]).toBe(row.expected);
      });

      it(`shows a placeholder for ${row.label} when zero`, () => {
        render(makeOutputsAndResults(makeCashFlowResults(1), makeCashFlowResults(1), makeFinalResults(false)));
        const cells = getRowCells(finalTable(), row.label);
        expect(cells.length).toBe(2);
        expect(cells[1]).toBe(EMPTY_VALUE);
      });
    });
  });

  describe('copy table strings', () => {
    it('updateTableString1 copies the first table text', () => {
      render(makeOutputsAndResults(makeCashFlowResults(1500.4), makeCashFlowResults(250.6), makeFinalResults(true)));
      component.updateTableString1();
      expect(component.tableString1).toContain('Total Costs');
      expect(component.tableString1).toContain('$1,500');
    });

    it('updateTableString2 copies the second table text', () => {
      render(makeOutputsAndResults(makeCashFlowResults(1), makeCashFlowResults(1), makeFinalResults(true)));
      component.updateTableString2();
      expect(component.tableString2).toContain('Net Present Value (NPV)');
      expect(component.tableString2).toContain('$12,345');
    });
  });
});
