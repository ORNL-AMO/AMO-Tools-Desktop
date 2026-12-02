import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { HeatCascadingResultsComponent } from './heat-cascading-results.component';
import { HeatCascadingService } from '../heat-cascading.service';
import { Settings } from '../../../../shared/models/settings';
import { HeatCascadingOutput } from '../../../../shared/models/phast/heatCascading';

function makeOutput(overrides: Partial<HeatCascadingOutput> = {}): HeatCascadingOutput {
  return {
    priFlueVolume: 12345,
    hxEnergyRate: 1.5,
    eqEnergySupply: 2.25,
    effOppHours: 8000,
    priExcessAir: 15,
    priAvailableHeat: 60,
    secExcessAir: 20,
    secAvailableHeat: 55,
    energySavings: 3000,
    hourlySavings: 1,
    baselineEnergy: 9000,
    modificationEnergy: 6000,
    costSavings: 15000,
    ...overrides,
  } as HeatCascadingOutput;
}

const SAVINGS_ROWS: Array<{ label: string, field: keyof HeatCascadingOutput, text: string }> = [
  { label: 'Baseline Energy', field: 'baselineEnergy', text: '9,000 MMBtu' },
  { label: 'Modification Energy', field: 'modificationEnergy', text: '6,000 MMBtu' },
  { label: 'Energy Savings', field: 'energySavings', text: '3,000 MMBtu' },
  { label: 'Cost Savings', field: 'costSavings', text: '$15,000' },
];

const ADDITIONAL_ROWS: Array<{ label: string, field: keyof HeatCascadingOutput, text: string }> = [
  { label: 'Volume of Flue Gases (Primary Process)', field: 'priFlueVolume', text: '12,345 scfh' },
  { label: 'Recovered Heat', field: 'hxEnergyRate', text: '1.5 MMBtu/hr' },
  { label: 'Gross Heat Required for Secondary Process', field: 'eqEnergySupply', text: '2.25 MMBtu/hr' },
  { label: 'Heat Recovery Operating Hours', field: 'effOppHours', text: '8,000 hrs/yr' },
];

describe('HeatCascadingResultsComponent', () => {
  let component: HeatCascadingResultsComponent;
  let fixture: ComponentFixture<HeatCascadingResultsComponent>;
  let heatCascadingOutput: BehaviorSubject<HeatCascadingOutput>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function rowValue(label: string): string {
    const row = Array.from(fixture.nativeElement.querySelectorAll('table tr'))
      .find((tr: HTMLElement) => tr.querySelector('td').textContent.trim() === label) as HTMLElement;
    return row.querySelectorAll('td')[1].textContent.replace(/\s+/g, ' ').trim();
  }

  function rowCellCount(label: string): number {
    const row = Array.from(fixture.nativeElement.querySelectorAll('table tr'))
      .find((tr: HTMLElement) => tr.querySelector('td').textContent.trim() === label) as HTMLElement;
    return row.querySelectorAll('td').length;
  }

  function createComponent(inputs: { inTreasureHunt?: boolean, unitsOfMeasure?: string } = {}): void {
    fixture = TestBed.createComponent(HeatCascadingResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: inputs.unitsOfMeasure ?? 'Imperial', phastRollupUnit: 'MMBtu' } as Settings);
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    heatCascadingOutput = new BehaviorSubject<HeatCascadingOutput>(undefined);
    const serviceStub: Partial<HeatCascadingService> = { heatCascadingOutput: heatCascadingOutput };

    await TestBed.configureTestingModule({
      declarations: [HeatCascadingResultsComponent],
      providers: [{ provide: HeatCascadingService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('shows additional results outside a treasure hunt', () => {
      createComponent({ inTreasureHunt: false });
      expect(component.displayAdditionalResults).toBeTrue();
    });

    it('hides additional results in a treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      expect(component.displayAdditionalResults).toBeFalse();
    });

    it('assigns the output emitted by the service', () => {
      createComponent();
      const output = makeOutput();
      heatCascadingOutput.next(output);
      expect(component.output).toBe(output);
    });
  });

  describe('template visibility', () => {
    it('renders no result tables without output', () => {
      createComponent();
      expect(query('table')).toBeNull();
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(2);
    });

    SAVINGS_ROWS.forEach(row => {
      it(`shows the ${row.label} value`, () => {
        heatCascadingOutput.next(makeOutput());
        createComponent();
        expect(rowCellCount(row.label)).toBe(2);
        expect(rowValue(row.label)).toBe(row.text);
      });

      it(`shows dashes for a missing ${row.label}`, () => {
        heatCascadingOutput.next(makeOutput({ [row.field]: 0 }));
        createComponent();
        expect(rowCellCount(row.label)).toBe(2);
        expect(rowValue(row.label)).toBe('— —');
      });
    });

    ADDITIONAL_ROWS.forEach(row => {
      it(`shows the ${row.label} value`, () => {
        heatCascadingOutput.next(makeOutput());
        createComponent();
        expect(rowCellCount(row.label)).toBe(2);
        expect(rowValue(row.label)).toBe(row.text);
      });

      it(`shows dashes for a missing ${row.label}`, () => {
        heatCascadingOutput.next(makeOutput({ [row.field]: 0 }));
        createComponent();
        expect(rowCellCount(row.label)).toBe(2);
        expect(rowValue(row.label)).toBe('— —');
      });
    });

    it('shows the metric flue gas volume unit', () => {
      heatCascadingOutput.next(makeOutput());
      createComponent({ unitsOfMeasure: 'Metric' });
      expect(rowValue('Volume of Flue Gases (Primary Process)')).toBe('12,345 Nm3/hr');
    });

    it('collapses the additional results when toggled', () => {
      heatCascadingOutput.next(makeOutput());
      createComponent();
      expect(query('.fa-chevron-down')).not.toBeNull();
      expect(query('.fa-chevron-right')).toBeNull();
      expect(fixture.nativeElement.querySelectorAll('table').length).toBe(2);

      component.toggleResults();
      fixture.detectChanges();

      expect(query('.fa-chevron-down')).toBeNull();
      expect(query('.fa-chevron-right')).not.toBeNull();
      expect(fixture.nativeElement.querySelectorAll('table').length).toBe(1);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(1);
    });

    it('shows the additional results container without a table when there is no output', () => {
      createComponent();
      expect(query('.my-2 app-exportable-results-table')).not.toBeNull();
      expect(query('.my-2 table')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops tracking the output after destroy', () => {
      createComponent();
      fixture.destroy();
      heatCascadingOutput.next(makeOutput());
      expect(component.output).toBeUndefined();
    });
  });
});
