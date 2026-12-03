import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder, UntypedFormGroup } from '@angular/forms';
import { ElectricityReductionFormComponent } from './electricity-reduction-form.component';
import { ElectricityReductionService } from '../electricity-reduction.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { StandaloneService } from '../../../standalone.service';
import { ElectricityReductionData, ElectricityReductionResult } from '../../../../shared/models/standalone';
import { OperatingHours } from '../../../../shared/models/operations';
import { Settings } from '../../../../shared/models/settings';

const SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const RESULT: ElectricityReductionResult = { energyUse: 43800, energyCost: 5256, power: 5 };

function makeData(overrides: Partial<ElectricityReductionData> = {}): ElectricityReductionData {
  return {
    name: 'Equipment #1',
    operatingHours: 8760,
    electricityCost: 0.12,
    measurementMethod: 0,
    multimeterData: { numberOfPhases: 3, supplyVoltage: 480, averageCurrent: 10, powerFactor: 0.85 },
    nameplateData: { ratedMotorPower: 200, variableSpeedMotor: true, operationalFrequency: 50, lineFrequency: 60, motorAndDriveEfficiency: 100, loadFactor: 10 },
    powerMeterData: { power: 50 },
    otherMethodData: { energy: 400000 },
    units: 1,
    userSelectedHP: true,
    ...overrides,
  };
}

// real form building and validators so error messages reflect the actual rules
function makeRealService(): ElectricityReductionService {
  return new ElectricityReductionService(new UntypedFormBuilder(), {} as ConvertUnitsService, {} as StandaloneService);
}

describe('ElectricityReductionFormComponent', () => {
  let component: ElectricityReductionFormComponent;
  let fixture: ComponentFixture<ElectricityReductionFormComponent>;
  let service: jasmine.SpyObj<ElectricityReductionService>;

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  function texts(selector: string): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll(selector)).map((el: HTMLElement) => el.textContent.trim().replace(/\s+/g, ' '));
  }

  function errorFor(controlName: string): HTMLElement {
    const input = query(`[formControlName="${controlName}"]`);
    return input.closest('.form-group').querySelector('.alert-danger');
  }

  function setDirty(controlName: string, value: any) {
    component.form.controls[controlName].markAsDirty();
    component.form.controls[controlName].setValue(value);
    fixture.detectChanges();
  }

  function setMethod(method: number) {
    component.form.controls.measurementMethod.setValue(method);
    component.changeMeasurementMethod();
    fixture.detectChanges();
  }

  async function setup(data: ElectricityReductionData = makeData(), inputs: { [key: string]: any } = {}) {
    const realService = makeRealService();
    service = jasmine.createSpyObj<ElectricityReductionService>('ElectricityReductionService',
      ['getFormFromObj', 'setValidators', 'getObjFromForm', 'calculateIndividualEquipment']);
    service.getFormFromObj.and.callFake((obj: ElectricityReductionData) => realService.getFormFromObj(obj));
    service.setValidators.and.callFake((form: UntypedFormGroup) => realService.setValidators(form));
    service.getObjFromForm.and.callFake((form: UntypedFormGroup) => realService.getObjFromForm(form));
    service.calculateIndividualEquipment.and.returnValue(RESULT);

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [ElectricityReductionFormComponent],
      providers: [{ provide: ElectricityReductionService, useValue: service }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(ElectricityReductionFormComponent);
    component = fixture.componentInstance;
    const allInputs = { settings: SETTINGS, data, index: 0, isBaseline: true, selected: true, userSelectedHP: data.userSelectedHP, ...inputs };
    Object.keys(allInputs).forEach(key => fixture.componentRef.setInput(key, allInputs[key]));
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('builds the form from the data and calculates the individual result', async () => {
      const data = makeData();
      await setup(data);
      expect(service.getFormFromObj).toHaveBeenCalledWith(data);
      expect(component.form.controls.name.value).toBe('Equipment #1');
      expect(service.calculateIndividualEquipment).toHaveBeenCalledWith(jasmine.objectContaining({ name: 'Equipment #1' }), SETTINGS);
      expect(component.individualResults).toBe(RESULT);
    });

    it('uses a baseline id string', async () => {
      await setup(makeData(), { index: 2 });
      expect(component.idString).toBe('baseline_2');
      expect(query('#operatingHours_baseline_2')).not.toBeNull();
    });

    it('uses a modification id string', async () => {
      await setup(makeData(), { index: 1, isBaseline: false });
      expect(component.idString).toBe('modification_1');
    });

    it('disables the form when not selected', async () => {
      await setup(makeData(), { selected: false });
      expect(component.form.disabled).toBeTrue();
    });
  });

  describe('input changes', () => {
    it('disables and re-enables the form as selection changes', async () => {
      await setup();
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.form.disabled).toBeTrue();
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.form.enabled).toBeTrue();
    });

    it('patches userSelectedHP from the baseline and recalculates', async () => {
      await setup(makeData(), { isBaseline: false });
      const emitSpy = jasmine.createSpy('emitCalculate');
      component.emitCalculate.subscribe(emitSpy);
      fixture.componentRef.setInput('userSelectedHP', false);
      fixture.detectChanges();
      expect(component.form.controls.userSelectedHP.value).toBeFalse();
      expect(emitSpy).toHaveBeenCalledWith(jasmine.objectContaining({ userSelectedHP: false }));
    });
  });

  describe('template visibility: equipment name', () => {
    it('shows the name label and hides the name input by default', async () => {
      await setup();
      expect(query('label.bold')?.textContent).toContain('Equipment #1');
      expect(query('#equipmentName')).toBeNull();
    });

    it('shows the name input while editing and hides it when done', async () => {
      await setup();
      component.editEquipmentName();
      fixture.detectChanges();
      expect(query('#equipmentName')).not.toBeNull();
      expect(query('.btn-edit-name.fa-pencil')).toBeNull();
      component.doneEditingName();
      fixture.detectChanges();
      expect(query('#equipmentName')).toBeNull();
      expect(query('.btn-edit-name.fa-pencil')).not.toBeNull();
    });

    it('shows the name required error only when the dirty name is empty', async () => {
      await setup();
      component.editEquipmentName();
      fixture.detectChanges();
      const label = () => query('#equipmentName').closest('label');
      expect(label().querySelector('.alert-danger')).toBeNull();
      setDirty('name', '');
      expect(label().querySelector('.alert-danger').textContent).toContain('Please enter a name.');
      setDirty('name', 'Pump');
      expect(label().querySelector('.alert-danger')).toBeNull();
    });
  });

  describe('template visibility: measurement options', () => {
    it('renders one option per measurement method', async () => {
      await setup();
      expect(texts('[formControlName="measurementMethod"] option'))
        .toEqual(['Multimeter Reading', 'Nameplate Data', 'Power Meter Method', 'Offsheet / Other Method']);
    });
  });

  describe('template visibility: measurement method sections', () => {
    const methodCases = [
      { method: 0, visible: ['supplyVoltage', 'averageCurrent', 'powerFactor', 'units'], equipmentPower: true, energyReadout: true },
      { method: 1, visible: ['ratedMotorPower', 'variableSpeedMotor', 'lineFrequency', 'motorAndDriveEfficiency', 'loadFactor', 'units'], equipmentPower: true, energyReadout: true },
      { method: 2, visible: ['power', 'units'], equipmentPower: false, energyReadout: true },
      { method: 3, visible: ['energy'], equipmentPower: false, energyReadout: false },
    ];
    const methodFields = ['supplyVoltage', 'averageCurrent', 'powerFactor', 'ratedMotorPower', 'variableSpeedMotor',
      'lineFrequency', 'motorAndDriveEfficiency', 'loadFactor', 'power', 'units', 'energy'];

    methodCases.forEach(({ method, visible, equipmentPower, energyReadout }) => {
      it(`shows only the method ${method} fields`, async () => {
        await setup(makeData({ measurementMethod: method }));
        methodFields.forEach(field => {
          expect(!!query(`[formControlName="${field}"]`)).withContext(field).toBe(visible.includes(field));
        });
        const readouts = texts('.form-section .row .col-6.text-center span.small.bold');
        expect(readouts.some(t => t.endsWith(' kW'))).withContext('equipment power').toBe(equipmentPower);
        expect(readouts.some(t => t.endsWith(' kWh'))).withContext('energy readout').toBe(energyReadout);
      });
    });

    it('swaps sections when the measurement method changes', async () => {
      await setup();
      setMethod(3);
      expect(query('[formControlName="supplyVoltage"]')).toBeNull();
      expect(query('[formControlName="energy"]')).not.toBeNull();
    });

    it('renders the individual equipment power and energy', async () => {
      await setup();
      expect(texts('.form-section .row .col-6.text-center span.small.bold')).toEqual(['5 kW', '43,800 kWh']);
    });

    it('shows the number of phases toggle only for multimeter readings', async () => {
      await setup();
      expect(texts('.toggle-btn')).toEqual(['1', '3']);
      setMethod(2);
      expect(query('.toggle-btn')).toBeNull();
    });
  });

  describe('template visibility: multimeter warning', () => {
    const warningCases = [
      { isBaseline: false, warningMessage: 'Check power factor', shown: true },
      { isBaseline: true, warningMessage: 'Check power factor', shown: false },
      { isBaseline: false, warningMessage: undefined, shown: false },
    ];
    warningCases.forEach(({ isBaseline, warningMessage, shown }) => {
      it(`${shown ? 'shows' : 'hides'} the warning for isBaseline=${isBaseline}, message=${warningMessage}`, async () => {
        await setup(makeData(), { isBaseline, warningMessage });
        expect(!!query('.alert-warning')).toBe(shown);
        if (shown) {
          expect(query('.alert-warning').textContent.trim()).toBe(warningMessage);
        }
      });
    });

    it('hides the warning outside the multimeter method', async () => {
      await setup(makeData({ measurementMethod: 2 }), { isBaseline: false, warningMessage: 'Check power factor' });
      expect(query('.alert-warning')).toBeNull();
    });
  });

  describe('template visibility: nameplate fields', () => {
    const hpCases = [
      { userSelectedHP: true, link: 'Enter Rated Motor Power in kW', unit: 'hp' },
      { userSelectedHP: false, link: 'Enter Rated Motor Power in hp', unit: 'kW' },
    ];
    hpCases.forEach(({ userSelectedHP, link, unit }) => {
      it(`shows the ${unit} unit and matching toggle link when userSelectedHP is ${userSelectedHP}`, async () => {
        await setup(makeData({ measurementMethod: 1, userSelectedHP }));
        const group = query('[formControlName="ratedMotorPower"]').closest('.form-group');
        expect(texts('a.form-text')).toEqual([link]);
        expect(Array.from(group.querySelectorAll('.input-group-addon')).map(el => el.textContent.trim())).toEqual([unit]);
      });
    });

    it('hides the rated motor power toggle link on the modification', async () => {
      await setup(makeData({ measurementMethod: 1 }), { isBaseline: false });
      expect(query('a.form-text')).toBeNull();
      expect(query('[formControlName="ratedMotorPower"]').closest('.form-group').querySelector('.input-group-addon').textContent.trim()).toBe('hp');
    });

    it('toggles userSelectedHP and the displayed unit', async () => {
      await setup(makeData({ measurementMethod: 1, userSelectedHP: true }));
      const emitSpy = jasmine.createSpy('emitCalculate');
      component.emitCalculate.subscribe(emitSpy);
      component.toggleUserSelectedHP();
      fixture.detectChanges();
      expect(component.form.controls.userSelectedHP.value).toBeFalse();
      expect(texts('a.form-text')).toEqual(['Enter Rated Motor Power in hp']);
      expect(emitSpy).toHaveBeenCalledWith(jasmine.objectContaining({ userSelectedHP: false }));
    });

    it('shows operational frequency only for a variable speed motor', async () => {
      await setup(makeData({ measurementMethod: 1 }));
      expect(query('[formControlName="operationalFrequency"]')).not.toBeNull();
      component.form.controls.variableSpeedMotor.setValue(false);
      fixture.detectChanges();
      expect(query('[formControlName="operationalFrequency"]')).toBeNull();
    });
  });

  describe('template visibility: validation messages', () => {
    const errorCases: Array<{ method: number, control: string, value: any, message: string | null }> = [
      { method: 0, control: 'operatingHours', value: null, message: 'Value required.' },
      { method: 0, control: 'operatingHours', value: 9000, message: "Value can't be greater than 8760." },
      { method: 0, control: 'operatingHours', value: -1, message: "Value can't be less than 0." },
      { method: 0, control: 'operatingHours', value: 100, message: null },
      { method: 0, control: 'electricityCost', value: null, message: 'Value required.' },
      { method: 0, control: 'electricityCost', value: -1, message: "Value can't be less than 0." },
      { method: 0, control: 'electricityCost', value: 0.1, message: null },
      { method: 0, control: 'supplyVoltage', value: null, message: 'Value required.' },
      { method: 0, control: 'supplyVoltage', value: -1, message: "Value can't be less than 0." },
      { method: 0, control: 'supplyVoltage', value: 480, message: null },
      { method: 0, control: 'averageCurrent', value: null, message: 'Value required.' },
      { method: 0, control: 'averageCurrent', value: -1, message: "Value can't be less than 0." },
      { method: 0, control: 'averageCurrent', value: 5, message: null },
      { method: 0, control: 'powerFactor', value: null, message: 'Value required.' },
      { method: 0, control: 'powerFactor', value: 2, message: "Value can't be greater than 1." },
      { method: 0, control: 'powerFactor', value: 0.9, message: null },
      { method: 0, control: 'units', value: null, message: 'Value required.' },
      { method: 0, control: 'units', value: 0, message: "Value can't be less than 1." },
      { method: 0, control: 'units', value: 2, message: null },
      { method: 1, control: 'ratedMotorPower', value: null, message: 'Value required.' },
      { method: 1, control: 'ratedMotorPower', value: -1, message: "Value can't be less than 0." },
      { method: 1, control: 'ratedMotorPower', value: 100, message: null },
      { method: 1, control: 'operationalFrequency', value: null, message: 'Value required.' },
      { method: 1, control: 'operationalFrequency', value: -1, message: "Value can't be less than 0." },
      { method: 1, control: 'operationalFrequency', value: 50, message: null },
      { method: 1, control: 'motorAndDriveEfficiency', value: null, message: 'Value required.' },
      { method: 1, control: 'motorAndDriveEfficiency', value: -1, message: "Value can't be less than 0." },
      { method: 1, control: 'motorAndDriveEfficiency', value: 101, message: "Value can't be greater than 100." },
      { method: 1, control: 'motorAndDriveEfficiency', value: 90, message: null },
      { method: 1, control: 'loadFactor', value: null, message: 'Value required.' },
      { method: 1, control: 'loadFactor', value: -1, message: "Value can't be less than 0." },
      { method: 1, control: 'loadFactor', value: 101, message: "Value can't be greater than 100." },
      { method: 1, control: 'loadFactor', value: 75, message: null },
      { method: 2, control: 'power', value: null, message: 'Value required.' },
      { method: 2, control: 'power', value: -1, message: "Value can't be less than 0." },
      { method: 2, control: 'power', value: 10, message: null },
      { method: 3, control: 'energy', value: null, message: 'Value required.' },
      { method: 3, control: 'energy', value: -1, message: "Value can't be less than 0." },
      { method: 3, control: 'energy', value: 100, message: null },
    ];

    errorCases.forEach(({ method, control, value, message }) => {
      it(`${message ? 'shows "' + message + '"' : 'shows no error'} for ${control}=${value} (method ${method})`, async () => {
        await setup(makeData({ measurementMethod: method }));
        setDirty(control, value);
        const error = errorFor(control);
        if (message) {
          expect(Array.from(error.children).map(el => el.textContent.trim().replace(/\s+/g, ' '))).toEqual([message]);
        } else {
          expect(error).toBeNull();
        }
      });
    });

    // greaterThan(0) reports { greaterThan: 0 }, which the template's falsy check never renders
    it('shows an empty error container for powerFactor=0 (method 0)', async () => {
      await setup();
      setDirty('powerFactor', 0);
      const error = errorFor('powerFactor');
      expect(error).not.toBeNull();
      expect(error.children.length).toBe(0);
    });

    it('hides errors on a pristine invalid control', async () => {
      await setup(makeData({ operatingHours: 9000 }));
      expect(component.form.controls.operatingHours.invalid).toBeTrue();
      expect(errorFor('operatingHours')).toBeNull();
    });
  });

  describe('operating hours modal', () => {
    it('is hidden by default and shown when opened', async () => {
      await setup();
      expect(query('app-operating-hours-modal')).toBeNull();
      component.openOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
    });

    it('applies the operating hours, recalculates and closes', async () => {
      await setup();
      const emitSpy = jasmine.createSpy('emitCalculate');
      component.emitCalculate.subscribe(emitSpy);
      component.openOperatingHoursModal();
      fixture.detectChanges();
      const hours = { hoursPerYear: 4000 } as OperatingHours;
      component.updateOperatingHours(hours);
      fixture.detectChanges();
      expect(service.operatingHours).toBe(hours);
      expect(component.form.controls.operatingHours.value).toBe(4000);
      expect(emitSpy).toHaveBeenCalledWith(jasmine.objectContaining({ operatingHours: 4000 }));
      expect(query('app-operating-hours-modal')).toBeNull();
    });
  });

  describe('user actions', () => {
    it('calculate emits the form object and refreshes the individual result', async () => {
      await setup();
      const emitSpy = jasmine.createSpy('emitCalculate');
      component.emitCalculate.subscribe(emitSpy);
      const updated = { energyUse: 1, energyCost: 2, power: 3 };
      service.calculateIndividualEquipment.and.returnValue(updated);
      component.form.controls.units.setValue(3);
      component.calculate();
      fixture.detectChanges();
      expect(emitSpy).toHaveBeenCalledWith(jasmine.objectContaining({ units: 3 }));
      expect(component.individualResults).toBe(updated);
      expect(texts('.form-section .row .col-6.text-center span.small.bold')).toEqual(['3 kW', '1 kWh']);
    });

    it('changing the measurement method applies validators and recalculates', async () => {
      await setup();
      const emitSpy = jasmine.createSpy('emitCalculate');
      component.emitCalculate.subscribe(emitSpy);
      setMethod(2);
      expect(service.setValidators).toHaveBeenCalledWith(component.form);
      expect(emitSpy).toHaveBeenCalledWith(jasmine.objectContaining({ measurementMethod: 2 }));
    });

    it('sets the number of phases and recalculates', async () => {
      await setup();
      const emitSpy = jasmine.createSpy('emitCalculate');
      component.emitCalculate.subscribe(emitSpy);
      component.setNumberOfPhases(1);
      expect(component.form.controls.numberOfPhases.value).toBe(1);
      expect(emitSpy).toHaveBeenCalledWith(jasmine.objectContaining({ multimeterData: jasmine.objectContaining({ numberOfPhases: 1 }) }));
    });

    it('copies line frequency to operational frequency for a fixed speed motor', async () => {
      await setup(makeData({ measurementMethod: 1 }));
      component.form.controls.variableSpeedMotor.setValue(false);
      component.form.controls.lineFrequency.setValue(50);
      component.changeLineFrequency();
      expect(component.form.controls.operationalFrequency.value).toBe(50);
    });

    it('keeps operational frequency for a variable speed motor', async () => {
      await setup(makeData({ measurementMethod: 1 }));
      component.form.controls.operationalFrequency.setValue(40);
      component.form.controls.lineFrequency.setValue(50);
      component.changeLineFrequency();
      expect(component.form.controls.operationalFrequency.value).toBe(40);
    });

    it('emits the index when removing equipment', async () => {
      await setup(makeData(), { index: 3 });
      const removeSpy = jasmine.createSpy('remove');
      component.emitRemoveEquipment.subscribe(removeSpy);
      component.removeEquipment();
      expect(removeSpy).toHaveBeenCalledWith(3);
    });
  });
});
