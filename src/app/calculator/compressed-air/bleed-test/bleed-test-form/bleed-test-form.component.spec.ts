import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BleedTestFormComponent } from './bleed-test-form.component';
import { BleedTestService } from '../bleed-test.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { BleedTestInput } from '../../../../shared/models/standalone';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeInput(overrides: Partial<BleedTestInput> = {}): BleedTestInput {
  return { totalSystemVolume: 100, atmosphericPressure: 14.7, normalOperatingPressure: 150, testPressure: 75, time: 120, ...overrides };
}

describe('BleedTestFormComponent', () => {
  let component: BleedTestFormComponent;
  let fixture: ComponentFixture<BleedTestFormComponent>;
  let service: BleedTestService;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function inputGroup(field: string): HTMLElement {
    return query(`#${field}`).closest('.input-group') as HTMLElement;
  }

  function unitsText(field: string): string[] {
    return Array.from(inputGroup(field).querySelectorAll('.units')).map(u => u.textContent.trim());
  }

  function errorText(field: string): string | null {
    const alert = inputGroup(field).querySelector('.alert-danger');
    return alert ? alert.textContent.replace(/\s+/g, ' ').trim() : null;
  }

  function leakageText(): string {
    const groups: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.form-group'));
    const group = groups.find(g => g.querySelector('label')?.textContent.trim() === 'Leakage');
    return group.querySelector('.text-center').textContent.replace(/\s+/g, ' ').trim();
  }

  function makeInvalid(field: string, value: number | null): void {
    const control = component.bleedForm.controls[field];
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  function createComponent(settings: Settings = IMPERIAL_SETTINGS, input: BleedTestInput = makeInput()): void {
    service.bleedTestInput.next(input);
    fixture = TestBed.createComponent(BleedTestFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [BleedTestFormComponent],
      imports: [ReactiveFormsModule],
      providers: [BleedTestService, ConvertUnitsService, UntypedFormBuilder],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    service = TestBed.inject(BleedTestService);
  });

  describe('initialization', () => {
    it('builds the form from the service inputs and saves it back', () => {
      spyOn(service.bleedTestInput, 'next').and.callThrough();
      createComponent();
      expect(component.bleedForm.value).toEqual({
        totalSystemVolume: 100, normalOperatingPressure: 150, atmosphericPressure: 14.7, testPressure: 75, time: 120
      });
      expect(service.bleedTestInput.next).toHaveBeenCalledWith(makeInput());
    });
  });

  describe('observers', () => {
    beforeEach(() => createComponent());

    it('rebuilds the form when data is reset', () => {
      service.bleedTestInput.next(makeInput({ time: 5 }));
      service.resetData.next(true);
      expect(component.bleedForm.controls.time.value).toBe(5);
    });

    it('rebuilds the form when an example is generated', () => {
      service.bleedTestInput.next(makeInput({ totalSystemVolume: 42 }));
      service.generateExample.next(true);
      expect(component.bleedForm.controls.totalSystemVolume.value).toBe(42);
    });

    it('stores the latest output', () => {
      service.bleedTestOutput.next(12.5);
      expect(component.bleedTestOutput).toBe(12.5);
    });
  });

  describe('user actions', () => {
    beforeEach(() => createComponent());

    it('saves the form to the service', () => {
      component.bleedForm.controls.time.setValue(30);
      component.save();
      expect(service.bleedTestInput.getValue()).toEqual(makeInput({ time: 30 }));
    });

    it('emits the focused field name', () => {
      const spy = jasmine.createSpy('emitChangeField');
      component.emitChangeField.subscribe(spy);
      component.changeField('time');
      expect(spy).toHaveBeenCalledWith('time');
    });
  });

  describe('template visibility: units', () => {
    it('shows imperial units when not metric', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(unitsText('totalSystemVolume')).toEqual(['ft3']);
      expect(unitsText('atmosphericPressure')).toEqual(['psia']);
      expect(unitsText('normalOperatingPressure')).toEqual(['psig']);
      expect(unitsText('testPressure')).toEqual(['psig']);
      expect(unitsText('time')).toEqual(['min']);
    });

    it('shows metric units when metric', () => {
      createComponent(METRIC_SETTINGS);
      expect(unitsText('totalSystemVolume')).toEqual(['m3']);
      expect(unitsText('atmosphericPressure')).toEqual(['kPaa']);
      expect(unitsText('normalOperatingPressure')).toEqual(['barg']);
      expect(unitsText('testPressure')).toEqual(['barg']);
      expect(unitsText('time')).toEqual(['min']);
    });
  });

  describe('template visibility: validation messages', () => {
    const fields = ['totalSystemVolume', 'atmosphericPressure', 'normalOperatingPressure', 'testPressure', 'time'];

    it('shows no messages for valid input', () => {
      createComponent();
      fields.forEach(field => expect(errorText(field)).withContext(field).toBeNull());
    });

    it('hides messages for invalid but pristine controls', () => {
      createComponent(IMPERIAL_SETTINGS, makeInput({ time: -1 }));
      expect(component.bleedForm.controls.time.invalid).toBe(true);
      expect(errorText('time')).toBeNull();
    });

    fields.forEach(field => {
      it(`shows the required message for ${field}`, () => {
        createComponent();
        makeInvalid(field, null);
        expect(errorText(field)).toBe('Value required.');
      });

      it(`shows the min message for ${field}`, () => {
        createComponent();
        makeInvalid(field, -1);
        expect(errorText(field)).toBe("Value can't be less than 0.");
      });
    });

    it('shows the max message for test pressure above normal operating pressure', () => {
      createComponent();
      makeInvalid('testPressure', 200);
      expect(errorText('testPressure')).toBe("Value can't be greater than 150.");
    });
  });

  describe('template visibility: leakage output', () => {
    it('shows dashes when there is no output', () => {
      createComponent();
      service.bleedTestOutput.next(undefined);
      fixture.detectChanges();
      expect(leakageText()).toBe('— —');
    });

    it('shows dashes for a zero output', () => {
      createComponent();
      service.bleedTestOutput.next(0);
      fixture.detectChanges();
      expect(leakageText()).toBe('— —');
    });

    it('shows the imperial output and updates when it changes', () => {
      createComponent(IMPERIAL_SETTINGS);
      service.bleedTestOutput.next(12.345);
      fixture.detectChanges();
      expect(leakageText()).toBe('12.35 CFM');

      service.bleedTestOutput.next(3);
      fixture.detectChanges();
      expect(leakageText()).toBe('3 CFM');
    });

    it('shows the metric output', () => {
      createComponent(METRIC_SETTINGS);
      service.bleedTestOutput.next(1.5);
      fixture.detectChanges();
      expect(leakageText()).toBe('1.5 m3/min');
    });
  });

  describe('destroy', () => {
    it('stops reacting to service events after destroy', () => {
      createComponent();
      fixture.destroy();
      spyOn(service, 'getBleedFormFromObj').and.callThrough();
      service.resetData.next(true);
      service.generateExample.next(true);
      service.bleedTestOutput.next(99);
      expect(service.getBleedFormFromObj).not.toHaveBeenCalled();
      expect(component.bleedTestOutput).not.toBe(99);
    });
  });
});
