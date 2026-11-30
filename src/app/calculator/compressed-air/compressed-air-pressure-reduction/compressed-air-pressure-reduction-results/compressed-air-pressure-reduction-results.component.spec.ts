import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CompressedAirPressureReductionResultsComponent } from './compressed-air-pressure-reduction-results.component';
import { Settings } from '../../../../shared/models/settings';
import { CompressedAirPressureReductionResults } from '../../../../shared/models/standalone';

function makeResults(baselineEnergyUse: number = 1500000): CompressedAirPressureReductionResults {
  return {
    baselineResults: { energyUse: baselineEnergyUse, energyCost: 99000 },
    modificationResults: { energyUse: 1200000, energyCost: 79200 },
    annualEnergySavings: 300000,
    annualCostSavings: 19800
  };
}

describe('CompressedAirPressureReductionResultsComponent', () => {
  let component: CompressedAirPressureReductionResultsComponent;
  let fixture: ComponentFixture<CompressedAirPressureReductionResultsComponent>;

  function cell(row: number, col: number): string {
    const rows: HTMLTableRowElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
    return rows[row].querySelectorAll('td')[col].textContent.replace(/\s+/g, ' ').trim();
  }

  function createComponent(modificationExists: boolean, results: CompressedAirPressureReductionResults = makeResults()): void {
    fixture = TestBed.createComponent(CompressedAirPressureReductionResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.componentRef.setInput('compressedAirPressureReductionResults', results);
    fixture.componentRef.setInput('modificationExists', modificationExists);
    // ngAfterViewInit sets the bound tableString, which fails the dev-mode no-changes check
    fixture.detectChanges(false);
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CompressedAirPressureReductionResultsComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('template visibility', () => {
    it('always shows the baseline results', () => {
      createComponent(false);
      expect(cell(1, 1)).toBe('1,500,000 kWh/yr');
      expect(cell(2, 1)).toBe('$99,000 /yr');
    });

    describe('without a modification', () => {
      beforeEach(() => createComponent(false));

      it('shows dashes for the modification energy use and cost', () => {
        expect(cell(1, 2)).toBe('—');
        expect(cell(2, 2)).toBe('—');
      });

      it('shows dashes for the savings', () => {
        expect(cell(3, 1)).toBe('—');
        expect(cell(4, 1)).toBe('—');
      });

      it('hides the exportable results table', () => {
        expect(fixture.nativeElement.querySelector('app-exportable-results-table')).toBeNull();
      });
    });

    describe('with a modification', () => {
      beforeEach(() => createComponent(true));

      it('shows the modification energy use and cost', () => {
        expect(cell(1, 2)).toBe('1,200,000 kWh/yr');
        expect(cell(2, 2)).toBe('$79,200 /yr');
      });

      it('shows the savings', () => {
        expect(cell(3, 1)).toBe('300,000 kWh');
        expect(cell(4, 1)).toBe('$19,800');
      });

      it('shows the exportable results table', () => {
        expect(fixture.nativeElement.querySelector('app-exportable-results-table')).not.toBeNull();
      });
    });
  });

  describe('table string', () => {
    it('captures the table text after view init', () => {
      createComponent(true);
      expect(component.tableString).toContain('Energy Use');
    });

    it('refreshes the table text and rendered values when results change', () => {
      createComponent(true);
      spyOn(component, 'updateTableString').and.callThrough();
      fixture.componentRef.setInput('compressedAirPressureReductionResults', makeResults(2000000));
      fixture.detectChanges(false);
      expect(component.updateTableString).toHaveBeenCalled();
      expect(cell(1, 1)).toBe('2,000,000 kWh/yr');
    });
  });
});
