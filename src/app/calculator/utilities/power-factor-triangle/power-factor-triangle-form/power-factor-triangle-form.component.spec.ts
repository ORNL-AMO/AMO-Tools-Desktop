import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { PowerFactorTriangleFormComponent } from './power-factor-triangle-form.component';
import { PowerFactorTriangleService } from '../power-factor-triangle.service';
import { PowerFactorTriangleOutputs } from '../../../../shared/models/standalone';

const RESULTS: PowerFactorTriangleOutputs = {
  apparentPower: 100.123,
  realPower: 87.456,
  reactivePower: 49.31,
  phaseAngle: 29.5,
  powerFactor: 0.874,
};

function makeForm(mode: number = 1): UntypedFormGroup {
  return new UntypedFormGroup({
    mode: new UntypedFormControl(mode, [Validators.required]),
    apparentPower: new UntypedFormControl(100, [Validators.required, Validators.min(0)]),
    realPower: new UntypedFormControl(87, [Validators.required, Validators.min(0), Validators.max(100)]),
    reactivePower: new UntypedFormControl(49.31, [Validators.required, Validators.min(0), Validators.max(100)]),
    phaseAngle: new UntypedFormControl(29.5, [Validators.required, Validators.min(1), Validators.max(90)]),
    powerFactor: new UntypedFormControl(0.87, [Validators.required, Validators.min(0), Validators.max(1)]),
  });
}

function normalize(el: Element): string {
  return el.textContent.replace(/\s+/g, ' ').trim();
}

// Which fields are user inputs per mode; every other field shows its computed result instead.
const INPUT_MODES = {
  apparentPower: [1, 2, 3, 4],
  realPower: [1, 5, 6, 7],
  reactivePower: [2, 5, 8, 9],
  phaseAngle: [3, 6, 8],
  powerFactor: [4, 7, 9],
};
const COMPUTED_TEXT = {
  apparentPower: '100.12 kVA',
  realPower: '87.46 kW',
  reactivePower: '49.31 kVAr',
  phaseAngle: '29.5 deg',
  powerFactor: '0.87',
};

describe('PowerFactorTriangleFormComponent', () => {
  let component: PowerFactorTriangleFormComponent;
  let fixture: ComponentFixture<PowerFactorTriangleFormComponent>;
  let serviceSpy: jasmine.SpyObj<PowerFactorTriangleService>;
  let form: UntypedFormGroup;

  const fieldGroup = (field: string): HTMLElement =>
    fixture.nativeElement.querySelector(`label[for="${field}"]`).closest('.form-group');
  const errorTexts = (field: string): string[] =>
    Array.from(fieldGroup(field).querySelectorAll('.alert-danger span')).map(normalize);

  function render(mode: number) {
    form.controls.mode.setValue(mode);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('PowerFactorTriangleService', ['setModeValidation']);
    serviceSpy.setModeValidation.and.callFake((f: UntypedFormGroup) => f);

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [PowerFactorTriangleFormComponent],
      providers: [{ provide: PowerFactorTriangleService, useValue: serviceSpy }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    form = makeForm();
    fixture = TestBed.createComponent(PowerFactorTriangleFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('powerFactorTriangleForm', form);
    fixture.componentRef.setInput('results', RESULTS);
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('renders one option per mode', () => {
      const options = Array.from(fixture.nativeElement.querySelectorAll('#mode option')).map(normalize);
      expect(options.length).toBe(9);
      expect(options[0]).toBe('Apparent & Real');
      expect(options[8]).toBe('Reactive & Power Factor');
    });
  });

  describe('calculate', () => {
    it('applies mode validation, enables mode, and emits the form when valid', () => {
      const emitted = jasmine.createSpy('emitCalculate');
      component.emitCalculate.subscribe(emitted);
      component.calculate();
      expect(serviceSpy.setModeValidation).toHaveBeenCalledWith(form);
      expect(form.controls.mode.enabled).toBeTrue();
      expect(emitted).toHaveBeenCalledWith(form);
    });

    it('disables mode and does not emit when invalid', () => {
      const emitted = jasmine.createSpy('emitCalculate');
      component.emitCalculate.subscribe(emitted);
      form.controls.apparentPower.setValue(null);
      component.calculate();
      expect(form.controls.mode.disabled).toBeTrue();
      expect(emitted).not.toHaveBeenCalled();
    });
  });

  describe('focusField', () => {
    it('emits the focused field name', () => {
      const emitted = jasmine.createSpy('changeField');
      component.changeField.subscribe(emitted);
      component.focusField('phaseAngle');
      expect(emitted).toHaveBeenCalledWith('phaseAngle');
    });
  });

  describe('template visibility: input vs computed value per mode', () => {
    [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(mode => {
      Object.keys(INPUT_MODES).forEach(field => {
        const isInput = INPUT_MODES[field].includes(mode);
        it(`mode ${mode} renders ${field} as ${isInput ? 'an input' : 'a computed value'}`, () => {
          render(mode);
          const group = fieldGroup(field);
          const input = group.querySelector(`[formControlName="${field}"]`);
          const computed = group.querySelector('.text-center');
          if (isInput) {
            expect(input).not.toBeNull();
            expect(computed).toBeNull();
          } else {
            expect(input).toBeNull();
            expect(normalize(computed)).toBe(COMPUTED_TEXT[field]);
          }
        });
      });
    });
  });

  describe('template visibility: field errors', () => {
    it('hides errors on a pristine invalid control', () => {
      form.controls.apparentPower.setValue(null);
      fixture.detectChanges();
      expect(fieldGroup('apparentPower').querySelector('.alert-danger')).toBeNull();
    });

    const cases = [
      { field: 'apparentPower', value: null, message: 'Value required.' },
      { field: 'apparentPower', value: -1, message: 'Value cannot be less than 0.' },
      { field: 'realPower', value: null, message: 'Value required.' },
      { field: 'realPower', value: -1, message: 'Value cannot be less than 0.' },
      { field: 'realPower', value: 200, message: 'Value cannot be more than 100.' },
      { field: 'reactivePower', value: null, message: 'Value required.' },
      { field: 'reactivePower', value: -1, message: 'Value cannot be less than 0.' },
      { field: 'reactivePower', value: 200, message: 'Value cannot be more than 100.' },
      { field: 'phaseAngle', value: null, message: 'Value required.' },
      { field: 'phaseAngle', value: 0, message: 'Value cannot be less than 1.' },
      { field: 'phaseAngle', value: 91, message: 'Value cannot be more than 90.' },
      { field: 'powerFactor', value: null, message: 'Value required.' },
      { field: 'powerFactor', value: -1, message: 'Value cannot be less than 0.' },
      { field: 'powerFactor', value: 2, message: 'Value cannot be more than 1.' },
    ];
    cases.forEach(({ field, value, message }) => {
      it(`shows only "${message}" for a dirty ${field} of ${value}`, () => {
        form.controls[field].setValue(value);
        form.controls[field].markAsDirty();
        fixture.detectChanges();
        expect(errorTexts(field)).toEqual([message]);
      });
    });
  });
});
