import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AtmosphereResultsComponent } from './atmosphere-results.component';
import { AtmosphereService } from '../atmosphere.service';
import { AtmosphereLossOutput } from '../../../../shared/models/phast/losses/atmosphereLoss';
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

function makeOutput(overrides: Partial<AtmosphereLossOutput> = {}): AtmosphereLossOutput {
  return {
    baseline: { totalFuelUse: 12000, totalFuelCost: 3456.5, grossLoss: 1.5, losses: [] },
    modification: { totalFuelUse: 8000, totalFuelCost: 2000, grossLoss: 0.75, losses: [] },
    energyUnit: 'MMBtu',
    fuelSavings: 4000,
    costSavings: 1456.5,
    ...overrides,
  };
}

const EMPTY_OUTPUT: AtmosphereLossOutput = makeOutput({
  baseline: { totalFuelUse: 0, totalFuelCost: 0, grossLoss: 0, losses: [] },
  modification: { totalFuelUse: 0, totalFuelCost: 0, grossLoss: 0, losses: [] },
  fuelSavings: 0,
  costSavings: 0,
});

describe('AtmosphereResultsComponent', () => {
  let component: AtmosphereResultsComponent;
  let fixture: ComponentFixture<AtmosphereResultsComponent>;
  let serviceStub: Partial<AtmosphereService>;

  function normalize(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function tables(): Array<HTMLTableElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('table'));
  }

  function labels(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('label.group-label')).map(normalize);
  }

  function rowValues(table: HTMLTableElement): Array<string> {
    return Array.from(table.querySelectorAll('tr')).map(row => {
      const cells = row.querySelectorAll('td');
      expect(cells.length).toBe(2);
      return normalize(cells[1]);
    });
  }

  function createComponent(modificationExists: boolean): void {
    fixture = TestBed.createComponent(AtmosphereResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.componentRef.setInput('modificationExists', modificationExists);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceStub = { output: new BehaviorSubject<AtmosphereLossOutput>(makeOutput()) };
    await TestBed.configureTestingModule({
      declarations: [AtmosphereResultsComponent, SettingsLabelStubPipe, SigFigsStubPipe],
      providers: [{ provide: AtmosphereService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('tracks the output from the service', () => {
      createComponent(false);
      const output = makeOutput({ fuelSavings: 1 });
      serviceStub.output.next(output);
      expect(component.output).toBe(output);
    });

    it('unsubscribes on destroy', () => {
      createComponent(false);
      const before = component.output;
      fixture.destroy();
      serviceStub.output.next(makeOutput({ fuelSavings: 1 }));
      expect(component.output).toBe(before);
    });
  });

  describe('template visibility: modification', () => {
    it('shows only baseline results without a modification', () => {
      createComponent(false);
      expect(labels()).toEqual(['Baseline Results']);
      expect(tables().length).toBe(1);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(1);
    });

    it('shows modification and savings results with a modification', () => {
      createComponent(true);
      expect(labels()).toEqual(['Baseline Results', 'Modification Results', 'Savings']);
      expect(tables().length).toBe(3);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(3);
    });

    it('hides modification results when the modification is removed', () => {
      createComponent(true);
      fixture.componentRef.setInput('modificationExists', false);
      fixture.detectChanges();
      expect(tables().length).toBe(1);
    });
  });

  describe('result values', () => {
    it('renders baseline values', () => {
      createComponent(false);
      expect(rowValues(tables()[0])).toEqual(['12,000 MMBtu/yr', '$3,456.50', '1.5 MMBtu/hr']);
    });

    it('renders modification and savings values', () => {
      createComponent(true);
      expect(rowValues(tables()[1])).toEqual(['8,000 MMBtu/yr', '$2,000.00', '0.75 MMBtu/hr']);
      expect(rowValues(tables()[2])).toEqual(['4,000 MMBtu/yr', '$1,456.50']);
    });

    it('renders placeholders for zero values', () => {
      serviceStub.output.next(EMPTY_OUTPUT);
      createComponent(true);
      expect(rowValues(tables()[0])).toEqual(['— —', '— —', '— —']);
      expect(rowValues(tables()[1])).toEqual(['— —', '— —', '— —']);
      expect(rowValues(tables()[2])).toEqual(['— —', '— —']);
    });

    it('updates values when the output changes', () => {
      createComponent(true);
      serviceStub.output.next(makeOutput({ fuelSavings: 0, costSavings: 10 }));
      fixture.detectChanges();
      expect(rowValues(tables()[2])).toEqual(['— —', '$10.00']);
    });
  });
});
