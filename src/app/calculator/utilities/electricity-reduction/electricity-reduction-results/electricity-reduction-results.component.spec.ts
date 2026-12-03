import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ElectricityReductionResultsComponent } from './electricity-reduction-results.component';
import { ElectricityReductionResults } from '../../../../shared/models/standalone';
import { Settings } from '../../../../shared/models/settings';

function makeResults(): ElectricityReductionResults {
  return {
    baselineResults: { energyUse: 12345, energyCost: 1500, power: 75 },
    modificationResults: { energyUse: 10000, energyCost: 1200, power: 60 },
    annualEnergySavings: 2345,
    annualCostSavings: 300,
  };
}

describe('ElectricityReductionResultsComponent', () => {
  let component: ElectricityReductionResultsComponent;
  let fixture: ComponentFixture<ElectricityReductionResultsComponent>;

  function tables(): Array<HTMLTableElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('table'));
  }

  function labels(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('label.group-label')).map((l: HTMLElement) => l.textContent.trim());
  }

  function valueCells(table: HTMLTableElement): Array<string> {
    return Array.from(table.querySelectorAll('td.text-center')).map((td: HTMLElement) => td.textContent.trim());
  }

  function setup(modificationExists: boolean, results: ElectricityReductionResults = makeResults()) {
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.componentRef.setInput('electricityReductionResults', results);
    fixture.componentRef.setInput('modificationExists', modificationExists);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ElectricityReductionResultsComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(ElectricityReductionResultsComponent);
    component = fixture.componentInstance;
  });

  describe('template visibility', () => {
    it('shows only the baseline table when no modification exists', () => {
      setup(false);
      expect(labels()).toEqual(['Baseline Results']);
      expect(tables().length).toBe(1);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(1);
    });

    it('shows modification summary and savings tables when a modification exists', () => {
      setup(true);
      expect(labels()).toEqual(['Baseline Results', 'Modification Summary', 'Savings']);
      expect(tables().length).toBe(3);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(3);
    });

    it('hides the modification tables again when the modification is removed', () => {
      setup(true);
      fixture.componentRef.setInput('modificationExists', false);
      fixture.detectChanges();
      expect(labels()).toEqual(['Baseline Results']);
      expect(tables().length).toBe(1);
    });
  });

  describe('output rendering', () => {
    it('renders baseline results', () => {
      setup(false);
      expect(valueCells(tables()[0])).toEqual(['12,345 kWh', '$1,500', '75 kW']);
    });

    it('renders modification and savings results', () => {
      setup(true);
      expect(valueCells(tables()[1])).toEqual(['10,000 kWh', '$1,200', '60 kW']);
      expect(valueCells(tables()[2])).toEqual(['2,345 kWh', '$300']);
    });

    it('renders updated results when the input changes', () => {
      setup(true);
      const updated = makeResults();
      updated.baselineResults.energyUse = 999;
      updated.annualCostSavings = 42;
      fixture.componentRef.setInput('electricityReductionResults', updated);
      fixture.detectChanges();
      expect(valueCells(tables()[0])[0]).toBe('999 kWh');
      expect(valueCells(tables()[2])[1]).toBe('$42');
    });
  });

  describe('user actions', () => {
    it('copies each table text for export', () => {
      setup(true);
      component.updateTable0String();
      component.updateTable1String();
      component.updateTable2String();
      expect(component.table0String).toContain('Energy Use');
      expect(component.table1String).toContain('Energy Cost');
      expect(component.table2String).toContain('Annual Cost Savings');
    });
  });
});
