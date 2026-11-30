import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { CompressedAirPressureReductionFormComponent } from './compressed-air-pressure-reduction-form.component';
import { CompressedAirPressureReductionService } from '../compressed-air-pressure-reduction.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { CompressedAirSuiteApiService } from '../../../../tools-suite-api/compressed-air-suite-api.service';
import { Settings } from '../../../../shared/models/settings';
import { CompressedAirPressureReductionData } from '../../../../shared/models/standalone';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial', electricityCost: 0.12 } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric', electricityCost: 0.12 } as Settings;

function makeData(overrides: Partial<CompressedAirPressureReductionData> = {}): CompressedAirPressureReductionData {
  return {
    name: 'Equipment #1',
    isBaseline: true,
    powerType: 'Measured',
    hoursPerYear: 8760,
    electricityCost: 0.066,
    compressorPower: 200,
    pressure: 100,
    proposedPressure: 90,
    pressureRated: 100,
    atmosphericPressure: 14.7,
    ...overrides
  };
}

describe('CompressedAirPressureReductionFormComponent', () => {
  let component: CompressedAirPressureReductionFormComponent;
  let fixture: ComponentFixture<CompressedAirPressureReductionFormComponent>;
  let suiteApiSpy: jasmine.SpyObj<CompressedAirSuiteApiService>;
  let service: CompressedAirPressureReductionService;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function text(selector: string): string {
    return query(selector)?.textContent.trim() ?? '';
  }

  function groupFor(controlName: string): HTMLElement {
    return query(`[formControlName="${controlName}"]`).closest('.form-group') as HTMLElement;
  }

  function errorText(controlName: string): string {
    return groupFor(controlName).querySelector('.alert-danger')?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  }

  function setDirty(controlName: string, value: any): void {
    component.form.controls[controlName].setValue(value);
    component.form.controls[controlName].markAsDirty();
    fixture.detectChanges();
  }

  function createComponent(inputs: { [key: string]: any } = {}): void {
    fixture = TestBed.createComponent(CompressedAirPressureReductionFormComponent);
    component = fixture.componentInstance;
    const defaults = { index: 0, settings: IMPERIAL_SETTINGS, data: makeData(), isBaseline: true, selected: true };
    const merged = { ...defaults, ...inputs };
    Object.keys(merged).forEach(key => fixture.componentRef.setInput(key, merged[key]));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    suiteApiSpy = jasmine.createSpyObj('CompressedAirSuiteApiService', ['compressedAirPressureReduction']);
    suiteApiSpy.compressedAirPressureReduction.and.returnValue({ energyUse: 1234567, energyCost: 1000 });

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [CompressedAirPressureReductionFormComponent],
      providers: [
        CompressedAirPressureReductionService,
        ConvertUnitsService,
        UntypedFormBuilder,
        { provide: CompressedAirSuiteApiService, useValue: suiteApiSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    service = TestBed.inject(CompressedAirPressureReductionService);
  });

  describe('initialization', () => {
    it('sets a baseline id string', () => {
      createComponent({ index: 2 });
      expect(component.idString).toBe('baseline_2');
    });

    it('sets a modification id string', () => {
      createComponent({ index: 1, isBaseline: false });
      expect(component.idString).toBe('modification_1');
    });

    it('builds the form from the data input', () => {
      spyOn(service, 'getFormFromObj').and.callThrough();
      const data = makeData({ hoursPerYear: 4000 });
      createComponent({ data: data, index: 3 });
      expect(service.getFormFromObj).toHaveBeenCalledWith(data, 3, true);
      expect(component.form.controls.hoursPerYear.value).toBe(4000);
    });

    it('disables compressor power and power type for a modification', () => {
      createComponent({ isBaseline: false });
      expect(component.form.controls.compressorPower.disabled).toBeTrue();
      expect(component.form.controls.powerType.disabled).toBeTrue();
      expect(component.form.controls.proposedPressure.enabled).toBeTrue();
    });

    it('keeps baseline compressor power and power type enabled', () => {
      createComponent();
      expect(component.form.controls.compressorPower.enabled).toBeTrue();
      expect(component.form.controls.powerType.enabled).toBeTrue();
    });

    it('disables the whole form when not selected', () => {
      createComponent({ selected: false });
      expect(component.form.disabled).toBeTrue();
    });

    it('calculates the individual result on init', () => {
      createComponent();
      expect(suiteApiSpy.compressedAirPressureReduction).toHaveBeenCalled();
      expect(component.individualResults).toEqual({ energyUse: 1234567, energyCost: 1000 });
    });

    it('renders the consumption from the individual result', () => {
      createComponent();
      expect(text('.row .col-6.text-center')).toContain('1,234,567');
    });
  });

  describe('calculation triggers', () => {
    it('emits the form data on calculate', () => {
      createComponent();
      const emitted: CompressedAirPressureReductionData[] = [];
      component.emitCalculate.subscribe(d => emitted.push(d));
      component.form.controls.electricityCost.setValue(0.2);
      component.calculate();
      expect(emitted.length).toBe(1);
      expect(emitted[0].electricityCost).toBe(0.2);
    });

    it('copies pressure into rated pressure for measured power', () => {
      createComponent({ data: makeData({ powerType: 'Measured', pressure: 110, pressureRated: 50 }) });
      const emitted: CompressedAirPressureReductionData[] = [];
      component.emitCalculate.subscribe(d => emitted.push(d));
      component.calculate();
      expect(emitted[0].pressureRated).toBe(110);
    });

    it('keeps rated pressure for rated power', () => {
      createComponent({ data: makeData({ powerType: 'Rated', pressure: 110, pressureRated: 50 }) });
      const emitted: CompressedAirPressureReductionData[] = [];
      component.emitCalculate.subscribe(d => emitted.push(d));
      component.calculate();
      expect(emitted[0].pressureRated).toBe(50);
    });

    it('uses proposed pressure as pressure for the modification individual result', () => {
      createComponent({ isBaseline: false, data: makeData({ isBaseline: false, pressure: 100, proposedPressure: 80 }) });
      const input = suiteApiSpy.compressedAirPressureReduction.calls.mostRecent().args[0];
      expect(input.compressedAirPressureReductionInputVec[0].pressure).toBe(80);
    });

    it('renders an updated consumption after recalculating', () => {
      createComponent();
      suiteApiSpy.compressedAirPressureReduction.and.returnValue({ energyUse: 42, energyCost: 1 });
      component.calculate();
      fixture.detectChanges();
      expect(text('.row .col-6.text-center')).toContain('42');
      expect(text('.row .col-6.text-center')).not.toContain('1,234,567');
    });
  });

  describe('input changes', () => {
    const propagated: Array<{ input: string, value: any }> = [
      { input: 'compressorPower', value: 300 },
      { input: 'pressure', value: 120 },
      { input: 'powerType', value: 'Rated' },
      { input: 'atmosphericPressure', value: 14.2 },
      { input: 'pressureRated', value: 130 },
    ];

    propagated.forEach(({ input, value }) => {
      it(`copies a changed baseline ${input} into the modification and recalculates`, () => {
        createComponent({ isBaseline: false, data: makeData({ isBaseline: false }), [input]: (makeData() as any)[input] });
        const emitted: CompressedAirPressureReductionData[] = [];
        component.emitCalculate.subscribe(d => emitted.push(d));
        fixture.componentRef.setInput(input, value);
        fixture.detectChanges();
        expect((component.data as any)[input]).toBe(value);
        expect(component.form.controls[input].value).toBe(value);
        expect(emitted.length).toBe(1);
      });
    });

    it('ignores baseline-value inputs on a baseline form', () => {
      createComponent({ compressorPower: 200 });
      const emitted: CompressedAirPressureReductionData[] = [];
      component.emitCalculate.subscribe(d => emitted.push(d));
      fixture.componentRef.setInput('compressorPower', 999);
      fixture.detectChanges();
      expect(component.form.controls.compressorPower.value).toBe(200);
      expect(emitted.length).toBe(0);
    });

    it('disables the form when deselected', () => {
      createComponent();
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.form.disabled).toBeTrue();
    });

    it('re-enables a baseline form fully when selected again', () => {
      createComponent({ selected: false });
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.form.controls.compressorPower.enabled).toBeTrue();
      expect(component.form.controls.powerType.enabled).toBeTrue();
    });

    it('re-enables a modification form but keeps compressor power and power type disabled', () => {
      createComponent({ isBaseline: false, selected: false });
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.form.controls.proposedPressure.enabled).toBeTrue();
      expect(component.form.controls.compressorPower.disabled).toBeTrue();
      expect(component.form.controls.powerType.disabled).toBeTrue();
    });
  });

  describe('user actions', () => {
    it('emits the index on remove', () => {
      createComponent({ index: 4 });
      const spy = jasmine.createSpy('remove');
      component.emitRemoveEquipment.subscribe(spy);
      component.removeEquipment();
      expect(spy).toHaveBeenCalledWith(4);
    });

    it('emits the focused field', () => {
      createComponent();
      const spy = jasmine.createSpy('field');
      component.emitChangeField.subscribe(spy);
      component.focusField('pressure');
      expect(spy).toHaveBeenCalledWith('pressure');
    });

    it('updates hours from the operating hours modal, recalculates and closes it', () => {
      createComponent();
      const emitted: CompressedAirPressureReductionData[] = [];
      component.emitCalculate.subscribe(d => emitted.push(d));
      component.openOperatingHoursModal();
      const hours = { hoursPerYear: 5000 } as any;
      component.updateOperatingHours(hours);
      expect(service.operatingHours).toBe(hours);
      expect(component.form.controls.hoursPerYear.value).toBe(5000);
      expect(emitted[0].hoursPerYear).toBe(5000);
      expect(component.showOperatingHoursModal).toBeFalse();
    });
  });

  describe('template visibility', () => {
    describe('equipment name', () => {
      it('shows the name label and hides the name input when not editing', () => {
        createComponent();
        expect(text('label.group-label')).toContain('Equipment #1');
        expect(query('#equipmentName')).toBeNull();
      });

      it('shows the name input and hides the name label when editing', () => {
        createComponent();
        component.editEquipmentName();
        fixture.detectChanges();
        expect(query('#equipmentName')).not.toBeNull();
        expect(query('.fa-pencil')).toBeNull();
      });

      it('returns to the label after editing is done', () => {
        createComponent();
        component.editEquipmentName();
        fixture.detectChanges();
        component.doneEditingName();
        fixture.detectChanges();
        expect(query('#equipmentName')).toBeNull();
        expect(query('.fa-pencil')).not.toBeNull();
      });

      it('shows a required name error when the dirty name is empty', () => {
        createComponent();
        component.editEquipmentName();
        fixture.detectChanges();
        setDirty('name', '');
        expect(query('label.group-label .alert-danger').textContent).toContain('Please enter a name.');
      });

      it('hides the name error when the name is valid', () => {
        createComponent();
        component.editEquipmentName();
        fixture.detectChanges();
        setDirty('name', 'Compressor');
        expect(query('label.group-label .alert-danger')).toBeNull();
      });

      it('shows the remove icon for a baseline', () => {
        createComponent();
        expect(query('.fa-times-circle-o')).not.toBeNull();
      });

      it('hides the remove icon for a modification', () => {
        createComponent({ isBaseline: false });
        expect(query('.fa-times-circle-o')).toBeNull();
      });
    });

    describe('baseline vs modification fields', () => {
      it('shows baseline-only fields for a baseline', () => {
        createComponent();
        expect(query('[formControlName="pressure"]')).not.toBeNull();
        expect(query('[formControlName="compressorPower"]')).not.toBeNull();
        expect(query('[formControlName="proposedPressure"]')).toBeNull();
      });

      it('shows proposed pressure and hides baseline-only fields for a modification', () => {
        createComponent({ isBaseline: false, data: makeData({ powerType: 'Rated' }) });
        expect(query('[formControlName="proposedPressure"]')).not.toBeNull();
        expect(query('[formControlName="pressure"]')).toBeNull();
        expect(query('[formControlName="compressorPower"]')).toBeNull();
        expect(query('[formControlName="pressureRated"]')).toBeNull();
      });

      it('shows rated pressure for a baseline with rated power', () => {
        createComponent({ data: makeData({ powerType: 'Rated' }) });
        expect(query('[formControlName="pressureRated"]')).not.toBeNull();
      });

      it('hides rated pressure for a baseline with measured power', () => {
        createComponent({ data: makeData({ powerType: 'Measured' }) });
        expect(query('[formControlName="pressureRated"]')).toBeNull();
      });

      it('labels compressor power as measured for measured power', () => {
        createComponent({ data: makeData({ powerType: 'Measured' }) });
        const label = groupFor('compressorPower').querySelector('label').textContent;
        expect(label).toContain('Measured Compressor Power');
        expect(label).not.toContain('Rated Compressor Power');
      });

      it('labels compressor power as rated for rated power', () => {
        createComponent({ data: makeData({ powerType: 'Rated' }) });
        const label = groupFor('compressorPower').querySelector('label').textContent;
        expect(label).toContain('Rated Compressor Power');
        expect(label).not.toContain('Measured Compressor Power');
      });

      it('always shows atmospheric pressure', () => {
        createComponent({ isBaseline: false });
        expect(query('[formControlName="atmosphericPressure"]')).not.toBeNull();
      });
    });

    describe('units', () => {
      const cases: Array<{ control: string, isBaseline: boolean, powerType: string, imperial: string, metric: string }> = [
        { control: 'pressure', isBaseline: true, powerType: 'Measured', imperial: 'psig', metric: 'barg' },
        { control: 'proposedPressure', isBaseline: false, powerType: 'Measured', imperial: 'psig', metric: 'barg' },
        { control: 'pressureRated', isBaseline: true, powerType: 'Rated', imperial: 'psig', metric: 'barg' },
        { control: 'atmosphericPressure', isBaseline: true, powerType: 'Measured', imperial: 'psia', metric: 'bara' },
      ];

      cases.forEach(c => {
        it(`shows imperial ${c.control} units`, () => {
          createComponent({ isBaseline: c.isBaseline, data: makeData({ powerType: c.powerType }) });
          const units = groupFor(c.control).querySelector('.input-group-addon.units').textContent.trim();
          expect(units).toBe(c.imperial);
        });

        it(`shows metric ${c.control} units`, () => {
          createComponent({ isBaseline: c.isBaseline, settings: METRIC_SETTINGS, data: makeData({ powerType: c.powerType }) });
          const units = groupFor(c.control).querySelector('.input-group-addon.units').textContent.trim();
          expect(units).toBe(c.metric);
        });
      });
    });

    describe('validation errors', () => {
      const cases: Array<{ control: string, value: any, message: string, isBaseline?: boolean, powerType?: string }> = [
        { control: 'hoursPerYear', value: null, message: 'Value required.' },
        { control: 'hoursPerYear', value: 9000, message: "Value can't be greater than 8760." },
        { control: 'hoursPerYear', value: -1, message: "Value can't be less than 0." },
        { control: 'electricityCost', value: null, message: 'Value required.' },
        { control: 'electricityCost', value: -1, message: "Value can't be less than 0." },
        { control: 'pressure', value: null, message: 'Value required.' },
        { control: 'pressure', value: -1, message: "Value can't be less than 0." },
        { control: 'proposedPressure', value: null, message: 'Value required.', isBaseline: false },
        { control: 'proposedPressure', value: -1, message: "Value can't be less than 0.", isBaseline: false },
        { control: 'pressureRated', value: null, message: 'Value required.', powerType: 'Rated' },
        { control: 'pressureRated', value: -1, message: "Value can't be less than 0.", powerType: 'Rated' },
        { control: 'atmosphericPressure', value: null, message: 'Value required.' },
        { control: 'atmosphericPressure', value: -1, message: "Value can't be less than 0." },
        { control: 'compressorPower', value: null, message: 'Value required.' },
        { control: 'compressorPower', value: -1, message: "Value can't be less than 0." },
      ];

      cases.forEach(c => {
        it(`shows "${c.message}" for ${c.control} = ${c.value}`, () => {
          createComponent({ isBaseline: c.isBaseline ?? true, data: makeData({ powerType: c.powerType ?? 'Measured' }) });
          setDirty(c.control, c.value);
          expect(errorText(c.control)).toBe(c.message);
        });
      });

      const validCases: Array<{ control: string, value: any, isBaseline?: boolean, powerType?: string }> = [
        { control: 'hoursPerYear', value: 4000 },
        { control: 'electricityCost', value: 0.1 },
        { control: 'pressure', value: 100 },
        { control: 'proposedPressure', value: 90, isBaseline: false },
        { control: 'pressureRated', value: 100, powerType: 'Rated' },
        { control: 'atmosphericPressure', value: 14.7 },
        { control: 'compressorPower', value: 200 },
      ];

      validCases.forEach(c => {
        it(`hides the ${c.control} error for a valid value`, () => {
          createComponent({ isBaseline: c.isBaseline ?? true, data: makeData({ powerType: c.powerType ?? 'Measured' }) });
          setDirty(c.control, c.value);
          expect(groupFor(c.control).querySelector('.alert-danger')).toBeNull();
        });
      });

      it('hides an error on an invalid but pristine control', () => {
        createComponent({ data: makeData({ hoursPerYear: null }) });
        expect(groupFor('hoursPerYear').querySelector('.alert-danger')).toBeNull();
      });
    });

    describe('operating hours modal', () => {
      it('is hidden by default', () => {
        createComponent();
        expect(query('app-operating-hours-modal')).toBeNull();
      });

      it('is shown when opened', () => {
        createComponent();
        component.openOperatingHoursModal();
        fixture.detectChanges();
        expect(query('app-operating-hours-modal')).not.toBeNull();
      });

      it('is hidden again when closed', () => {
        createComponent();
        component.openOperatingHoursModal();
        fixture.detectChanges();
        component.closeOperatingHoursModal();
        fixture.detectChanges();
        expect(query('app-operating-hours-modal')).toBeNull();
      });
    });
  });
});
