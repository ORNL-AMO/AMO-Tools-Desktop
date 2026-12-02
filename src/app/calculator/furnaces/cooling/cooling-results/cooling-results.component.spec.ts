import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { CoolingResultsComponent } from './cooling-results.component';
import { CoolingService } from '../cooling.service';
import { Settings } from '../../../../shared/models/settings';
import { CoolingLossOutput } from '../../../../shared/models/phast/losses/coolingLoss';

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

function makeOutput(overrides: Partial<CoolingLossOutput> = {}): CoolingLossOutput {
  return {
    baseline: { totalFuelUse: 1000, totalFuelCost: 2500, grossLoss: 12.5, losses: [] },
    modification: { totalFuelUse: 600, totalFuelCost: 1500, grossLoss: 7.5, losses: [] },
    fuelSavings: 400,
    costSavings: 1000,
    energyUnit: 'MMBtu',
    ...overrides,
  };
}

function makeEmptyOutput(): CoolingLossOutput {
  return makeOutput({
    baseline: { totalFuelUse: 0, totalFuelCost: 0, grossLoss: 0, losses: [] },
    modification: { totalFuelUse: 0, totalFuelCost: 0, grossLoss: 0, losses: [] },
    fuelSavings: 0,
    costSavings: 0,
  });
}

describe('CoolingResultsComponent', () => {
  let component: CoolingResultsComponent;
  let fixture: ComponentFixture<CoolingResultsComponent>;
  let coolingService: { output: BehaviorSubject<CoolingLossOutput> };

  function tables(): Array<HTMLTableElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('table'));
  }

  function groupLabels(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('label.group-label'))
      .map((label: HTMLElement) => label.textContent.trim());
  }

  function valueCells(table: HTMLTableElement): Array<string> {
    return Array.from(table.querySelectorAll('tr'))
      .map((row: HTMLTableRowElement) => row.querySelectorAll('td')[1].textContent.replace(/\s+/g, ' ').trim());
  }

  function rowCellCounts(table: HTMLTableElement): Array<number> {
    return Array.from(table.querySelectorAll('tr')).map((row: HTMLTableRowElement) => row.querySelectorAll('td').length);
  }

  function createComponent(output: CoolingLossOutput, modificationExists: boolean) {
    coolingService.output.next(output);
    fixture = TestBed.createComponent(CoolingResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.componentRef.setInput('modificationExists', modificationExists);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    coolingService = { output: new BehaviorSubject<CoolingLossOutput>(undefined) };
    await TestBed.configureTestingModule({
      declarations: [CoolingResultsComponent, SettingsLabelStubPipe, SigFigsStubPipe],
      providers: [{ provide: CoolingService, useValue: coolingService }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('subscribes to the service output', () => {
      const output = makeOutput();
      createComponent(output, false);
      expect(component.output).toBe(output);
    });
  });

  describe('template visibility: modification', () => {
    it('shows only the baseline table without a modification', () => {
      createComponent(makeOutput(), false);
      expect(groupLabels()).toEqual(['Baseline Results']);
      expect(tables().length).toBe(1);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(1);
    });

    it('shows baseline, modification and savings tables with a modification', () => {
      createComponent(makeOutput(), true);
      expect(groupLabels()).toEqual(['Baseline Results', 'Modification Results', 'Savings']);
      expect(tables().length).toBe(3);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(3);
    });
  });

  describe('template visibility: values', () => {
    it('renders baseline values when present', () => {
      createComponent(makeOutput(), false);
      expect(rowCellCounts(tables()[0])).toEqual([2, 2, 2]);
      expect(valueCells(tables()[0])).toEqual(['1,000 MMBtu/yr', '$2,500.00', '12.5 MMBtu/hr']);
    });

    it('renders modification and savings values when present', () => {
      createComponent(makeOutput(), true);
      expect(rowCellCounts(tables()[1])).toEqual([2, 2, 2]);
      expect(valueCells(tables()[1])).toEqual(['600 MMBtu/yr', '$1,500.00', '7.5 MMBtu/hr']);
      expect(rowCellCounts(tables()[2])).toEqual([2, 2]);
      expect(valueCells(tables()[2])).toEqual(['400 MMBtu/yr', '$1,000.00']);
    });

    it('renders dashes for zero values', () => {
      createComponent(makeEmptyOutput(), true);
      tables().forEach(table => {
        expect(rowCellCounts(table).every(count => count == 2)).toBeTrue();
        valueCells(table).forEach(cell => expect(cell).toBe('— —'));
      });
    });

    it('updates when the service emits new output', () => {
      createComponent(makeEmptyOutput(), false);
      coolingService.output.next(makeOutput());
      fixture.detectChanges();
      expect(valueCells(tables()[0])).toEqual(['1,000 MMBtu/yr', '$2,500.00', '12.5 MMBtu/hr']);
    });
  });

  describe('copy tables', () => {
    it('captures the table text for export', () => {
      createComponent(makeOutput(), true);
      component.updateTable0String();
      component.updateTable1String();
      component.updateTable2String();
      expect(component.table0String).toContain('Fuel Use');
      expect(component.table1String).toContain('Gross Loss');
      expect(component.table2String).toContain('Annual Cost Savings');
    });
  });

  describe('destroy', () => {
    it('stops following output after destroy', () => {
      const output = makeOutput();
      createComponent(output, false);
      fixture.destroy();
      coolingService.output.next(makeEmptyOutput());
      expect(component.output).toBe(output);
    });
  });
});
