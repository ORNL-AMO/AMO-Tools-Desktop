import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { FlueGasResultsComponent } from './flue-gas-results.component';
import { FlueGasService } from '../flue-gas.service';
import { FlueGasOutput, FlueGasResult } from '../../../../shared/models/phast/losses/flueGas';
import { Settings } from '../../../../shared/models/settings';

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

function makeResult(overrides: Partial<FlueGasResult> = {}): FlueGasResult {
  return {
    calculatedFlueGasO2: 2,
    calculatedExcessAir: 10,
    flueGasLosses: 1.25,
    fuelUse: 1500,
    fuelCost: 4500,
    availableHeat: 80,
    energyUnit: 'MMBtu',
    ...overrides,
  } as FlueGasResult;
}

function makeOutput(overrides: Partial<FlueGasOutput> = {}): FlueGasOutput {
  return {
    baseline: makeResult(),
    modification: makeResult({ fuelUse: 1000, fuelCost: 3000, flueGasLosses: 0.75 }),
    fuelSavings: 500,
    costSavings: 1500,
    ...overrides,
  } as FlueGasOutput;
}

function makeEmptyOutput(): FlueGasOutput {
  const empty = { fuelUse: 0, fuelCost: 0, flueGasLosses: 0 };
  return makeOutput({ baseline: makeResult(empty), modification: makeResult(empty), fuelSavings: 0, costSavings: 0 });
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const DASHES = '— —';

describe('FlueGasResultsComponent', () => {
  let component: FlueGasResultsComponent;
  let fixture: ComponentFixture<FlueGasResultsComponent>;
  let output: BehaviorSubject<FlueGasOutput>;

  function getTables(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('table'));
  }

  function getLabels(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('label.group-label'))
      .map((label: HTMLElement) => label.textContent.trim());
  }

  // value cells (all cells after the label cell) for every row of a table
  function getValueCells(table: HTMLElement): Array<Array<string>> {
    return Array.from(table.querySelectorAll('tr')).map((row: HTMLElement) =>
      Array.from(row.querySelectorAll('td')).slice(1).map((cell: HTMLElement) => collapseWhitespace(cell.textContent)));
  }

  function createComponent(modificationExists: boolean, initialOutput: FlueGasOutput = makeOutput()): void {
    output.next(initialOutput);
    fixture = TestBed.createComponent(FlueGasResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.componentRef.setInput('modificationExists', modificationExists);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    output = new BehaviorSubject<FlueGasOutput>(undefined);
    const flueGasServiceMock = { output } as Partial<FlueGasService>;

    await TestBed.configureTestingModule({
      declarations: [FlueGasResultsComponent, SettingsLabelStubPipe, SigFigsStubPipe],
      providers: [{ provide: FlueGasService, useValue: flueGasServiceMock }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('assigns the output from the service', () => {
      const initial = makeOutput();
      createComponent(false, initial);
      expect(component.output).toBe(initial);
    });
  });

  describe('modification visibility', () => {
    it('shows only the baseline table when no modification exists', () => {
      createComponent(false);
      expect(getTables().length).toBe(1);
      expect(getLabels()).toEqual(['Baseline Results']);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(1);
    });

    it('shows baseline, modification and savings tables when a modification exists', () => {
      createComponent(true);
      expect(getTables().length).toBe(3);
      expect(getLabels()).toEqual(['Baseline Results', 'Modification Results', 'Savings']);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(3);
    });
  });

  describe('result values', () => {
    it('shows baseline values with units', () => {
      createComponent(false);
      expect(getValueCells(getTables()[0])).toEqual([
        ['1,500 MMBtu/yr'],
        ['$4,500.00'],
        ['1.25 MMBtu/hr'],
      ]);
    });

    it('shows modification values with units', () => {
      createComponent(true);
      expect(getValueCells(getTables()[1])).toEqual([
        ['1,000 MMBtu/yr'],
        ['$3,000.00'],
        ['0.75 MMBtu/hr'],
      ]);
    });

    it('shows savings values with units', () => {
      createComponent(true);
      expect(getValueCells(getTables()[2])).toEqual([
        ['500 MMBtu/yr'],
        ['$1,500.00'],
      ]);
    });

    it('shows dashes in every table when all results are zero', () => {
      createComponent(true, makeEmptyOutput());
      getTables().forEach((table: HTMLElement) => {
        getValueCells(table).forEach((cells: Array<string>) => expect(cells).toEqual([DASHES]));
      });
    });

    it('updates rendered values when the service emits new output', () => {
      createComponent(false);
      output.next(makeEmptyOutput());
      fixture.detectChanges();
      expect(getValueCells(getTables()[0])).toEqual([[DASHES], [DASHES], [DASHES]]);
    });
  });

  describe('destroy', () => {
    it('stops updating output after destroy', () => {
      const initial = makeOutput();
      createComponent(false, initial);
      fixture.destroy();
      output.next(makeEmptyOutput());
      expect(component.output).toBe(initial);
    });
  });
});
