import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Co2SavingsResultsComponent } from './co2-savings-results.component';
import { Co2SavingsData, Co2SavingsService } from '../co2-savings.service';

function makeData(totalEmissionOutput: number): Co2SavingsData {
  return { energyType: 'fuel', totalEmissionOutputRate: 53.06, electricityUse: 10, totalEmissionOutput };
}

describe('Co2SavingsResultsComponent', () => {
  let component: Co2SavingsResultsComponent;
  let fixture: ComponentFixture<Co2SavingsResultsComponent>;
  let serviceStub: Partial<Co2SavingsService>;

  function rowCells(): Array<Array<string>> {
    return Array.from(fixture.nativeElement.querySelectorAll('tbody tr')).map((tr: HTMLElement) =>
      Array.from(tr.querySelectorAll('td')).map(td => td.textContent.replace(/\s+/g, ' ').trim()));
  }

  function createComponent(inputs: { baseline: Array<Co2SavingsData>, modification: Array<Co2SavingsData>, baselineTotal: number, modificationTotal: number }): void {
    fixture = TestBed.createComponent(Co2SavingsResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('baselineData', inputs.baseline);
    fixture.componentRef.setInput('modificationData', inputs.modification);
    fixture.componentRef.setInput('baselineTotal', inputs.baselineTotal);
    fixture.componentRef.setInput('modificationTotal', inputs.modificationTotal);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceStub = { emissionsUnit: 'Metric' };
    await TestBed.configureTestingModule({
      declarations: [Co2SavingsResultsComponent],
      providers: [{ provide: Co2SavingsService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  describe('initialization', () => {
    it('uses the tonne label for Metric emissions', () => {
      createComponent({ baseline: [makeData(1)], modification: [], baselineTotal: 1, modificationTotal: 0 });
      expect(component.emissionsUnitLabel).toBe('tonne CO<sub>2</sub>');
    });

    it('uses the ton label for Imperial emissions', () => {
      serviceStub.emissionsUnit = 'Imperial';
      createComponent({ baseline: [makeData(1)], modification: [], baselineTotal: 1, modificationTotal: 0 });
      expect(component.emissionsUnitLabel).toBe('ton CO<sub>2</sub>');
    });
  });

  describe('table rendering', () => {
    it('renders baseline rows only, without a modification summary, when there is no modification', () => {
      createComponent({ baseline: [makeData(10), makeData(20)], modification: [], baselineTotal: 30, modificationTotal: 0 });
      const rows = rowCells();
      expect(rows[0]).toEqual(['Baseline Summary']);
      expect(rows[1]).toEqual(['Energy Use #1', '10.0 tonne CO2']);
      expect(rows[2]).toEqual(['Energy Use #2', '20.0 tonne CO2']);
      expect(rows.some(r => r[0] === 'Modification Summary')).toBeFalse();
      expect(rows.length).toBe(7);
    });

    it('renders the modification summary and rows when a modification exists', () => {
      createComponent({ baseline: [makeData(10)], modification: [makeData(4), makeData(2)], baselineTotal: 10, modificationTotal: 6 });
      const rows = rowCells();
      expect(rows[2]).toEqual(['Modification Summary']);
      expect(rows[3]).toEqual(['Energy Use #1', '4.0 tonne CO2']);
      expect(rows[4]).toEqual(['Energy Use #2', '2.0 tonne CO2']);
      expect(rows.length).toBe(9);
    });

    it('renders totals and savings', () => {
      createComponent({ baseline: [makeData(10)], modification: [makeData(4)], baselineTotal: 10, modificationTotal: 4 });
      const rows = rowCells();
      expect(rows.find(r => r[0] === 'Baseline Total')[1]).toBe('10.0 tonne CO2');
      expect(rows.find(r => r[0] === 'Modification Total')[1]).toBe('4.0 tonne CO2');
      expect(rows.find(r => r[0] === 'Total Savings')[1]).toBe('6.0 tonne CO2');
    });

    it('updates the rows when inputs change', () => {
      createComponent({ baseline: [makeData(10)], modification: [], baselineTotal: 10, modificationTotal: 0 });
      fixture.componentRef.setInput('modificationData', [makeData(3)]);
      fixture.componentRef.setInput('modificationTotal', 3);
      fixture.detectChanges();
      const rows = rowCells();
      expect(rows.some(r => r[0] === 'Modification Summary')).toBeTrue();
      expect(rows.find(r => r[0] === 'Total Savings')[1]).toBe('7.0 tonne CO2');
    });
  });

  describe('copy table', () => {
    it('updateTable0String copies the table text', () => {
      createComponent({ baseline: [makeData(10)], modification: [], baselineTotal: 10, modificationTotal: 0 });
      component.updateTable0String();
      expect(component.table0String).toContain('Baseline Summary');
    });
  });
});
