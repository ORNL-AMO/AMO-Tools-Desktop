import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AirHeatingResultsComponent } from './air-heating-results.component';
import { AirHeatingService } from '../air-heating.service';
import { AirHeatingOutput } from '../../../../shared/models/phast/airHeating';
import { Settings } from '../../../../shared/models/settings';

function makeSettings(unitsOfMeasure: string = 'Imperial'): Settings {
  return { unitsOfMeasure, phastRollupUnit: 'MMBtu' } as Settings;
}

function makeOutput(overrides: Partial<AirHeatingOutput> = {}): AirHeatingOutput {
  return {
    hxColdAir: 1500,
    hxOutletExhaust: 300,
    energySavings: 2500,
    costSavings: 12000,
    heatCapacityFlue: 400,
    heatCapacityAir: 500,
    baselineEnergy: 9000,
    modificationEnergy: 6500,
    ...overrides,
  };
}

const EMPTY_OUTPUT: AirHeatingOutput = makeOutput({
  hxColdAir: 0, hxOutletExhaust: 0, energySavings: 0, costSavings: 0,
  heatCapacityFlue: 0, heatCapacityAir: 0, baselineEnergy: 0, modificationEnergy: 0,
});

const ADDITIONAL_UNIT_CASES: Array<{ units: string, values: Array<string> }> = [
  { units: 'Imperial', values: ['1,500 Btu/hr', '300 ℉', '400 Btu/(hr-℉)', '500 Btu/(hr-℉)'] },
  { units: 'Metric', values: ['1,500 kJ/hr', '300 ℃', '400 J/(hr-℃)', '500 J/(hr-℃)'] },
  { units: 'Other', values: ['1,500', '300', '400', '500'] },
];

describe('AirHeatingResultsComponent', () => {
  let component: AirHeatingResultsComponent;
  let fixture: ComponentFixture<AirHeatingResultsComponent>;
  let serviceStub: Partial<AirHeatingService>;

  function normalize(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function tables(): Array<HTMLTableElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('table'));
  }

  function rowValues(table: HTMLTableElement): Array<string> {
    return Array.from(table.querySelectorAll('tr')).map(row => {
      const cells = row.querySelectorAll('td');
      expect(cells.length).toBe(2);
      return normalize(cells[1]);
    });
  }

  function rowLabels(table: HTMLTableElement): Array<string> {
    return Array.from(table.querySelectorAll('tr')).map(row => normalize(row.querySelector('td')));
  }

  function createComponent(settings: Settings = makeSettings(), inTreasureHunt?: boolean): void {
    fixture = TestBed.createComponent(AirHeatingResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    if (inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inTreasureHunt);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceStub = { airHeatingOutput: new BehaviorSubject<AirHeatingOutput>(makeOutput()) };
    await TestBed.configureTestingModule({
      declarations: [AirHeatingResultsComponent],
      providers: [{ provide: AirHeatingService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('tracks the output from the service', () => {
      createComponent();
      const output = makeOutput({ energySavings: 1 });
      serviceStub.airHeatingOutput.next(output);
      expect(component.output).toBe(output);
    });

    it('unsubscribes on destroy', () => {
      createComponent();
      const before = component.output;
      fixture.destroy();
      serviceStub.airHeatingOutput.next(makeOutput({ energySavings: 1 }));
      expect(component.output).toBe(before);
    });
  });

  describe('template visibility: output', () => {
    it('renders no tables when there is no output', () => {
      serviceStub.airHeatingOutput.next(undefined);
      createComponent();
      expect(tables().length).toBe(0);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(2);
    });

    it('renders annual savings values with units', () => {
      createComponent();
      const table = tables()[0];
      expect(rowLabels(table)).toEqual(['Baseline Energy', 'Modification Energy', 'Energy Savings', 'Cost Savings']);
      expect(rowValues(table)).toEqual(['9,000 MMBtu', '6,500 MMBtu', '2,500 MMBtu', '$12,000']);
    });

    it('renders placeholders for zero annual savings values', () => {
      serviceStub.airHeatingOutput.next(EMPTY_OUTPUT);
      createComponent();
      expect(rowValues(tables()[0])).toEqual(['— —', '— —', '— —', '— —']);
    });

    it('updates values when the output changes', () => {
      createComponent();
      serviceStub.airHeatingOutput.next(makeOutput({ baselineEnergy: 0, costSavings: 50 }));
      fixture.detectChanges();
      expect(rowValues(tables()[0])).toEqual(['— —', '6,500 MMBtu', '2,500 MMBtu', '$50']);
    });
  });

  describe('template visibility: additional results', () => {
    it('shows additional results by default outside treasure hunt', () => {
      createComponent(makeSettings(), false);
      expect(tables().length).toBe(2);
      expect(fixture.nativeElement.querySelector('.fa-chevron-down')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.fa-chevron-right')).toBeNull();
    });

    it('hides additional results by default in treasure hunt', () => {
      createComponent(makeSettings(), true);
      expect(tables().length).toBe(1);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(1);
      expect(fixture.nativeElement.querySelector('.fa-chevron-down')).toBeNull();
      expect(fixture.nativeElement.querySelector('.fa-chevron-right')).not.toBeNull();
    });

    it('toggles additional results when the label is clicked', () => {
      createComponent(makeSettings(), false);
      fixture.nativeElement.querySelector('label.group-label.p-1').click();
      fixture.detectChanges();
      expect(component.displayAdditionalResults).toBeFalse();
      expect(tables().length).toBe(1);
      expect(fixture.nativeElement.querySelector('.fa-chevron-right')).not.toBeNull();

      fixture.nativeElement.querySelector('label.group-label.p-1').click();
      fixture.detectChanges();
      expect(tables().length).toBe(2);
    });

    it('keeps the export table but hides the additional table when output is missing', () => {
      serviceStub.airHeatingOutput.next(undefined);
      createComponent(makeSettings(), false);
      expect(tables().length).toBe(0);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(2);
    });

    ADDITIONAL_UNIT_CASES.forEach(({ units, values }) => {
      it(`renders additional result values with ${units} units`, () => {
        createComponent(makeSettings(units));
        const table = tables()[1];
        expect(rowLabels(table)).toEqual(['Heat Transfered to Cold Air', 'Exhaust Gas Temperature Leaving Heat Exchanger', 'Heat Capacity of Flue', 'Heat Capacity of Air']);
        expect(rowValues(table)).toEqual(values);
      });
    });

    it('renders placeholders for zero additional result values', () => {
      serviceStub.airHeatingOutput.next(EMPTY_OUTPUT);
      createComponent();
      expect(rowValues(tables()[1])).toEqual(['— —', '— —', '— —', '— —']);
    });
  });
});
