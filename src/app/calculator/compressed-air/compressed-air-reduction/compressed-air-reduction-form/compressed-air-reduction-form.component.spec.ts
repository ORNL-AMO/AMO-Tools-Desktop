import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { CompressedAirReductionFormComponent } from './compressed-air-reduction-form.component';
import { CompressedAirReductionService } from '../compressed-air-reduction.service';
import { ConvertCompressedAirReductionService } from '../convert-compressed-air-reduction.service';
import { StandaloneService } from '../../../standalone.service';
import { Settings } from '../../../../shared/models/settings';
import { OperatingHours } from '../../../../shared/models/operations';
import { CompressedAirReductionData, CompressedAirReductionResult, CompressedAirReductionResults } from '../../../../shared/models/standalone';

function makeData(overrides: Partial<CompressedAirReductionData> = {}): CompressedAirReductionData {
  return {
    name: 'Equipment #1',
    hoursPerYear: 8760,
    utilityType: 1,
    utilityCost: 0.066,
    compressedAirCost: 0.12,
    electricityCost: 0.066,
    measurementMethod: 0,
    flowMeterMethodData: { meterReading: 0.2 },
    bagMethodData: { bagVolume: 3.92, operatingTime: 0, bagFillTime: 80 },
    pressureMethodData: { nozzleType: 0, numberOfNozzles: 3, supplyPressure: 80 },
    otherMethodData: { consumption: 1750 },
    compressorElectricityData: { compressorControl: 100, compressorControlAdjustment: 30, compressorSpecificPowerControl: 0, compressorSpecificPower: 16 },
    units: 1,
    ...overrides,
  };
}

function makeResult(flowRate: number, singleNozzleFlowRate: number = 0): CompressedAirReductionResult {
  return { energyUse: 0, energyCost: 0, flowRate: flowRate, singleNozzleFlowRate: singleNozzleFlowRate, consumption: 0 };
}

function makeResults(baselineFlowRates: Array<number>, modificationFlowRates: Array<number> = []): CompressedAirReductionResults {
  return {
    baselineResults: baselineFlowRates.map(flowRate => makeResult(flowRate, flowRate / 2)),
    modificationResults: modificationFlowRates.map(flowRate => makeResult(flowRate, flowRate / 2)),
    baselineAggregateResults: makeResult(0),
    modificationAggregateResults: makeResult(0),
    annualEnergySavings: 0,
    annualCostSavings: 0,
    annualFlowRateReduction: 0,
    annualConsumptionReduction: 0,
  };
}

interface FormInputs {
  data?: CompressedAirReductionData;
  index?: number;
  isBaseline?: boolean;
  selected?: boolean;
  unitsOfMeasure?: string;
}

describe('CompressedAirReductionFormComponent', () => {
  let component: CompressedAirReductionFormComponent;
  let fixture: ComponentFixture<CompressedAirReductionFormComponent>;
  let service: CompressedAirReductionService;
  let convertSpy: jasmine.SpyObj<ConvertCompressedAirReductionService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function input(controlName: string): HTMLElement | null {
    return query(`[formControlName="${controlName}"]`);
  }

  function normalize(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
  }

  function unitsText(controlName: string): Array<string> {
    return Array.from(input(controlName).parentElement.querySelectorAll('span.units:not(.op-hour-addon)'))
      .map((span: HTMLElement) => normalize(span.textContent));
  }

  function errorText(controlName: string): string | null {
    const container = input(controlName).closest('.form-group') ?? input(controlName).closest('label');
    const error = container.querySelector('.alert-danger');
    return error ? normalize(error.textContent) : null;
  }

  function rowValue(label: string): string | null {
    const row = Array.from(fixture.nativeElement.querySelectorAll('.row'))
      .find((element: HTMLElement) => normalize(element.querySelector('label').textContent) === label) as HTMLElement;
    return row ? normalize(row.querySelector('.col-6.text-center').textContent) : null;
  }

  function sections(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('form > .form-section'));
  }

  function createComponent(inputs: FormInputs = {}): void {
    const data = inputs.data ?? makeData();
    fixture = TestBed.createComponent(CompressedAirReductionFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: inputs.unitsOfMeasure ?? 'Imperial' } as Settings);
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('index', inputs.index ?? 0);
    fixture.componentRef.setInput('isBaseline', inputs.isBaseline ?? true);
    fixture.componentRef.setInput('selected', inputs.selected ?? true);
    fixture.componentRef.setInput('utilityType', data.utilityType);
    fixture.componentRef.setInput('compressorControl', data.compressorElectricityData.compressorControl);
    fixture.componentRef.setInput('compressorControlAdjustment', data.compressorElectricityData.compressorControlAdjustment);
    fixture.componentRef.setInput('compressorSpecificPowerControl', data.compressorElectricityData.compressorSpecificPowerControl);
    fixture.componentRef.setInput('compressorSpecificPower', data.compressorElectricityData.compressorSpecificPower);
    fixture.detectChanges();
  }

  function setControl(controlName: string, value: any): void {
    component.form.controls[controlName].setValue(value);
    component.form.controls[controlName].markAsDirty();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    convertSpy = jasmine.createSpyObj('ConvertCompressedAirReductionService', ['convertSpecificPowerToMetric', 'roundVal']);
    convertSpy.convertSpecificPowerToMetric.and.callFake((value: number) => value * 10);
    convertSpy.roundVal.and.callFake((value: number) => Math.round(value * 100) / 100);
    const standaloneSpy = jasmine.createSpyObj('StandaloneService', ['compressedAirReduction']);

    await TestBed.configureTestingModule({
      declarations: [CompressedAirReductionFormComponent],
      imports: [ReactiveFormsModule],
      providers: [
        CompressedAirReductionService,
        { provide: ConvertCompressedAirReductionService, useValue: convertSpy },
        { provide: StandaloneService, useValue: standaloneSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    service = TestBed.inject(CompressedAirReductionService);
    // The flow rate rows read the individual results, which the parent always calculates before the forms render.
    service.compressedAirResults.next(makeResults([10, 20], [30, 40]));
  });

  describe('initialization', () => {
    it('builds the form from the data with the service', () => {
      spyOn(service, 'getFormFromObj').and.callThrough();
      const data = makeData();
      createComponent({ data: data, index: 1, isBaseline: true });
      expect(service.getFormFromObj).toHaveBeenCalledWith(data, 1, true);
      expect(component.form.controls.name.value).toBe('Equipment #1');
    });

    it('builds a baseline id string', () => {
      createComponent({ index: 1, isBaseline: true });
      expect(component.idString).toBe('baseline_1');
    });

    it('builds a modification id string', () => {
      createComponent({ index: 1, isBaseline: false });
      expect(component.idString).toBe('modification_1');
    });

    it('upgrades the legacy nozzle type 12 to 11', () => {
      const data = makeData({ pressureMethodData: { nozzleType: 12, numberOfNozzles: 3, supplyPressure: 80 } });
      createComponent({ data: data });
      expect(data.pressureMethodData.nozzleType).toBe(11);
      expect(component.form.controls.nozzleType.value).toBe(11);
    });

    it('flags a custom compressor control', () => {
      createComponent({ data: makeData({ compressorElectricityData: { compressorControl: 8, compressorControlAdjustment: 25, compressorSpecificPowerControl: 0, compressorSpecificPower: 16 } }) });
      expect(component.compressorCustomControl).toBeTrue();
    });

    it('does not flag a standard compressor control', () => {
      createComponent();
      expect(component.compressorCustomControl).toBeFalse();
    });

    it('disables the form when not selected', () => {
      createComponent({ selected: false });
      expect(component.form.disabled).toBeTrue();
    });

    it('keeps the form enabled when selected', () => {
      createComponent({ selected: true });
      expect(component.form.controls.name.enabled).toBeTrue();
    });
  });

  describe('results subscription', () => {
    it('picks the baseline result at its index', () => {
      createComponent({ index: 1, isBaseline: true });
      expect(component.individualResults.flowRate).toBe(20);
    });

    it('picks the modification result at its index', () => {
      createComponent({ index: 1, isBaseline: false });
      expect(component.individualResults.flowRate).toBe(40);
    });

    it('keeps the previous result when there is none at its index', () => {
      createComponent({ index: 1, isBaseline: true });
      service.compressedAirResults.next(makeResults([50]));
      expect(component.individualResults.flowRate).toBe(20);
    });

    it('ignores an undefined emission', () => {
      createComponent();
      service.compressedAirResults.next(undefined);
      expect(component.individualResults.flowRate).toBe(10);
    });

    it('renders updated results when the service emits again', () => {
      createComponent();
      expect(rowValue('Flow Rate')).toBe('10 scfm');
      service.compressedAirResults.next(makeResults([15]));
      fixture.detectChanges();
      expect(rowValue('Flow Rate')).toBe('15 scfm');
    });
  });

  describe('input changes', () => {
    beforeEach(() => {
      createComponent();
    });

    it('patches the utility type', () => {
      fixture.componentRef.setInput('utilityType', 0);
      fixture.detectChanges();
      expect(component.form.controls.utilityType.value).toBe(0);
    });

    it('patches the compressor control adjustment', () => {
      fixture.componentRef.setInput('compressorControlAdjustment', 55);
      fixture.detectChanges();
      expect(component.form.controls.compressorControlAdjustment.value).toBe(55);
    });

    it('patches the compressor control and flags custom', () => {
      fixture.componentRef.setInput('compressorControl', 8);
      fixture.detectChanges();
      expect(component.form.controls.compressorControl.value).toBe(8);
      expect(component.compressorCustomControl).toBeTrue();
      fixture.componentRef.setInput('compressorControl', 101);
      fixture.detectChanges();
      expect(component.compressorCustomControl).toBeFalse();
    });

    it('patches the compressor type and specific power', () => {
      fixture.componentRef.setInput('compressorSpecificPowerControl', 2);
      fixture.componentRef.setInput('compressorSpecificPower', 23);
      fixture.detectChanges();
      expect(component.form.controls.compressorSpecificPowerControl.value).toBe(2);
      expect(component.form.controls.compressorSpecificPower.value).toBe(23);
    });

    it('disables the form when deselected', () => {
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.form.disabled).toBeTrue();
    });
  });

  describe('selection enabling', () => {
    function reselect(): void {
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
    }

    it('enables every control for the first baseline equipment', () => {
      createComponent({ index: 0, isBaseline: true });
      reselect();
      expect(component.form.controls.utilityType.enabled).toBeTrue();
      expect(component.form.controls.compressorControl.enabled).toBeTrue();
    });

    it('keeps the utility type disabled for later equipment', () => {
      createComponent({ index: 1, isBaseline: true });
      reselect();
      expect(component.form.controls.name.enabled).toBeTrue();
      expect(component.form.controls.utilityType.disabled).toBeTrue();
      expect(component.form.controls.compressorControl.enabled).toBeTrue();
    });

    it('keeps the compressor controls disabled for a modification', () => {
      createComponent({ index: 0, isBaseline: false });
      reselect();
      expect(component.form.controls.name.enabled).toBeTrue();
      expect(component.form.controls.compressorControl.disabled).toBeTrue();
      expect(component.form.controls.compressorControlAdjustment.disabled).toBeTrue();
      expect(component.form.controls.compressorSpecificPowerControl.disabled).toBeTrue();
      expect(component.form.controls.compressorSpecificPower.enabled).toBeTrue();
    });
  });

  describe('user actions', () => {
    let emitted: Array<CompressedAirReductionData>;

    beforeEach(() => {
      createComponent();
      emitted = [];
      component.emitCalculate.subscribe(value => emitted.push(value));
    });

    it('calculate emits the data built from the form', () => {
      component.form.controls.hoursPerYear.setValue(4000);
      component.calculate();
      expect(emitted.length).toBe(1);
      expect(emitted[0].hoursPerYear).toBe(4000);
      expect(emitted[0]).toEqual(service.getObjFromForm(component.form));
    });

    it('removeEquipment emits the index', () => {
      const removed: Array<number> = [];
      component.emitRemoveEquipment.subscribe(value => removed.push(value));
      component.removeEquipment();
      expect(removed).toEqual([0]);
    });

    it('focusField emits the field name', () => {
      const fields: Array<string> = [];
      component.emitChangeField.subscribe(value => fields.push(value));
      component.focusField('operationHours');
      expect(fields).toEqual(['operationHours']);
    });

    it('changeUtilityType and changeMeasurementMethod reset validators and calculate', () => {
      spyOn(service, 'setValidators').and.callThrough();
      component.changeUtilityType();
      component.changeMeasurementMethod();
      expect(service.setValidators).toHaveBeenCalledTimes(2);
      expect(emitted.length).toBe(2);
    });

    it('updateOperatingHours stores the hours, patches the form, calculates, and closes the modal', () => {
      const hours = { hoursPerYear: 2000 } as OperatingHours;
      component.openOperatingHoursModal();
      component.updateOperatingHours(hours);
      expect(service.operatingHours).toBe(hours);
      expect(component.form.controls.hoursPerYear.value).toBe(2000);
      expect(emitted[0].hoursPerYear).toBe(2000);
      expect(component.showOperatingHoursModal).toBeFalse();
    });
  });

  describe('changeCompressorControl', () => {
    beforeEach(() => {
      createComponent();
      spyOn(service, 'setValidators').and.callThrough();
    });

    it('patches the standard adjustment for a standard control', () => {
      component.form.controls.compressorControl.setValue(103);
      component.changeCompressorControl();
      expect(component.form.controls.compressorControlAdjustment.value).toBe(48);
      expect(component.compressorCustomControl).toBeFalse();
      expect(service.setValidators).toHaveBeenCalledWith(component.form);
    });

    it('switches to custom when the custom control is chosen', () => {
      component.form.controls.compressorControl.setValue(8);
      component.changeCompressorControl();
      expect(component.compressorCustomControl).toBeTrue();
      expect(component.form.controls.compressorControlAdjustment.value).toBe(0);
    });

    it('switches back from custom to a standard control', () => {
      component.form.controls.compressorControl.setValue(8);
      component.changeCompressorControl();
      component.form.controls.compressorControl.setValue(106);
      component.changeCompressorControl();
      expect(component.compressorCustomControl).toBeFalse();
      expect(component.form.controls.compressorControlAdjustment.value).toBe(74);
    });

    it('remembers a valid custom adjustment', () => {
      component.form.controls.compressorControl.setValue(8);
      component.changeCompressorControl();
      component.form.controls.compressorControlAdjustment.setValue(45);
      component.changeCompressorControl();
      expect(component.compressorControls[11].adjustment).toBe(45);
    });

    it('emits a calculation', () => {
      const emitted: Array<CompressedAirReductionData> = [];
      component.emitCalculate.subscribe(value => emitted.push(value));
      component.form.controls.compressorControl.setValue(103);
      component.changeCompressorControl();
      expect(emitted[0].compressorElectricityData.compressorControlAdjustment).toBe(48);
    });
  });

  describe('changeCompressorType', () => {
    it('patches the imperial specific power for a standard type', () => {
      createComponent();
      component.form.controls.compressorSpecificPowerControl.setValue(1);
      component.changeCompressorType();
      expect(component.form.controls.compressorSpecificPower.value).toBe(20);
      expect(component.compressorCustomSpecificPower).toBeFalse();
    });

    it('converts the specific power for metric settings', () => {
      createComponent({ unitsOfMeasure: 'Metric' });
      component.form.controls.compressorSpecificPowerControl.setValue(1);
      component.changeCompressorType();
      expect(convertSpy.convertSpecificPowerToMetric).toHaveBeenCalledWith(0.2);
      expect(component.form.controls.compressorSpecificPower.value).toBe(2);
    });

    it('switches to custom when the custom type is chosen', () => {
      createComponent();
      component.form.controls.compressorSpecificPowerControl.setValue(4);
      component.changeCompressorType();
      expect(component.compressorCustomSpecificPower).toBeTrue();
      expect(component.form.controls.compressorSpecificPower.value).toBe(0);
    });

    it('switches back from custom to a standard type', () => {
      createComponent();
      component.form.controls.compressorSpecificPowerControl.setValue(4);
      component.changeCompressorType();
      component.form.controls.compressorSpecificPowerControl.setValue(3);
      component.changeCompressorType();
      expect(component.compressorCustomSpecificPower).toBeFalse();
      expect(component.form.controls.compressorSpecificPower.value).toBe(21);
    });

    it('remembers a custom specific power', () => {
      createComponent();
      component.form.controls.compressorSpecificPowerControl.setValue(4);
      component.changeCompressorType();
      component.form.controls.compressorSpecificPower.setValue(18);
      component.changeCompressorType();
      expect(component.compressorSpecificPowerControls[4].specificPower).toBe(18);
    });
  });

  describe('template visibility', () => {
    describe('equipment name', () => {
      it('shows the name label and hides the name input by default', () => {
        createComponent();
        expect(query('.fa-pencil')).not.toBeNull();
        expect(query('label.group-label').textContent).toContain('Equipment #1');
        expect(input('name')).toBeNull();
      });

      it('shows the name input and hides the label while editing', () => {
        createComponent();
        component.editEquipmentName();
        fixture.detectChanges();
        expect(query('.fa-pencil')).toBeNull();
        expect(input('name')).not.toBeNull();
        component.doneEditingName();
        fixture.detectChanges();
        expect(input('name')).toBeNull();
      });

      it('shows the name required error only once edited', () => {
        createComponent();
        component.editEquipmentName();
        fixture.detectChanges();
        expect(errorText('name')).toBeNull();
        setControl('name', '');
        expect(errorText('name')).toBe('Please enter a name.');
      });

      it('hides the remove icon for the first equipment', () => {
        createComponent({ index: 0 });
        expect(query('.fa-times-circle-o')).toBeNull();
      });

      it('shows the remove icon for later equipment', () => {
        createComponent({ index: 1 });
        expect(query('.fa-times-circle-o')).not.toBeNull();
      });
    });

    describe('utility cost', () => {
      it('shows the compressed air cost and hides the electricity cost for compressed air', () => {
        createComponent({ data: makeData({ utilityType: 0 }) });
        expect(input('compressedAirCost')).not.toBeNull();
        expect(input('electricityCost')).toBeNull();
      });

      it('shows the electricity cost and hides the compressed air cost for electricity', () => {
        createComponent({ data: makeData({ utilityType: 1 }) });
        expect(input('electricityCost')).not.toBeNull();
        expect(input('compressedAirCost')).toBeNull();
        expect(unitsText('electricityCost')).toEqual(['$/kWh']);
      });

      it('shows the imperial compressed air cost unit', () => {
        createComponent({ data: makeData({ utilityType: 0 }), unitsOfMeasure: 'Imperial' });
        expect(unitsText('compressedAirCost')).toEqual(['$/scf']);
      });

      it('shows the metric compressed air cost unit', () => {
        createComponent({ data: makeData({ utilityType: 0 }), unitsOfMeasure: 'Metric' });
        expect(unitsText('compressedAirCost')).toEqual(['$/m3']);
      });

      it('renders one option per utility type', () => {
        createComponent();
        expect(Array.from(input('utilityType').querySelectorAll('option')).map((option: HTMLElement) => option.textContent.trim()))
          .toEqual(['Compressed Air', 'Electricity']);
      });
    });

    describe('measurement method sections', () => {
      // measurement method -> the inputs only its section renders
      const METHOD_INPUTS: Array<[method: number, inputs: Array<string>]> = [
        [0, ['meterReading']],
        [1, ['bagVolume', 'bagFillTime']],
        [2, ['nozzleType', 'numberOfNozzles', 'supplyPressure']],
        [3, ['consumption']],
      ];
      const ALL_METHOD_INPUTS = METHOD_INPUTS.flatMap(([, inputs]) => inputs);

      METHOD_INPUTS.forEach(([method, inputs]) => {
        it(`shows only the method ${method} inputs`, () => {
          createComponent({ data: makeData({ measurementMethod: method }) });
          ALL_METHOD_INPUTS.forEach(name => {
            expect(input(name) !== null).withContext(name).toBe(inputs.includes(name));
          });
        });
      });

      it('renders one option per measurement method', () => {
        createComponent();
        expect(input('measurementMethod').querySelectorAll('option').length).toBe(4);
      });

      it('renders one option per nozzle type', () => {
        createComponent({ data: makeData({ measurementMethod: 2 }) });
        expect(input('nozzleType').querySelectorAll('option').length).toBe(12);
      });

      it('shows the flow rate and number of units for the flow meter method', () => {
        createComponent({ data: makeData({ measurementMethod: 0 }) });
        expect(rowValue('Flow Rate')).toBe('10 scfm');
        expect(input('units')).not.toBeNull();
      });

      it('shows the flow rate but hides the number of units for the pressure method', () => {
        createComponent({ data: makeData({ measurementMethod: 2 }) });
        expect(rowValue('Flow Rate')).toBe('10 scfm');
        expect(rowValue('Nozzle Flow Rate')).toBe('5 scfm');
        expect(input('units')).toBeNull();
      });

      it('hides the flow rate and number of units for the offsheet method', () => {
        createComponent({ data: makeData({ measurementMethod: 3 }) });
        expect(rowValue('Flow Rate')).toBeNull();
        expect(input('units')).toBeNull();
      });

      it('switches the rendered section when the method changes', () => {
        createComponent({ data: makeData({ measurementMethod: 0 }) });
        setControl('measurementMethod', 1);
        expect(input('meterReading')).toBeNull();
        expect(input('bagVolume')).not.toBeNull();
      });

      // control, method, imperial unit, metric unit
      const UNIT_CASES: Array<[control: string, method: number, imperial: string, metric: string]> = [
        ['meterReading', 0, 'scfm', 'm3/min'],
        ['bagVolume', 1, 'gal', 'L'],
        ['supplyPressure', 2, 'psig', 'barg'],
        ['consumption', 3, 'kscf/yr', 'm3/yr'],
      ];
      UNIT_CASES.forEach(([control, method, imperial, metric]) => {
        it(`shows the imperial ${control} unit`, () => {
          createComponent({ data: makeData({ measurementMethod: method }), unitsOfMeasure: 'Imperial' });
          expect(unitsText(control)).toEqual([imperial]);
        });

        it(`shows the metric ${control} unit`, () => {
          createComponent({ data: makeData({ measurementMethod: method }), unitsOfMeasure: 'Metric' });
          expect(unitsText(control)).toEqual([metric]);
        });
      });

      it('shows the metric flow rate units', () => {
        createComponent({ data: makeData({ measurementMethod: 2 }), unitsOfMeasure: 'Metric' });
        expect(rowValue('Flow Rate')).toBe('10 m3/min');
        expect(rowValue('Nozzle Flow Rate')).toBe('5 m3/min');
      });
    });

    describe('validation messages', () => {
      // control, measurement method, utility type, invalid value, expected message
      const ERROR_CASES: Array<[control: string, method: number, utility: number, value: any, message: string]> = [
        ['hoursPerYear', 0, 1, null, 'Value required.'],
        ['hoursPerYear', 0, 1, 9000, "Value can't be greater than 8760."],
        ['hoursPerYear', 0, 1, -1, "Value can't be less than 0."],
        ['compressedAirCost', 0, 0, null, 'Value required.'],
        ['compressedAirCost', 0, 0, -1, "Value can't be less than 0."],
        ['electricityCost', 0, 1, null, 'Value required.'],
        ['electricityCost', 0, 1, -1, "Value can't be less than 0."],
        ['meterReading', 0, 1, null, 'Value required.'],
        ['meterReading', 0, 1, -1, "Value can't be less than 0."],
        ['bagVolume', 1, 1, null, 'Value required.'],
        // The greaterThan error value is the 0 threshold, which is falsy, so its message never renders.
        ['bagVolume', 1, 1, 0, ''],
        ['bagFillTime', 1, 1, null, 'Value required.'],
        ['bagFillTime', 1, 1, 0, ''],
        ['numberOfNozzles', 2, 1, null, 'Value required.'],
        ['numberOfNozzles', 2, 1, 0, "Value can't be less than 1."],
        ['supplyPressure', 2, 1, null, 'Value required.'],
        ['supplyPressure', 2, 1, -1, "Value can't be less than 0."],
        ['consumption', 3, 1, null, 'Value required.'],
        ['consumption', 3, 1, -1, "Value can't be less than 0."],
        ['units', 0, 1, null, 'Value required.'],
        ['units', 0, 1, -1, "Value can't be less than 0."],
      ];

      ERROR_CASES.forEach(([control, method, utility, value, message]) => {
        it(`shows "${message}" for ${control} = ${value}`, () => {
          createComponent({ data: makeData({ measurementMethod: method, utilityType: utility }) });
          expect(errorText(control)).toBeNull();
          setControl(control, value);
          expect(errorText(control)).toBe(message);
        });
      });

      it('hides an invalid value that was not edited by the user', () => {
        createComponent();
        component.form.controls.hoursPerYear.setValue(null);
        fixture.detectChanges();
        expect(errorText('hoursPerYear')).toBeNull();
      });

      const CUSTOM_CONTROL = { compressorControl: 8, compressorControlAdjustment: 25, compressorSpecificPowerControl: 4, compressorSpecificPower: 16 };
      const CUSTOM_ERROR_CASES: Array<[control: string, value: any, message: string]> = [
        ['compressorControlAdjustment', null, 'Value required.'],
        ['compressorControlAdjustment', 101, "Value can't be greater than 100."],
        ['compressorControlAdjustment', -1, "Value can't be less than 0."],
        ['compressorSpecificPower', null, 'Value required.'],
        ['compressorSpecificPower', -1, "Value can't be less than 0."],
      ];

      CUSTOM_ERROR_CASES.forEach(([control, value, message]) => {
        it(`shows "${message}" for custom ${control} = ${value}`, () => {
          createComponent({ data: makeData({ compressorElectricityData: { ...CUSTOM_CONTROL } }) });
          component.compressorCustomSpecificPower = true;
          fixture.detectChanges();
          expect(errorText(control)).toBeNull();
          setControl(control, value);
          expect(errorText(control)).toBe(message);
        });
      });
    });

    describe('electricity section', () => {
      it('hides the compressor fields for compressed air', () => {
        createComponent({ data: makeData({ utilityType: 0 }) });
        expect(input('compressorControl')).toBeNull();
        expect(input('compressorSpecificPowerControl')).toBeNull();
      });

      it('shows the compressor fields for electricity', () => {
        createComponent({ data: makeData({ utilityType: 1 }) });
        expect(input('compressorControl')).not.toBeNull();
        expect(input('compressorSpecificPowerControl').querySelectorAll('option').length).toBe(5);
      });

      it('shows the read-only adjustment for a standard control', () => {
        createComponent();
        expect(rowValue('Compressor Control Adjustment')).toBe('30 %');
        expect(input('compressorControlAdjustment')).toBeNull();
      });

      it('shows the adjustment input for a custom control', () => {
        createComponent({ data: makeData({ compressorElectricityData: { compressorControl: 8, compressorControlAdjustment: 25, compressorSpecificPowerControl: 0, compressorSpecificPower: 16 } }) });
        expect(rowValue('Compressor Control Adjustment')).toBeNull();
        expect(input('compressorControlAdjustment')).not.toBeNull();
        expect(unitsText('compressorControlAdjustment')).toEqual(['%']);
      });

      it('shows the read-only imperial specific power for a baseline standard type', () => {
        createComponent({ isBaseline: true });
        expect(rowValue('Compressor Specific Power')).toBe('16 kW/(100 scfm)');
        expect(input('compressorSpecificPower')).toBeNull();
      });

      it('shows the read-only metric specific power for a baseline standard type', () => {
        createComponent({ isBaseline: true, unitsOfMeasure: 'Metric' });
        expect(rowValue('Compressor Specific Power')).toBe('16 kW/(m3/min)');
      });

      it('shows the specific power input for a baseline custom type', () => {
        createComponent({ isBaseline: true });
        component.compressorCustomSpecificPower = true;
        fixture.detectChanges();
        expect(rowValue('Compressor Specific Power')).toBeNull();
        expect(unitsText('compressorSpecificPower')).toEqual(['kW/(100 scfm)']);
      });

      it('shows the metric specific power input unit for a baseline custom type', () => {
        createComponent({ isBaseline: true, unitsOfMeasure: 'Metric' });
        component.compressorCustomSpecificPower = true;
        fixture.detectChanges();
        expect(unitsText('compressorSpecificPower')).toEqual(['kW/(m3/min)']);
      });

      it('shows that the specific power is calculated from baseline for a modification', () => {
        createComponent({ isBaseline: false });
        expect(rowValue('Compressor Specific Power')).toBe('Calculated using baseline');
        component.compressorCustomSpecificPower = true;
        fixture.detectChanges();
        expect(input('compressorSpecificPower')).toBeNull();
      });

      it('marks the flow rate block as a form section only for electricity', () => {
        createComponent({ data: makeData({ utilityType: 0 }) });
        const compressedAirCount = sections().length;
        fixture.destroy();
        createComponent({ data: makeData({ utilityType: 1 }) });
        expect(sections().length).toBe(compressedAirCount + 1);
      });
    });

    describe('operating hours modal', () => {
      it('hides the modal by default', () => {
        createComponent();
        expect(query('app-operating-hours-modal')).toBeNull();
      });

      it('shows the modal once opened and hides it once closed', () => {
        createComponent();
        component.openOperatingHoursModal();
        fixture.detectChanges();
        expect(query('app-operating-hours-modal')).not.toBeNull();
        component.closeOperatingHoursModal();
        fixture.detectChanges();
        expect(query('app-operating-hours-modal')).toBeNull();
      });
    });
  });

  describe('destroy', () => {
    it('stops updating the individual results after destroy', () => {
      createComponent();
      fixture.destroy();
      service.compressedAirResults.next(makeResults([99]));
      expect(component.individualResults.flowRate).toBe(10);
    });
  });
});
