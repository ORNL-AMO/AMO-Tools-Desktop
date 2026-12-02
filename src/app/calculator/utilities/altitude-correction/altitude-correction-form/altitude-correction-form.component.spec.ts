import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { AltitudeCorrectionFormComponent } from './altitude-correction-form.component';
import { AltitudeCorrectionService } from '../altitude-correction.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';

function makeSettings(unitsOfMeasure: string): Settings {
  return { unitsOfMeasure } as Settings;
}

function unitText(fixture: ComponentFixture<AltitudeCorrectionFormComponent>): string[] {
  return Array.from(fixture.nativeElement.querySelectorAll('.input-group-addon.units'))
    .map((el: HTMLElement) => el.textContent.trim());
}

function pressureText(fixture: ComponentFixture<AltitudeCorrectionFormComponent>): string[] {
  return Array.from(fixture.nativeElement.querySelectorAll('.input-group.small.bold span'))
    .map((el: HTMLElement) => el.textContent.trim());
}

describe('AltitudeCorrectionFormComponent', () => {
  let component: AltitudeCorrectionFormComponent;
  let fixture: ComponentFixture<AltitudeCorrectionFormComponent>;
  let service: AltitudeCorrectionService;

  async function setup(settings: Settings) {
    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [AltitudeCorrectionFormComponent],
      providers: [AltitudeCorrectionService, ConvertUnitsService, UntypedFormBuilder],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    service = TestBed.inject(AltitudeCorrectionService);
    service.altitudeCorrectionInputs.next(100);
    fixture = TestBed.createComponent(AltitudeCorrectionFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  describe('initialization', () => {
    beforeEach(async () => await setup(makeSettings('Imperial')));

    it('builds the form from the service inputs', () => {
      expect(component.form.controls.altitude.value).toBe(100);
    });

    it('rebuilds the form when resetData emits', () => {
      service.altitudeCorrectionInputs.next(0);
      service.resetData.next(true);
      expect(component.form.controls.altitude.value).toBe(0);
    });

    it('rebuilds the form when generateExample emits', () => {
      service.altitudeCorrectionInputs.next(830);
      service.generateExample.next(true);
      expect(component.form.controls.altitude.value).toBe(830);
    });

    it('assigns barometricPressure from the outputs observable', () => {
      service.altitudeCorrectionOutputs.next(14.2);
      expect(component.barometricPressure).toBe(14.2);
    });
  });

  describe('user actions', () => {
    beforeEach(async () => await setup(makeSettings('Imperial')));

    it('save pushes the form value to the service inputs', () => {
      component.form.controls.altitude.setValue(500);
      component.save();
      expect(service.altitudeCorrectionInputs.getValue()).toBe(500);
    });

    it('focusField updates the current field', () => {
      component.focusField('altitude');
      expect(service.currentField.getValue()).toBe('altitude');
    });
  });

  describe('template visibility: units', () => {
    it('shows ft and psia for Imperial', async () => {
      await setup(makeSettings('Imperial'));
      expect(unitText(fixture)).toEqual(['ft']);
      expect(pressureText(fixture)).toContain('psia');
      expect(pressureText(fixture)).not.toContain('kpaa');
    });

    it('shows m and kpaa for Metric', async () => {
      await setup(makeSettings('Metric'));
      expect(unitText(fixture)).toEqual(['m']);
      expect(pressureText(fixture)).toContain('kpaa');
      expect(pressureText(fixture)).not.toContain('psia');
    });
  });

  describe('template visibility: validation', () => {
    beforeEach(async () => await setup(makeSettings('Imperial')));

    it('hides the error while the control is pristine', () => {
      component.form.controls.altitude.setValue(null);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.alert-danger')).toBeNull();
    });

    it('hides the error when the dirty control is valid', () => {
      component.form.controls.altitude.setValue(10);
      component.form.controls.altitude.markAsDirty();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.alert-danger')).toBeNull();
    });

    it('shows "Value required" when the dirty control is empty', () => {
      component.form.controls.altitude.setValue(null);
      component.form.controls.altitude.markAsDirty();
      fixture.detectChanges();
      const error = fixture.nativeElement.querySelector('.alert-danger');
      expect(error).not.toBeNull();
      expect(error.textContent).toContain('Value required');
    });
  });

  describe('template visibility: barometric pressure', () => {
    beforeEach(async () => await setup(makeSettings('Imperial')));

    it('shows dashes when there is no result', () => {
      service.altitudeCorrectionOutputs.next(undefined);
      fixture.detectChanges();
      const texts = pressureText(fixture);
      expect(texts).toContain('— —');
      expect(fixture.nativeElement.querySelector('.input-group.small.bold .mr-2').textContent.trim()).toBe('— —');
    });

    it('shows the formatted value when a result exists', () => {
      service.altitudeCorrectionOutputs.next(14.1234);
      fixture.detectChanges();
      const texts = pressureText(fixture);
      expect(texts).toContain('14.12');
      expect(texts).not.toContain('— —');
    });
  });

  describe('destroy', () => {
    beforeEach(async () => await setup(makeSettings('Imperial')));

    it('stops updating barometricPressure after destroy', () => {
      service.altitudeCorrectionOutputs.next(1);
      fixture.destroy();
      service.altitudeCorrectionOutputs.next(2);
      expect(component.barometricPressure).toBe(1);
    });
  });
});
