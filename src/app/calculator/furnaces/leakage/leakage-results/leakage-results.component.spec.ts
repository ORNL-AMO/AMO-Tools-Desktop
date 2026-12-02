import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { LeakageResultsComponent } from './leakage-results.component';
import { LeakageService } from '../leakage.service';
import { LeakageLossOutput } from '../../../../shared/models/phast/losses/leakageLoss';

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

@Pipe({ name: 'sigFigs', standalone: false })
class SigFigsStubPipe implements PipeTransform {
  transform(value: number): string {
    return String(value);
  }
}

function makeOutput(values: number = 0): LeakageLossOutput {
  return {
    baseline: { totalFuelUse: values * 1000, totalFuelCost: values * 10, grossLoss: values * 2, losses: [] },
    modification: { totalFuelUse: values * 500, totalFuelCost: values * 5, grossLoss: values, losses: [] },
    fuelSavings: values * 500,
    costSavings: values * 5,
    energyUnit: 'MMBtu',
  };
}

const DASHES = '— —';

const BASELINE_ROWS: Array<{ row: number, label: string, value: string }> = [
  { row: 0, label: 'Fuel Use', value: '1,000 MMBtu/yr' },
  { row: 1, label: 'Fuel Cost', value: '$10.00' },
  { row: 2, label: 'Gross Loss', value: '2 MMBtu/hr' },
];

const MODIFICATION_ROWS: Array<{ row: number, label: string, value: string }> = [
  { row: 0, label: 'Fuel Use', value: '500 MMBtu/yr' },
  { row: 1, label: 'Fuel Cost', value: '$5.00' },
  { row: 2, label: 'Gross Loss', value: '1 MMBtu/hr' },
];

const SAVINGS_ROWS: Array<{ row: number, label: string, value: string }> = [
  { row: 0, label: 'Fuel Savings', value: '500 MMBtu/yr' },
  { row: 1, label: 'Annual Cost Savings', value: '$5.00' },
];

describe('LeakageResultsComponent', () => {
  let component: LeakageResultsComponent;
  let fixture: ComponentFixture<LeakageResultsComponent>;
  let serviceStub: Partial<LeakageService>;

  function normalize(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function getTables(): Array<HTMLTableElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('table'));
  }

  function getCells(tableIndex: number, row: number): Array<string> {
    const rowElement = getTables()[tableIndex].querySelectorAll('tr')[row];
    return Array.from(rowElement.querySelectorAll('td')).map(normalize);
  }

  function getGroupLabels(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('label.group-label')).map(normalize);
  }

  function createComponent(modificationExists: boolean, output: LeakageLossOutput): void {
    (serviceStub.output as BehaviorSubject<LeakageLossOutput>).next(output);
    fixture = TestBed.createComponent(LeakageResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('modificationExists', modificationExists);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceStub = { output: new BehaviorSubject<LeakageLossOutput>(undefined) };

    await TestBed.configureTestingModule({
      declarations: [LeakageResultsComponent, SettingsLabelStubPipe, SigFigsStubPipe],
      providers: [{ provide: LeakageService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('subscribes to the service output', () => {
      const output = makeOutput(1);
      createComponent(false, output);
      expect(component.output).toBe(output);
    });

    it('updates when the service output changes', () => {
      createComponent(false, makeOutput(0));
      (serviceStub.output as BehaviorSubject<LeakageLossOutput>).next(makeOutput(1));
      fixture.detectChanges();
      expect(getCells(0, 0)).toEqual(['Fuel Use', '1,000 MMBtu/yr']);
    });
  });

  describe('modification visibility', () => {
    it('shows only the baseline table without a modification', () => {
      createComponent(false, makeOutput(1));
      expect(getTables().length).toBe(1);
      expect(getGroupLabels()).toEqual(['Baseline Results']);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(1);
    });

    it('shows modification and savings tables with a modification', () => {
      createComponent(true, makeOutput(1));
      expect(getTables().length).toBe(3);
      expect(getGroupLabels()).toEqual(['Baseline Results', 'Modification Results', 'Savings']);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(3);
    });
  });

  describe('result values', () => {
    BASELINE_ROWS.forEach(({ row, label, value }) => {
      it(`shows baseline ${label} when present`, () => {
        createComponent(true, makeOutput(1));
        expect(getCells(0, row)).toEqual([label, value]);
      });

      it(`shows dashes for baseline ${label} when zero`, () => {
        createComponent(true, makeOutput(0));
        expect(getCells(0, row)).toEqual([label, DASHES]);
      });
    });

    MODIFICATION_ROWS.forEach(({ row, label, value }) => {
      it(`shows modification ${label} when present`, () => {
        createComponent(true, makeOutput(1));
        expect(getCells(1, row)).toEqual([label, value]);
      });

      it(`shows dashes for modification ${label} when zero`, () => {
        createComponent(true, makeOutput(0));
        expect(getCells(1, row)).toEqual([label, DASHES]);
      });
    });

    SAVINGS_ROWS.forEach(({ row, label, value }) => {
      it(`shows ${label} when present`, () => {
        createComponent(true, makeOutput(1));
        expect(getCells(2, row)).toEqual([label, value]);
      });

      it(`shows dashes for ${label} when zero`, () => {
        createComponent(true, makeOutput(0));
        expect(getCells(2, row)).toEqual([label, DASHES]);
      });
    });
  });

  describe('copy tables', () => {
    it('reads each table text for export', () => {
      createComponent(true, makeOutput(1));
      component.updateTable0String();
      component.updateTable1String();
      component.updateTable2String();
      expect(component.table0String).toContain('Fuel Use');
      expect(component.table1String).toContain('Gross Loss');
      expect(component.table2String).toContain('Annual Cost Savings');
    });
  });

  describe('destroy', () => {
    it('stops following the service output after destroy', () => {
      const output = makeOutput(1);
      createComponent(false, output);
      fixture.destroy();
      (serviceStub.output as BehaviorSubject<LeakageLossOutput>).next(makeOutput(2));
      expect(component.output).toBe(output);
    });
  });
});
