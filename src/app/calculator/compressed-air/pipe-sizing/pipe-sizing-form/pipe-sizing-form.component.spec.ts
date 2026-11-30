import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PipeSizingFormComponent } from './pipe-sizing-form.component';
import { PipeSizingInput, PipeSizingOutput } from '../../../../shared/models/standalone';
import { Settings } from '../../../../shared/models/settings';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeInputs(overrides: Partial<PipeSizingInput> = {}): PipeSizingInput {
  return { airFlow: 1000, airlinePressure: 90, designVelocity: 20, atmosphericPressure: 14.7, ...overrides };
}

function makeOutputs(overrides: Partial<PipeSizingOutput> = {}): PipeSizingOutput {
  return { crossSectionalArea: 12.3456, pipeDiameter: 3.9678, ...overrides };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const UNIT_CASES: Array<{ id: string, imperial: string, metric: string }> = [
  { id: 'airFlow', imperial: 'scfm', metric: 'Nm3/min' },
  { id: 'airlinePressure', imperial: 'psig', metric: 'kPag' },
  { id: 'designVelocity', imperial: 'ft/s', metric: 'm/s' },
  { id: 'atmosphericPressure', imperial: 'psia', metric: 'kPaa' },
];

describe('PipeSizingFormComponent', () => {
  let component: PipeSizingFormComponent;
  let fixture: ComponentFixture<PipeSizingFormComponent>;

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

  function createComponent(settings: Settings = IMPERIAL_SETTINGS, outputs: PipeSizingOutput = makeOutputs()): void {
    fixture = TestBed.createComponent(PipeSizingFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('inputs', makeInputs());
    fixture.componentRef.setInput('outputs', outputs);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PipeSizingFormComponent],
      imports: [FormsModule],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('input unit labels', () => {
    UNIT_CASES.forEach(c => {
      it(`shows ${c.imperial} for ${c.id} with imperial settings`, () => {
        createComponent(IMPERIAL_SETTINGS);
        expect(unitsAfter(c.id)).toEqual([c.imperial]);
      });

      it(`shows ${c.metric} for ${c.id} with metric settings`, () => {
        createComponent(METRIC_SETTINGS);
        expect(unitsAfter(c.id)).toEqual([c.metric]);
      });
    });
  });

  describe('results', () => {
    it('shows imperial results', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(resultText('Cross Sectional Area')).toBe('12.35 in2');
      expect(resultText('Pipe Diameter')).toBe('3.97 in');
    });

    it('shows metric results', () => {
      createComponent(METRIC_SETTINGS);
      expect(resultText('Cross Sectional Area')).toBe('12.35 cm2');
      expect(resultText('Pipe Diameter')).toBe('3.97 cm');
    });

    it('shows dashes when results are missing', () => {
      createComponent(IMPERIAL_SETTINGS, makeOutputs({ crossSectionalArea: 0, pipeDiameter: 0 }));
      expect(resultText('Cross Sectional Area')).toBe('— —');
      expect(resultText('Pipe Diameter')).toBe('— —');
    });

    it('updates when outputs change', () => {
      createComponent(IMPERIAL_SETTINGS, makeOutputs({ pipeDiameter: 0 }));
      expect(resultText('Pipe Diameter')).toBe('— —');
      fixture.componentRef.setInput('outputs', makeOutputs({ pipeDiameter: 2 }));
      fixture.detectChanges();
      expect(resultText('Pipe Diameter')).toBe('2 in');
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
      component.changeField('airFlow');
      expect(fieldSpy).toHaveBeenCalledWith('airFlow');
    });
  });
});
