import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OperatingCostFormComponent } from './operating-cost-form.component';
import { OperatingCostService } from '../operating-cost.service';
import { OperatingCostInput, OperatingCostOutput } from '../../../../shared/models/standalone';
import { OperatingHours } from '../../../../shared/models/operations';
import { Settings } from '../../../../shared/models/settings';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeInputs(overrides: Partial<OperatingCostInput> = {}): OperatingCostInput {
  return {
    motorBhp: 215, bhpUnloaded: 25, annualOperatingHours: 6800, runTimeLoaded: 85,
    efficiencyLoaded: 95, efficiencyUnloaded: 90, costOfElectricity: 0.05, ...overrides
  };
}

function makeOutputs(overrides: Partial<OperatingCostOutput> = {}): OperatingCostOutput {
  return { runTimeUnloaded: 15, costForLoaded: 51234, costForUnloaded: 1234, totalAnnualCost: 52468, ...overrides } as OperatingCostOutput;
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const RESULT_ROWS: Array<{ key: keyof OperatingCostOutput, label: string, text: string }> = [
  { key: 'runTimeUnloaded', label: 'Run-time Un-loaded', text: '15 %' },
  { key: 'costForLoaded', label: 'Cost for Loaded Condition', text: '$ 51,234' },
  { key: 'costForUnloaded', label: 'Cost for Un-loaded Condition', text: '$ 1,234' },
  { key: 'totalAnnualCost', label: 'Total Annual Cost', text: '$ 52,468' },
];

describe('OperatingCostFormComponent', () => {
  let component: OperatingCostFormComponent;
  let fixture: ComponentFixture<OperatingCostFormComponent>;
  let serviceMock: Partial<OperatingCostService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function unitsAfter(inputId: string): Array<string> {
    const group = query(`#${inputId}`).closest('.input-group');
    return Array.from(group.querySelectorAll('.input-group-addon.units')).map((el: HTMLElement) => normalize(el.textContent));
  }

  function resultText(label: string): string {
    const group = Array.from(fixture.nativeElement.querySelectorAll('.form-section.pt-1 .form-group'))
      .find((g: HTMLElement) => normalize(g.querySelector('label').textContent) === label) as HTMLElement;
    return normalize(group.querySelector('.text-center').textContent);
  }

  function createComponent(settings: Settings = IMPERIAL_SETTINGS, outputs: OperatingCostOutput = makeOutputs()): void {
    fixture = TestBed.createComponent(OperatingCostFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('inputs', makeInputs());
    fixture.componentRef.setInput('outputs', outputs);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceMock = { operatingHours: undefined };
    await TestBed.configureTestingModule({
      declarations: [OperatingCostFormComponent],
      imports: [FormsModule],
      providers: [{ provide: OperatingCostService, useValue: serviceMock }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('unit labels', () => {
    it('shows imperial units for non-metric settings', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(unitsAfter('motorBhp')).toEqual(['Bhp']);
      expect(normalize(query('label[for="bhpUnloaded"]').textContent)).toBe('Hp when Un-loaded');
    });

    it('shows metric units for metric settings', () => {
      createComponent(METRIC_SETTINGS);
      expect(unitsAfter('motorBhp')).toEqual(['BkW']);
      expect(normalize(query('label[for="bhpUnloaded"]').textContent)).toBe('kW when Un-loaded');
    });
  });

  describe('results', () => {
    RESULT_ROWS.forEach(row => {
      it(`shows the ${row.label} value when present`, () => {
        createComponent();
        expect(resultText(row.label)).toBe(row.text);
      });

      it(`shows dashes for ${row.label} when missing`, () => {
        createComponent(IMPERIAL_SETTINGS, makeOutputs({ [row.key]: 0 }));
        expect(resultText(row.label)).toBe('— —');
      });
    });
  });

  describe('operating hours modal', () => {
    it('is hidden by default', () => {
      createComponent();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('opens and closes', () => {
      createComponent();
      component.openOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('saves operating hours, recalculates, and closes', () => {
      createComponent();
      const calculateSpy = jasmine.createSpy('calculate');
      component.calculate.subscribe(calculateSpy);
      component.openOperatingHoursModal();
      fixture.detectChanges();
      const hours = { hoursPerYear: 4000 } as OperatingHours;
      component.updateOperatingHours(hours);
      fixture.detectChanges();
      expect(serviceMock.operatingHours).toBe(hours);
      expect(component.inputs.annualOperatingHours).toBe(4000);
      expect(calculateSpy).toHaveBeenCalledWith(component.inputs);
      expect(query('app-operating-hours-modal')).toBeNull();
    });
  });

  describe('user actions', () => {
    it('emits the inputs on change', () => {
      createComponent();
      const calculateSpy = jasmine.createSpy('calculate');
      component.calculate.subscribe(calculateSpy);
      component.emitChange();
      expect(calculateSpy).toHaveBeenCalledWith(component.inputs);
    });

    it('emits the focused field', () => {
      createComponent();
      const fieldSpy = jasmine.createSpy('field');
      component.emitChangeField.subscribe(fieldSpy);
      component.changeField('motorBhp');
      expect(fieldSpy).toHaveBeenCalledWith('motorBhp');
    });
  });
});
