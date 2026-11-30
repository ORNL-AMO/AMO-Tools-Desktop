import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder, ValidationErrors } from '@angular/forms';
import { AirFlowConversionFormComponent } from './air-flow-conversion-form.component';
import { AirFlowConversionService } from '../air-flow-conversion.service';
import { SteamSuiteApiService } from '../../../../tools-suite-api/steam-suite-api.service';
import { AirFlowConversionInput } from '../../../../shared/models/compressed-air/compressed-air';
import { Settings } from '../../../../shared/models/settings';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeInput(overrides: Partial<AirFlowConversionInput> = {}): AirFlowConversionInput {
  return {
    elevation: 0,
    userDefinedPressure: true,
    convertToStandard: true,
    actualAtmosphericPressure: 10.6,
    actualAmbientTemperature: 33,
    actualRelativeHumidity: 12,
    acfm: 150,
    scfm: 0,
    standardAtmosphericPressure: 14.5,
    standardAmbientTemperature: 68,
    standardRelativeHumidity: 0,
    actualSaturatedVaporPressure: 0,
    standardSaturatedVaporPressure: 0,
    ...overrides
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').replace(/\s+\./g, '.').trim();
}

describe('AirFlowConversionFormComponent', () => {
  let component: AirFlowConversionFormComponent;
  let fixture: ComponentFixture<AirFlowConversionFormComponent>;
  let service: AirFlowConversionService;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function inputGroup(inputId: string): HTMLElement {
    return query('#' + inputId).closest('.input-group') as HTMLElement;
  }

  function unitAddon(inputId: string): string {
    return normalize(inputGroup(inputId).querySelector('.input-group-addon.units').textContent);
  }

  function getErrorMessages(inputId: string): Array<string> {
    const container = inputGroup(inputId).querySelector('.alert-danger');
    return container ? Array.from(container.children).map((child: HTMLElement) => normalize(child.textContent)) : [];
  }

  function setErrors(controlName: string, errors: ValidationErrors): void {
    component.airFlowConversionForm.controls[controlName].setErrors(errors);
    component.airFlowConversionForm.controls[controlName].markAsDirty();
    fixture.detectChanges();
  }

  function calculatedPressureParts(): Array<string> {
    const display = query('.input-group.justify-content-center');
    return Array.from(display.children).map((child: HTMLElement) => normalize(child.textContent));
  }

  function pressureLinks(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('a.click-link')).map((a: HTMLElement) => normalize(a.textContent));
  }

  function createComponent(input: AirFlowConversionInput = makeInput(), settings: Settings = IMPERIAL_SETTINGS): void {
    service.airFlowConversionInput.next(input);
    fixture = TestBed.createComponent(AirFlowConversionFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    const steamSuiteApiService = jasmine.createSpyObj('SteamSuiteApiService', ['saturatedPropertiesGivenTemperature']);
    await TestBed.configureTestingModule({
      declarations: [AirFlowConversionFormComponent],
      imports: [ReactiveFormsModule],
      providers: [
        AirFlowConversionService,
        UntypedFormBuilder,
        { provide: SteamSuiteApiService, useValue: steamSuiteApiService }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    service = TestBed.inject(AirFlowConversionService);
  });

  describe('initialization', () => {
    it('builds the form from the service input and settings', () => {
      spyOn(service, 'getAirFlowConversionFormFromObj').and.callThrough();
      const input = makeInput();
      createComponent(input);
      expect(service.getAirFlowConversionFormFromObj).toHaveBeenCalledWith(input, IMPERIAL_SETTINGS);
      expect(component.airFlowConversionForm.controls.acfm.value).toBe(150);
    });

    it('pushes the form values back to the service input on init', () => {
      createComponent(makeInput({ acfm: 175 }));
      expect(service.airFlowConversionInput.getValue().acfm).toBe(175);
      expect(service.airFlowConversionInput.getValue().convertToStandard).toBe(true);
    });
  });

  describe('observers', () => {
    it('rebuilds the form when resetData emits', () => {
      createComponent();
      service.airFlowConversionInput.next(makeInput({ acfm: 42 }));
      service.resetData.next(true);
      expect(component.airFlowConversionForm.controls.acfm.value).toBe(42);
    });

    it('rebuilds the form when generateExample emits', () => {
      createComponent();
      service.airFlowConversionInput.next(makeInput({ actualRelativeHumidity: 55 }));
      service.generateExample.next(true);
      expect(component.airFlowConversionForm.controls.actualRelativeHumidity.value).toBe(55);
    });
  });

  describe('user actions', () => {
    it('setIsStandardConversion(false) updates the form and service input', () => {
      createComponent();
      component.setIsStandardConversion(false);
      expect(component.airFlowConversionForm.controls.convertToStandard.value).toBe(false);
      expect(service.airFlowConversionInput.getValue().convertToStandard).toBe(false);
    });

    it('showHideInputField switches to auto-calculated pressure and saves the calculated value', () => {
      createComponent(makeInput({ userDefinedPressure: true, elevation: 1000 }));
      spyOn(service, 'calculatePressureFromElevation').and.returnValue(14.17);
      component.showHideInputField();
      expect(service.calculatePressureFromElevation).toHaveBeenCalledWith(1000, IMPERIAL_SETTINGS);
      expect(component.airFlowConversionForm.controls.userDefinedPressure.value).toBe(false);
      expect(service.airFlowConversionInput.getValue().actualAtmosphericPressure).toBe(14.17);
    });

    it('showHideInputField switches to user-defined pressure without recalculating', () => {
      createComponent(makeInput({ userDefinedPressure: false }));
      spyOn(service, 'calculatePressureFromElevation').and.callThrough();
      component.showHideInputField();
      expect(component.airFlowConversionForm.controls.userDefinedPressure.value).toBe(true);
      expect(service.calculatePressureFromElevation).not.toHaveBeenCalled();
    });

    it('save keeps a user-defined pressure', () => {
      createComponent(makeInput({ userDefinedPressure: true, actualAtmosphericPressure: 12.3 }));
      spyOn(service, 'calculatePressureFromElevation').and.callThrough();
      component.save();
      expect(service.calculatePressureFromElevation).not.toHaveBeenCalled();
      expect(service.airFlowConversionInput.getValue().actualAtmosphericPressure).toBe(12.3);
    });
  });

  describe('template visibility: pressure mode', () => {
    it('user-defined pressure shows the pressure input and hides elevation', () => {
      createComponent(makeInput({ userDefinedPressure: true }));
      expect(query('#actualAtmosphericPressure')).not.toBeNull();
      expect(query('#elevation')).toBeNull();
      expect(pressureLinks()).toEqual(['Auto Calculate From Elevation']);
      expect(query('.input-group.justify-content-center')).toBeNull();
    });

    it('calculated pressure shows elevation and the read-only pressure value', () => {
      createComponent(makeInput({ userDefinedPressure: false, elevation: 0 }));
      expect(query('#elevation')).not.toBeNull();
      expect(query('#actualAtmosphericPressure')).toBeNull();
      expect(pressureLinks()).toEqual(['Define Actual Atmospheric Pressure']);
      expect(calculatedPressureParts()).toEqual(['14.7', 'psia']);
    });

    it('calculated pressure of zero shows a dash placeholder', () => {
      createComponent(makeInput({ userDefinedPressure: false }));
      spyOn(service, 'calculatePressureFromElevation').and.returnValue(0);
      component.save();
      fixture.detectChanges();
      expect(calculatedPressureParts()).toEqual(['— —', 'psia']);
    });

    it('calculated pressure uses kPaa for metric', () => {
      createComponent(makeInput({ userDefinedPressure: false }), METRIC_SETTINGS);
      expect(calculatedPressureParts()).toEqual(['101.33', 'kPaa']);
    });
  });

  describe('template visibility: unit addons', () => {
    const cases: Array<{ id: string, imperial: string, metric: string, userDefinedPressure?: boolean }> = [
      { id: 'elevation', imperial: 'ft', metric: 'm', userDefinedPressure: false },
      { id: 'actualAtmosphericPressure', imperial: 'psia', metric: 'kPaa' },
      { id: 'actualAmbientTemperature', imperial: '℉', metric: '℃' },
      { id: 'actualRelativeHumidity', imperial: '%', metric: '%' },
      { id: 'acfm', imperial: 'acfm', metric: 'm3/min' },
      { id: 'standardAtmosphericPressure', imperial: 'psia', metric: 'kPaa' },
      { id: 'standardAmbientTemperature', imperial: '℉', metric: '℃' },
      { id: 'standardRelativeHumidity', imperial: '%', metric: '%' },
      { id: 'scfm', imperial: 'scfm', metric: 'Nm3/min' },
    ];

    cases.forEach(c => {
      it(`${c.id} shows ${c.imperial} for imperial`, () => {
        createComponent(makeInput({ userDefinedPressure: c.userDefinedPressure ?? true }), IMPERIAL_SETTINGS);
        expect(unitAddon(c.id)).toBe(c.imperial);
        expect(inputGroup(c.id).querySelectorAll('.input-group-addon.units').length).toBe(1);
      });

      it(`${c.id} shows ${c.metric} for metric`, () => {
        createComponent(makeInput({ userDefinedPressure: c.userDefinedPressure ?? true }), METRIC_SETTINGS);
        expect(unitAddon(c.id)).toBe(c.metric);
        expect(inputGroup(c.id).querySelectorAll('.input-group-addon.units').length).toBe(1);
      });
    });
  });

  describe('template visibility: validation messages', () => {
    it('hides error containers while controls are valid', () => {
      createComponent();
      expect(fixture.nativeElement.querySelectorAll('.alert-danger').length).toBe(0);
    });

    it('hides the error container for an invalid but pristine control', () => {
      createComponent();
      component.airFlowConversionForm.controls.acfm.setErrors({ required: true });
      fixture.detectChanges();
      expect(getErrorMessages('acfm')).toEqual([]);
    });

    const cases: Array<{ id: string, errors: ValidationErrors, imperial: Array<string>, metric?: Array<string>, userDefinedPressure?: boolean }> = [
      { id: 'elevation', errors: { min: { min: 0 } }, imperial: ["Value can't be less than 0 ft."], metric: ["Value can't be less than 0 m."], userDefinedPressure: false },
      { id: 'actualAtmosphericPressure', errors: { required: true }, imperial: ['Value Required'] },
      { id: 'actualAtmosphericPressure', errors: { min: { min: 0 } }, imperial: ["Value can't be less than 0 psia."], metric: ["Value can't be less than 0 kPaa."] },
      { id: 'actualAmbientTemperature', errors: { required: true }, imperial: ['Value Required'] },
      { id: 'actualAmbientTemperature', errors: { min: { min: 32 } }, imperial: ["Value can't be less than 32 ℉."], metric: ["Value can't be less than 32 ℃."] },
      { id: 'actualRelativeHumidity', errors: { required: true }, imperial: ['Value Required'] },
      { id: 'actualRelativeHumidity', errors: { max: { max: 100 } }, imperial: ["Value can't be greater than 100 %."] },
      { id: 'actualRelativeHumidity', errors: { min: { min: 0 } }, imperial: ["Value can't be less than 0 %."] },
      { id: 'acfm', errors: { required: true }, imperial: ['Value Required'] },
      { id: 'acfm', errors: { min: { min: 0 } }, imperial: ["Value can't be less than 0 acfm."], metric: ["Value can't be less than 0 acfm."] },
      { id: 'standardAtmosphericPressure', errors: { required: true }, imperial: ['Value Required', 'psia'], metric: ['Value Required', 'kPaa'] },
      { id: 'standardAtmosphericPressure', errors: { max: { max: 14.7 } }, imperial: ["Value can't be greater than 14.7", 'psia'] },
      { id: 'standardAtmosphericPressure', errors: { min: { min: 14.5 } }, imperial: ["Value can't be less than 14.5", 'psia'], metric: ["Value can't be less than 14.5", 'kPaa'] },
      { id: 'standardAmbientTemperature', errors: { required: true }, imperial: ['Value Required'] },
      { id: 'standardAmbientTemperature', errors: { max: { max: 77 } }, imperial: ["Value can't be greater than 77 ℉"], metric: ["Value can't be greater than 77 ℃"] },
      { id: 'standardAmbientTemperature', errors: { min: { min: 32 } }, imperial: ["Value can't be less than 32 ℉"], metric: ["Value can't be less than 32 ℃"] },
      { id: 'standardRelativeHumidity', errors: { required: true }, imperial: ['Value Required'] },
      { id: 'standardRelativeHumidity', errors: { max: { max: 40 } }, imperial: ["Value can't be greater than 40 %."] },
      { id: 'standardRelativeHumidity', errors: { min: { min: 0 } }, imperial: ["Value can't be less than 0 %."] },
      { id: 'scfm', errors: { required: true }, imperial: ['Value Required'] },
      { id: 'scfm', errors: { min: { min: 0 } }, imperial: ["Value can't be less than 0 scfm."], metric: ["Value can't be less than 0 Nm3/min."] },
    ];

    cases.forEach(c => {
      const errorKey = Object.keys(c.errors)[0];
      it(`${c.id} shows the ${errorKey} message (imperial)`, () => {
        createComponent(makeInput({ userDefinedPressure: c.userDefinedPressure ?? true }), IMPERIAL_SETTINGS);
        setErrors(c.id, c.errors);
        expect(getErrorMessages(c.id)).toEqual(c.imperial);
      });

      if (c.metric) {
        it(`${c.id} shows the ${errorKey} message (metric)`, () => {
          createComponent(makeInput({ userDefinedPressure: c.userDefinedPressure ?? true }), METRIC_SETTINGS);
          setErrors(c.id, c.errors);
          expect(getErrorMessages(c.id)).toEqual(c.metric);
        });
      }
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form after destroy', () => {
      createComponent();
      spyOn(service, 'getAirFlowConversionFormFromObj').and.callThrough();
      fixture.destroy();
      service.resetData.next(true);
      service.generateExample.next(true);
      expect(service.getAirFlowConversionFormFromObj).not.toHaveBeenCalled();
    });
  });
});
