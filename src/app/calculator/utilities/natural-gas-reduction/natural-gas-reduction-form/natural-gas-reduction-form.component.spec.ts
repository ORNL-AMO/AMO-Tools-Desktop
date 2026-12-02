import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder, UntypedFormGroup } from '@angular/forms';
import { NaturalGasReductionFormComponent } from './natural-gas-reduction-form.component';
import { NaturalGasReductionService } from '../natural-gas-reduction.service';
import { NaturalGasReductionData, NaturalGasReductionResult } from '../../../../shared/models/standalone';
import { Settings } from '../../../../shared/models/settings';
import { OperatingHours } from '../../../../shared/models/operations';

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string, suffix: string = ''): string {
    return value + suffix;
  }
}

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial', energyResultUnit: 'MMBtu' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric', energyResultUnit: 'GJ' } as Settings;

// Form building and validators come from the real service so the error branches render the real messages.
const realService = new NaturalGasReductionService(new UntypedFormBuilder(), null, null);

function makeData(overrides: Partial<NaturalGasReductionData> = {}, isNameplate: boolean = true): NaturalGasReductionData {
  return {
    name: 'Equipment #1',
    operatingHours: 8760,
    fuelCost: 0.12,
    measurementMethod: 0,
    flowMeterMethodData: { flowRate: 5 },
    otherMethodData: { consumption: 89900 },
    airMassFlowData: {
      isNameplate: isNameplate,
      airMassFlowMeasuredData: { areaOfDuct: 5, airVelocity: 10 },
      airMassFlowNameplateData: { airFlow: 50 },
      inletTemperature: 25,
      outletTemperature: 40,
      systemEfficiency: 80,
    },
    waterMassFlowData: { waterFlow: 25, inletTemperature: 25, outletTemperature: 40, systemEfficiency: 80 },
    units: 1,
    ...overrides,
  };
}

function makeResult(overrides: Partial<NaturalGasReductionResult> = {}): NaturalGasReductionResult {
  return { energyUse: 12345.6, energyCost: 100, heatFlow: 1234.5678, totalFlow: 10, ...overrides };
}

type ErrorCase = [controlName: string, value: number | string | null, expectedMessage: string];

const ALWAYS_VISIBLE_ERROR_CASES: Array<ErrorCase> = [
  ['operatingHours', null, 'Value required.'],
  ['operatingHours', 9000, "Value can't be greater than 8760."],
  ['operatingHours', -1, "Value can't be less than 0."],
  ['fuelCost', null, 'Value required.'],
  ['fuelCost', -1, "Value can't be less than 0."],
  ['units', null, 'Value required.'],
  ['units', -1, "Value can't be less than 0."],
];

type MethodErrorCase = [method: number, isNameplate: boolean, controlName: string, value: number | null, expectedMessage: string];

const METHOD_ERROR_CASES: Array<MethodErrorCase> = [
  [0, true, 'flowRate', null, 'Value required.'],
  [0, true, 'flowRate', -1, "Value can't be less than 0."],
  [1, false, 'areaOfDuct', null, 'Value required.'],
  // GreaterThanValidator returns { greaterThan: 0 }, so the template's `errors.greaterThan` check is falsy and the alert renders empty.
  [1, false, 'areaOfDuct', 0, ''],
  [1, false, 'airVelocity', null, 'Value required.'],
  [1, false, 'airVelocity', -1, "Value can't be less than 0."],
  [1, true, 'airFlow', null, 'Value required.'],
  [1, true, 'airFlow', -1, "Value can't be less than 0."],
  [1, true, 'airInletTemperature', null, 'Value required.'],
  [1, true, 'airOutletTemperature', null, 'Value required.'],
  [1, true, 'airSystemEfficiency', null, 'Value required.'],
  [1, true, 'airSystemEfficiency', -1, "Value can't be less than 0%."],
  [1, true, 'airSystemEfficiency', 101, "Value can't be more than 100%."],
  [2, true, 'waterFlow', null, 'Value required.'],
  [2, true, 'waterFlow', -1, "Value can't be less than 0."],
  [2, true, 'waterInletTemperature', null, 'Value required.'],
  [2, true, 'waterOutletTemperature', null, 'Value required.'],
  [2, true, 'waterSystemEfficiency', null, 'Value required.'],
  [2, true, 'waterSystemEfficiency', -1, "Value can't be less than 0%."],
  [2, true, 'waterSystemEfficiency', 101, "Value can't be more than 100%."],
  [3, true, 'consumption', null, 'Value required.'],
  [3, true, 'consumption', -1, "Value can't be less than 0."],
];

type SectionCase = [method: number, visible: Array<string>, hidden: Array<string>];

const SECTION_CASES: Array<SectionCase> = [
  [0, ['flowRate', 'units'], ['isNameplate', 'airInletTemperature', 'airOutletTemperature', 'airSystemEfficiency', 'waterFlow', 'waterInletTemperature', 'waterOutletTemperature', 'waterSystemEfficiency', 'consumption']],
  [1, ['isNameplate', 'airInletTemperature', 'airOutletTemperature', 'airSystemEfficiency', 'units'], ['flowRate', 'waterFlow', 'waterInletTemperature', 'waterOutletTemperature', 'waterSystemEfficiency', 'consumption']],
  [2, ['waterFlow', 'waterInletTemperature', 'waterOutletTemperature', 'waterSystemEfficiency', 'units'], ['flowRate', 'isNameplate', 'airInletTemperature', 'airOutletTemperature', 'airSystemEfficiency', 'consumption']],
  [3, ['consumption'], ['flowRate', 'isNameplate', 'airInletTemperature', 'airOutletTemperature', 'airSystemEfficiency', 'waterFlow', 'waterInletTemperature', 'waterOutletTemperature', 'waterSystemEfficiency', 'units']],
];

type UnitCase = [method: number, isNameplate: boolean, controlName: string, imperial: string, metric: string];

const UNIT_CASES: Array<UnitCase> = [
  [0, true, 'flowRate', 'ft3/hr', 'm3/hr'],
  [1, false, 'areaOfDuct', 'ft2', 'cm2'],
  [1, false, 'airVelocity', 'ft/min', 'm/min'],
  [1, true, 'airFlow', 'ft3/min', 'L/s'],
  [1, true, 'airInletTemperature', '℉', '℃'],
  [1, true, 'airOutletTemperature', '℉', '℃'],
  [2, true, 'waterFlow', 'gpm', 'L/s'],
  [2, true, 'waterInletTemperature', '℉', '℃'],
  [2, true, 'waterOutletTemperature', '℉', '℃'],
  [3, true, 'consumption', 'MMBtu/yr', 'GJ/yr'],
];

describe('NaturalGasReductionFormComponent', () => {
  let component: NaturalGasReductionFormComponent;
  let fixture: ComponentFixture<NaturalGasReductionFormComponent>;
  let serviceSpy: jasmine.SpyObj<NaturalGasReductionService>;
  let mockData: NaturalGasReductionData;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function normalize(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
  }

  function controlInput(controlName: string): HTMLElement | null {
    return query(`[formControlName="${controlName}"]`);
  }

  function errorTextFor(controlName: string): string | null {
    const alert = controlInput(controlName).closest('.form-group').querySelector('.alert-danger');
    return alert ? normalize(alert.textContent) : null;
  }

  function unitTextFor(controlName: string): string {
    return normalize(controlInput(controlName).closest('.input-group').textContent);
  }

  function makeDirtyWithValue(controlName: string, value: number | string | null): void {
    component.form.controls[controlName].setValue(value);
    component.form.controls[controlName].markAsDirty();
    fixture.detectChanges();
  }

  function boldRowValue(label: string): string | null {
    const row = Array.from(fixture.nativeElement.querySelectorAll('.row'))
      .find((element: HTMLElement) => element.querySelector('label')?.textContent.includes(label)) as HTMLElement;
    return row ? normalize(row.querySelector('.col-6.text-center').textContent) : null;
  }

  function createComponent(options: { data?: NaturalGasReductionData, settings?: Settings, index?: number, isBaseline?: boolean, selected?: boolean } = {}): void {
    mockData = options.data ?? makeData();
    fixture = TestBed.createComponent(NaturalGasReductionFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', options.settings ?? IMPERIAL_SETTINGS);
    fixture.componentRef.setInput('data', mockData);
    fixture.componentRef.setInput('index', options.index ?? 0);
    fixture.componentRef.setInput('isBaseline', options.isBaseline ?? true);
    fixture.componentRef.setInput('selected', options.selected ?? true);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('NaturalGasReductionService', [
      'getFormFromObj',
      'setValidators',
      'getObjFromForm',
      'calculateIndividualEquipment',
    ]);
    serviceSpy.operatingHours = undefined;
    serviceSpy.getFormFromObj.and.callFake((obj: NaturalGasReductionData) => realService.getFormFromObj(obj));
    serviceSpy.setValidators.and.callFake((form: UntypedFormGroup) => realService.setValidators(form));
    serviceSpy.getObjFromForm.and.callFake((form: UntypedFormGroup) => realService.getObjFromForm(form));
    serviceSpy.calculateIndividualEquipment.and.returnValue(makeResult());

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [NaturalGasReductionFormComponent, SettingsLabelStubPipe],
      providers: [
        { provide: NaturalGasReductionService, useValue: serviceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('builds the form from the data and calculates the individual result', () => {
      createComponent();
      expect(serviceSpy.getFormFromObj).toHaveBeenCalledWith(mockData);
      expect(component.form.controls.name.value).toBe('Equipment #1');
      expect(serviceSpy.calculateIndividualEquipment).toHaveBeenCalledWith(jasmine.objectContaining({ name: 'Equipment #1' }), IMPERIAL_SETTINGS);
      expect(component.individualResults).toEqual(makeResult());
    });

    it('uses a baseline id string for baseline equipment', () => {
      createComponent({ index: 2, isBaseline: true });
      expect(component.idString).toBe('baseline_2');
    });

    it('uses a modification id string for modification equipment', () => {
      createComponent({ index: 1, isBaseline: false });
      expect(component.idString).toBe('modification_1');
    });

    it('enables the form when selected', () => {
      createComponent({ selected: true });
      expect(component.form.enabled).toBeTrue();
    });

    it('disables the form when not selected', () => {
      createComponent({ selected: false });
      expect(component.form.disabled).toBeTrue();
    });
  });

  describe('selected input changes', () => {
    it('disables the form when selected becomes false', () => {
      createComponent({ selected: true });
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.form.disabled).toBeTrue();
    });

    it('enables the form when selected becomes true', () => {
      createComponent({ selected: false });
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.form.enabled).toBeTrue();
    });
  });

  describe('user actions', () => {
    beforeEach(() => {
      createComponent({ index: 3 });
    });

    it('calculate emits the data built from the form and recalculates the individual result', () => {
      const emitSpy = spyOn(component.emitCalculate, 'emit');
      serviceSpy.calculateIndividualEquipment.and.returnValue(makeResult({ energyUse: 999 }));
      component.form.controls.fuelCost.setValue(7);
      component.calculate();
      expect(emitSpy).toHaveBeenCalledWith(jasmine.objectContaining({ fuelCost: 7 }));
      expect(component.individualResults.energyUse).toBe(999);
    });

    it('changeMeasurementMethod applies validators for the new method and recalculates', () => {
      const emitSpy = spyOn(component.emitCalculate, 'emit');
      component.form.controls.measurementMethod.setValue(3);
      component.changeMeasurementMethod();
      expect(serviceSpy.setValidators).toHaveBeenCalledWith(component.form);
      component.form.controls.consumption.setValue(null);
      expect(component.form.controls.consumption.hasError('required')).toBeTrue();
      expect(emitSpy).toHaveBeenCalledWith(jasmine.objectContaining({ measurementMethod: 3 }));
    });

    it('removeEquipment emits the index', () => {
      const emitSpy = spyOn(component.emitRemoveEquipment, 'emit');
      component.removeEquipment();
      expect(emitSpy).toHaveBeenCalledWith(3);
    });

    it('focusField emits the field name', () => {
      const emitSpy = spyOn(component.emitChangeField, 'emit');
      component.focusField('fuelCost');
      expect(emitSpy).toHaveBeenCalledWith('fuelCost');
    });

    it('editEquipmentName and doneEditingName toggle isEditingName', () => {
      component.editEquipmentName();
      expect(component.isEditingName).toBeTrue();
      component.doneEditingName();
      expect(component.isEditingName).toBeFalse();
    });

    it('updateOperatingHours stores the hours, patches the form, recalculates, and closes the modal', () => {
      const emitSpy = spyOn(component.emitCalculate, 'emit');
      const operatingHours = { hoursPerYear: 4000 } as OperatingHours;
      component.openOperatingHoursModal();
      component.updateOperatingHours(operatingHours);
      expect(serviceSpy.operatingHours).toBe(operatingHours);
      expect(component.form.controls.operatingHours.value).toBe(4000);
      expect(emitSpy).toHaveBeenCalledWith(jasmine.objectContaining({ operatingHours: 4000 }));
      expect(component.showOperatingHoursModal).toBeFalse();
    });
  });

  describe('template visibility', () => {
    describe('equipment name', () => {
      beforeEach(() => {
        createComponent();
      });

      it('shows the name label and hides the name input when not editing', () => {
        expect(query('.group-label').textContent).toContain('Equipment #1');
        expect(query('#equipmentName')).toBeNull();
      });

      it('shows the name input when editing', () => {
        component.editEquipmentName();
        fixture.detectChanges();
        expect(query('#equipmentName')).not.toBeNull();
        expect(query('.fa-pencil')).toBeNull();
      });

      it('shows the name required error when the name is dirty and empty', () => {
        component.editEquipmentName();
        makeDirtyWithValue('name', '');
        expect(normalize(query('.group-label .alert-danger').textContent)).toBe('Please enter a name.');
      });

      it('hides the name error when the name is invalid but pristine', () => {
        component.editEquipmentName();
        component.form.controls.name.setValue('');
        fixture.detectChanges();
        expect(query('.group-label .alert-danger')).toBeNull();
      });
    });

    describe('measurement method options', () => {
      it('renders one option per measurement method', () => {
        createComponent();
        const options = Array.from(fixture.nativeElement.querySelectorAll('[formControlName="measurementMethod"] option'))
          .map((option: HTMLElement) => normalize(option.textContent));
        expect(options).toEqual(['Flow Meter Method', 'Mass Flow of Air', 'Mass Flow of Water', 'Offsheet / Other Method']);
      });
    });

    describe('measurement method sections', () => {
      SECTION_CASES.forEach(([method, visible, hidden]) => {
        it(`shows only the method ${method} fields`, () => {
          createComponent({ data: makeData({ measurementMethod: method }) });
          visible.forEach(controlName => expect(controlInput(controlName)).withContext(controlName).not.toBeNull());
          hidden.forEach(controlName => expect(controlInput(controlName)).withContext(controlName).toBeNull());
        });
      });

      it('switches the visible section when the measurement method changes', () => {
        createComponent({ data: makeData({ measurementMethod: 0 }) });
        component.form.controls.measurementMethod.setValue(2);
        fixture.detectChanges();
        expect(controlInput('flowRate')).toBeNull();
        expect(controlInput('waterFlow')).not.toBeNull();
      });
    });

    describe('air flow measurement fields', () => {
      it('shows the measured duct fields and hides nameplate air flow when measured', () => {
        createComponent({ data: makeData({ measurementMethod: 1 }, false) });
        expect(controlInput('areaOfDuct')).not.toBeNull();
        expect(controlInput('airVelocity')).not.toBeNull();
        expect(controlInput('airFlow')).toBeNull();
      });

      it('shows nameplate air flow and hides the measured duct fields when nameplate', () => {
        createComponent({ data: makeData({ measurementMethod: 1 }, true) });
        expect(controlInput('airFlow')).not.toBeNull();
        expect(controlInput('areaOfDuct')).toBeNull();
        expect(controlInput('airVelocity')).toBeNull();
      });

      it('hides all air flow fields when measured but the method is not air mass flow', () => {
        createComponent({ data: makeData({ measurementMethod: 0 }, false) });
        expect(controlInput('areaOfDuct')).toBeNull();
        expect(controlInput('airVelocity')).toBeNull();
        expect(controlInput('airFlow')).toBeNull();
      });
    });

    describe('result rows', () => {
      it('shows the energy subtotal and hides heat flow for the flow meter method', () => {
        createComponent({ data: makeData({ measurementMethod: 0 }) });
        expect(boldRowValue('Energy Subtotal')).toBe('12,346 MMBtu/yr');
        expect(boldRowValue('Heat Flow Rate')).toBeNull();
      });

      it('shows heat flow and energy subtotal for the air mass flow method', () => {
        createComponent({ data: makeData({ measurementMethod: 1 }) });
        expect(boldRowValue('Heat Flow Rate')).toBe('1,234.568 MMBtu/hr');
        expect(boldRowValue('Energy Subtotal')).toBe('12,346 MMBtu/yr');
      });

      it('shows heat flow and energy subtotal for the water mass flow method', () => {
        createComponent({ data: makeData({ measurementMethod: 2 }) });
        expect(boldRowValue('Heat Flow Rate')).toBe('1,234.568 MMBtu/hr');
        expect(boldRowValue('Energy Subtotal')).toBe('12,346 MMBtu/yr');
      });

      it('hides heat flow and energy subtotal for the other method', () => {
        createComponent({ data: makeData({ measurementMethod: 3 }) });
        expect(boldRowValue('Heat Flow Rate')).toBeNull();
        expect(boldRowValue('Energy Subtotal')).toBeNull();
      });
    });

    describe('units', () => {
      it('shows the imperial fuel cost unit', () => {
        createComponent({ settings: IMPERIAL_SETTINGS });
        expect(unitTextFor('fuelCost')).toBe('$/ MMBtu');
      });

      it('shows the metric fuel cost unit', () => {
        createComponent({ settings: METRIC_SETTINGS });
        expect(unitTextFor('fuelCost')).toBe('$/ GJ');
      });

      UNIT_CASES.forEach(([method, isNameplate, controlName, imperial, metric]) => {
        it(`shows ${imperial} for ${controlName} with imperial settings`, () => {
          createComponent({ data: makeData({ measurementMethod: method }, isNameplate), settings: IMPERIAL_SETTINGS });
          expect(unitTextFor(controlName)).toBe(imperial);
        });

        it(`shows ${metric} for ${controlName} with metric settings`, () => {
          createComponent({ data: makeData({ measurementMethod: method }, isNameplate), settings: METRIC_SETTINGS });
          expect(unitTextFor(controlName)).toBe(metric);
        });
      });
    });

    describe('validation messages', () => {
      ALWAYS_VISIBLE_ERROR_CASES.forEach(([controlName, value, expectedMessage]) => {
        it(`shows "${expectedMessage}" for ${controlName} = ${value}`, () => {
          createComponent();
          makeDirtyWithValue(controlName, value);
          expect(errorTextFor(controlName)).toBe(expectedMessage);
        });
      });

      METHOD_ERROR_CASES.forEach(([method, isNameplate, controlName, value, expectedMessage]) => {
        it(`shows "${expectedMessage}" for ${controlName} = ${value} (method ${method})`, () => {
          createComponent({ data: makeData({ measurementMethod: method }, isNameplate) });
          makeDirtyWithValue(controlName, value);
          expect(errorTextFor(controlName)).toBe(expectedMessage);
        });
      });

      it('hides the error when a field is invalid but pristine', () => {
        createComponent();
        component.form.controls.fuelCost.setValue(null);
        fixture.detectChanges();
        expect(errorTextFor('fuelCost')).toBeNull();
      });

      it('hides the error when a dirty field becomes valid again', () => {
        createComponent();
        makeDirtyWithValue('fuelCost', null);
        makeDirtyWithValue('fuelCost', 3);
        expect(errorTextFor('fuelCost')).toBeNull();
      });
    });

    describe('operating hours modal', () => {
      beforeEach(() => {
        createComponent();
      });

      it('hides the operating hours modal by default', () => {
        expect(query('app-operating-hours-modal')).toBeNull();
      });

      it('shows the operating hours modal when opened', () => {
        component.openOperatingHoursModal();
        fixture.detectChanges();
        expect(query('app-operating-hours-modal')).not.toBeNull();
      });

      it('hides the operating hours modal when closed', () => {
        component.openOperatingHoursModal();
        fixture.detectChanges();
        component.closeOperatingHoursModal();
        fixture.detectChanges();
        expect(query('app-operating-hours-modal')).toBeNull();
      });
    });
  });
});
