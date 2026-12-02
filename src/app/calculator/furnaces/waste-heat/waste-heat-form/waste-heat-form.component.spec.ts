import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, UntypedFormGroup } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { WasteHeatFormComponent } from './waste-heat-form.component';
import { WasteHeatService } from '../waste-heat.service';
import { WasteHeatFormService } from '../waste-heat-form.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { WasteHeatInput } from '../../../../shared/models/phast/wasteHeat';
import { Settings } from '../../../../shared/models/settings';
import { FlueGasModalData } from '../../../../shared/models/phast/heatCascading';

// Stands in for ngx-bootstrap's ModalDirective so the template's `#flueGasModal="bs-modal"` export resolves
// without pulling in the real modal loader.
@Directive({
  selector: '[bsModal]',
  exportAs: 'bs-modal',
  standalone: false,
})
class BsModalStubDirective {
  show = jasmine.createSpy('show');
  hide = jasmine.createSpy('hide');
}

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeInput(overrides: Partial<WasteHeatInput> = {}): WasteHeatInput {
  return {
    oppHours: 8760,
    cost: 0.1,
    availableHeat: 80,
    heatInput: 10,
    hxEfficiency: 60,
    chillerInTemperature: 190,
    chillerOutTemperature: 170,
    copChiller: 0.7,
    chillerEfficiency: 85,
    copCompressor: 4,
    ...overrides,
  };
}

type WasteHeatServiceMock = jasmine.SpyObj<WasteHeatService> & {
  wasteHeatInput: BehaviorSubject<WasteHeatInput>,
  resetData: BehaviorSubject<boolean>,
  generateExample: BehaviorSubject<boolean>,
  currentField: BehaviorSubject<string>,
  modalOpen: BehaviorSubject<boolean>,
};

function makeWasteHeatServiceMock(input: WasteHeatInput): WasteHeatServiceMock {
  const mock = jasmine.createSpyObj<WasteHeatService>('WasteHeatService', ['roundVal']) as WasteHeatServiceMock;
  mock.wasteHeatInput = new BehaviorSubject<WasteHeatInput>(input);
  mock.resetData = new BehaviorSubject<boolean>(undefined);
  mock.generateExample = new BehaviorSubject<boolean>(undefined);
  mock.currentField = new BehaviorSubject<string>(undefined);
  mock.modalOpen = new BehaviorSubject<boolean>(false);
  mock.roundVal.and.callFake((val: number, digits: number) => Number(val.toFixed(digits)));
  return mock;
}

type ErrorCase = [controlName: string, value: number | null, expectedMessage: string];

// Messages compared with whitespace removed, since several span unit markup across lines.
const IMPERIAL_ERROR_CASES: Array<ErrorCase> = [
  ['oppHours', null, 'Valuerequired.'],
  ['oppHours', 9000, "Valuecan'tbegreaterthan8760."],
  ['availableHeat', null, 'ValueRequired'],
  ['availableHeat', 0, 'Valuemustbegreaterthanthan0.'],
  ['availableHeat', 150, "Valuecan'tbegreaterthan100%"],
  ['cost', null, 'ValueRequired'],
  ['heatInput', null, 'ValueRequired'],
  ['chillerInTemperature', null, 'ValueRequired'],
  ['chillerInTemperature', 20, 'Hotwatertemperatureintothechillersystemmustbeatleast33℉'],
  ['chillerInTemperature', 250, 'Hotwatertemperatureintothechillersystemcannotbegreaterthan211℉'],
  ['chillerOutTemperature', null, 'ValueRequired'],
  ['chillerOutTemperature', 20, 'Hotwatertemperatureoutofthechillersystemmustbeatleast33℉'],
  ['chillerOutTemperature', 195, 'Hotwatertemperatureoutofthechillersystemmustbelessthanthatgoingintothesystem(190℉)'],
  ['copCompressor', null, 'ValueRequired'],
  ['hxEfficiency', null, 'ValueRequired'],
  ['hxEfficiency', -1, "Valuecan'tbelessthan0."],
  ['hxEfficiency', 101, "Valuecan'tbegreaterthan100."],
  ['copChiller', null, 'ValueRequired'],
  ['chillerEfficiency', null, 'ValueRequired'],
  ['chillerEfficiency', -1, "Valuecan'tbelessthan0."],
  ['chillerEfficiency', 101, "Valuecan'tbegreaterthan100."],
];

const METRIC_ERROR_CASES: Array<ErrorCase> = [
  ['chillerInTemperature', 0, 'Hotwatertemperatureintothechillersystemmustbeatleast1℃'],
  ['chillerInTemperature', 120, 'Hotwatertemperatureintothechillersystemcannotbegreaterthan99℃'],
  ['chillerOutTemperature', 0, 'Hotwatertemperatureoutofthechillersystemmustbeatleast1℃'],
  ['chillerOutTemperature', 95, 'Hotwatertemperatureoutofthechillersystemmustbelessthanthatgoingintothesystem(90℃)'],
];

const UNIT_CASES: Array<[settings: Settings, controlName: string, expectedUnit: string]> = [
  [IMPERIAL_SETTINGS, 'heatInput', 'MMBtu/hr'],
  [METRIC_SETTINGS, 'heatInput', 'GJ/hr'],
  [IMPERIAL_SETTINGS, 'chillerInTemperature', '℉'],
  [METRIC_SETTINGS, 'chillerInTemperature', '℃'],
  [IMPERIAL_SETTINGS, 'chillerOutTemperature', '℉'],
  [METRIC_SETTINGS, 'chillerOutTemperature', '℃'],
];

function squash(text: string): string {
  return text.replace(/\s+/g, '');
}

describe('WasteHeatFormComponent', () => {
  let component: WasteHeatFormComponent;
  let fixture: ComponentFixture<WasteHeatFormComponent>;
  let serviceMock: WasteHeatServiceMock;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function inputFor(controlName: string): HTMLInputElement {
    return query(`[formControlName="${controlName}"]`) as HTMLInputElement;
  }

  function formGroupFor(controlName: string): HTMLElement {
    return inputFor(controlName).closest('.form-group') as HTMLElement;
  }

  function errorTextFor(controlName: string): string | null {
    const alert = formGroupFor(controlName).querySelector('.alert-danger');
    return alert ? squash(alert.textContent) : null;
  }

  function warningTextFor(controlName: string): string | null {
    const warning = formGroupFor(controlName).querySelector('.alert-warning');
    return warning ? warning.textContent.trim() : null;
  }

  function unitTextFor(controlName: string): string {
    return squash(formGroupFor(controlName).querySelector('.input-group .units').textContent);
  }

  function setDirtyValue(controlName: string, value: number | null): void {
    const control = component.form.controls[controlName];
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  function typeValue(controlName: string, value: string): void {
    const input = inputFor(controlName);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function modalStubs(): Array<BsModalStubDirective> {
    return [component.flueGasModal as unknown as BsModalStubDirective];
  }

  function createComponent(settings: Settings = IMPERIAL_SETTINGS, input: WasteHeatInput = makeInput()): void {
    serviceMock.wasteHeatInput.next(input);
    fixture = TestBed.createComponent(WasteHeatFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceMock = makeWasteHeatServiceMock(makeInput());

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [WasteHeatFormComponent, BsModalStubDirective],
      providers: [
        { provide: WasteHeatService, useValue: serviceMock },
        WasteHeatFormService,
        ConvertUnitsService,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    beforeEach(() => {
      createComponent();
    });

    it('builds the form from the service input', () => {
      expect(component.form.getRawValue()).toEqual(makeInput());
      expect(component.form.valid).toBeTrue();
    });

    it('pushes the calculated input back to the service', () => {
      expect(serviceMock.wasteHeatInput.getValue()).toEqual(makeInput());
    });

    it('starts with no warnings and no error messages', () => {
      expect(component.warnings).toEqual({ exchangeEfficiencyWarning: null, chillerEfficiencyWarning: null });
      expect(query('.alert-danger')).toBeNull();
      expect(query('.alert-warning')).toBeNull();
    });

    it('does not render the modals', () => {
      expect(query('app-flue-gas-modal')).toBeNull();
      expect(query('app-operating-hours-modal')).toBeNull();
    });
  });

  describe('validation messages', () => {
    IMPERIAL_ERROR_CASES.forEach(([controlName, value, expected]) => {
      it(`shows "${expected}" for ${controlName} = ${value}`, () => {
        createComponent();
        setDirtyValue(controlName, value);
        expect(errorTextFor(controlName)).toBe(expected);
      });
    });

    METRIC_ERROR_CASES.forEach(([controlName, value, expected]) => {
      it(`shows metric "${expected}" for ${controlName} = ${value}`, () => {
        createComponent(METRIC_SETTINGS, makeInput({ chillerInTemperature: 90, chillerOutTemperature: 80 }));
        setDirtyValue(controlName, value);
        expect(errorTextFor(controlName)).toBe(expected);
      });
    });

    it('hides the error message while an invalid control is pristine', () => {
      createComponent(IMPERIAL_SETTINGS, makeInput({ heatInput: null }));
      expect(component.form.controls.heatInput.invalid).toBeTrue();
      expect(errorTextFor('heatInput')).toBeNull();
    });

    it('hides the error message once a dirty control is valid again', () => {
      createComponent();
      setDirtyValue('hxEfficiency', 101);
      setDirtyValue('hxEfficiency', 70);
      expect(errorTextFor('hxEfficiency')).toBeNull();
    });
  });

  describe('chiller temperature validators', () => {
    it('limits the outlet temperature to the inlet temperature when an outlet value exists', () => {
      createComponent();
      typeValue('chillerInTemperature', '160');
      setDirtyValue('chillerOutTemperature', 165);
      expect(errorTextFor('chillerOutTemperature')).toBe('Hotwatertemperatureoutofthechillersystemmustbelessthanthatgoingintothesystem(160℉)');
    });

    it('uses the fixed maximum for the outlet temperature when it has no value', () => {
      createComponent(IMPERIAL_SETTINGS, makeInput({ chillerOutTemperature: null }));
      setDirtyValue('chillerOutTemperature', 205);
      expect(errorTextFor('chillerOutTemperature')).toBeNull();
    });
  });

  describe('units', () => {
    UNIT_CASES.forEach(([settings, controlName, expectedUnit]) => {
      it(`shows ${expectedUnit} for ${controlName} with ${settings.unitsOfMeasure} settings`, () => {
        createComponent(settings, makeInput({ chillerInTemperature: 90, chillerOutTemperature: 80 }));
        expect(unitTextFor(controlName)).toBe(expectedUnit);
      });
    });

    it('shows the heat input unit inside the min error message', () => {
      createComponent();
      component.form.controls.heatInput.setErrors({ min: { min: 0 } });
      component.form.controls.heatInput.markAsDirty();
      fixture.detectChanges();
      expect(errorTextFor('heatInput')).toBe("Valuecan'tbelessthan0MMBtu/hr");
    });

    it('shows the metric heat input unit inside the min error message', () => {
      createComponent(METRIC_SETTINGS, makeInput({ chillerInTemperature: 90, chillerOutTemperature: 80 }));
      component.form.controls.heatInput.setErrors({ min: { min: 0 } });
      component.form.controls.heatInput.markAsDirty();
      fixture.detectChanges();
      expect(errorTextFor('heatInput')).toBe("Valuecan'tbelessthan0GJ/hr");
    });

    it('shows the operating hours min error message', () => {
      createComponent();
      component.form.controls.oppHours.setErrors({ min: { min: 0 } });
      component.form.controls.oppHours.markAsDirty();
      fixture.detectChanges();
      expect(errorTextFor('oppHours')).toBe("Valuecan'tbelessthan0.");
    });
  });

  describe('warnings', () => {
    beforeEach(() => {
      createComponent();
    });

    it('shows the heat exchanger warning below 50%', () => {
      typeValue('hxEfficiency', '40');
      expect(warningTextFor('hxEfficiency')).toBe('Proposed Heat Exchanger Effectiveness is usually greater than 50%.');
    });

    it('hides the heat exchanger warning again at 50% or above', () => {
      typeValue('hxEfficiency', '40');
      typeValue('hxEfficiency', '55');
      expect(warningTextFor('hxEfficiency')).toBeNull();
    });

    it('shows the chiller efficiency warning outside 80-95%', () => {
      typeValue('chillerEfficiency', '97');
      expect(warningTextFor('chillerEfficiency')).toBe('Chiller Efficiency is usually between 80 % and 95%');
    });

    it('hides the chiller efficiency warning inside 80-95%', () => {
      typeValue('chillerEfficiency', '75');
      typeValue('chillerEfficiency', '90');
      expect(warningTextFor('chillerEfficiency')).toBeNull();
    });
  });

  describe('calculation trigger', () => {
    it('pushes typed values to the service input', () => {
      createComponent();
      typeValue('heatInput', '25');
      expect(serviceMock.wasteHeatInput.getValue().heatInput).toBe(25);
    });
  });

  describe('reset and example observers', () => {
    it('rebuilds the form from the service input on reset', () => {
      createComponent();
      serviceMock.wasteHeatInput.next(makeInput({ heatInput: 42 }));
      serviceMock.resetData.next(true);
      fixture.detectChanges();
      expect(component.form.controls.heatInput.value).toBe(42);
      expect(inputFor('heatInput').value).toBe('42');
    });

    it('rebuilds the form from the service input on generate example', () => {
      createComponent();
      serviceMock.wasteHeatInput.next(makeInput({ copChiller: 0.9 }));
      serviceMock.generateExample.next(true);
      fixture.detectChanges();
      expect(component.form.controls.copChiller.value).toBe(0.9);
    });
  });

  describe('focus', () => {
    it('sets the current help field', () => {
      createComponent();
      inputFor('copCompressor').dispatchEvent(new Event('focus'));
      expect(serviceMock.currentField.getValue()).toBe('copCompressor');
    });
  });

  describe('flue gas modal', () => {
    beforeEach(() => {
      createComponent();
    });

    it('opens the modal from the Calculate link', () => {
      (query('#materialHelp') as HTMLElement).click();
      fixture.detectChanges();
      expect(query('app-flue-gas-modal')).not.toBeNull();
      expect(serviceMock.modalOpen.getValue()).toBeTrue();
      expect(modalStubs()[0].show).toHaveBeenCalled();
    });

    it('applies the calculated available heat when closed with data', () => {
      component.initFlueGasModal();
      fixture.detectChanges();
      component.hideFlueGasModal({ calculatedAvailableHeat: 72.345 } as FlueGasModalData);
      fixture.detectChanges();
      expect(component.form.controls.availableHeat.value).toBe(72.3);
      expect(serviceMock.wasteHeatInput.getValue().availableHeat).toBe(72.3);
      expect(query('app-flue-gas-modal')).toBeNull();
      expect(serviceMock.modalOpen.getValue()).toBeFalse();
      expect(modalStubs()[0].hide).toHaveBeenCalled();
    });

    it('keeps the available heat when closed without data', () => {
      component.initFlueGasModal();
      fixture.detectChanges();
      component.hideFlueGasModal();
      fixture.detectChanges();
      expect(component.form.controls.availableHeat.value).toBe(80);
      expect(query('app-flue-gas-modal')).toBeNull();
    });
  });

  describe('operating hours modal', () => {
    beforeEach(() => {
      createComponent();
    });

    it('opens from the calculator icon', () => {
      (query('.op-hour-addon a') as HTMLElement).click();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
    });

    it('closes without changes', () => {
      component.openOperatingHoursModal();
      fixture.detectChanges();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
      expect(component.form.controls.oppHours.value).toBe(8760);
    });

    it('applies the saved operating hours and closes', () => {
      component.openOperatingHoursModal();
      fixture.detectChanges();
      component.updateOperatingHours({ hoursPerYear: 4000 });
      fixture.detectChanges();
      expect(component.form.controls.oppHours.value).toBe(4000);
      expect(serviceMock.wasteHeatInput.getValue().oppHours).toBe(4000);
      expect(query('app-operating-hours-modal')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form on reset', () => {
      createComponent();
      const form: UntypedFormGroup = component.form;
      fixture.destroy();
      serviceMock.resetData.next(true);
      expect(component.form).toBe(form);
    });
  });
});
