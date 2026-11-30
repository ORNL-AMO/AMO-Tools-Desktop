import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SystemCapacityFormComponent } from './system-capacity-form.component';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { AirSystemCapacityInput, AirSystemCapacityOutput } from '../../../../shared/models/standalone';
import { Settings } from '../../../../shared/models/settings';
import { metricSizesConstant, standardSizesConstant } from '../../compressed-air-constants';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;
const OTHER_SETTINGS = { unitsOfMeasure: 'Custom' } as Settings;
const GAL_PER_FT3 = 7.48052;

function makeInput(): AirSystemCapacityInput {
  return {
    receiverCapacities: [400, 660],
    leakRateInput: { airPressureIn: 100, airPressureOut: 50, dischargeTime: 1, atmosphericPressure: 14.7 },
    customPipes: [],
    allPipes: [
      { pipeSize: 'oneHalf', customPipeSize: 0, pipeLength: 100 },
      { pipeSize: 'CUSTOM', customPipeSize: 5, pipeLength: 200 },
    ]
  } as AirSystemCapacityInput;
}

function makeOutput(total: number = GAL_PER_FT3 * 300, leakRate: number = 12.5): AirSystemCapacityOutput {
  return {
    totalPipeVolume: GAL_PER_FT3 * 100,
    totalReceiverVolume: GAL_PER_FT3 * 200,
    totalCapacityOfCompressedAirSystem: total,
    receiverCapacities: [],
    leakRate: leakRate
  } as AirSystemCapacityOutput;
}

function makeEmptyOutput(): AirSystemCapacityOutput {
  return {
    totalPipeVolume: 0,
    totalReceiverVolume: 0,
    totalCapacityOfCompressedAirSystem: 0,
    receiverCapacities: [],
    leakRate: 0
  } as AirSystemCapacityOutput;
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('SystemCapacityFormComponent', () => {
  let component: SystemCapacityFormComponent;
  let fixture: ComponentFixture<SystemCapacityFormComponent>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function queryAll(selector: string): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll(selector));
  }

  function getUnits(inputId: string): Array<string> {
    const group = query(`#${inputId}`).closest('.input-group');
    return Array.from(group.querySelectorAll('.units')).map((el: HTMLElement) => normalize(el.textContent));
  }

  function getHeaderUnits(): Array<string> {
    return queryAll('.form-section:first-of-type > .form-group label span').map(el => normalize(el.textContent));
  }

  // Result groups: pipe volume, receiver volume, total capacity, then leak rate.
  function getResultTexts(): Array<string> {
    return queryAll('.text-center.small').map(el => normalize(el.textContent));
  }

  function createComponent(settings: Settings = IMPERIAL_SETTINGS, inputs: AirSystemCapacityInput = makeInput(),
    outputs: AirSystemCapacityOutput = makeOutput()): void {
    fixture = TestBed.createComponent(SystemCapacityFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('inputs', inputs);
    fixture.componentRef.setInput('outputs', outputs);
    fixture.detectChanges();
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [SystemCapacityFormComponent],
      providers: [ConvertUnitsService],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('uses the standard pipe sizes for non-metric settings', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(component.pipeSizeOptions).toEqual(standardSizesConstant);
    });

    it('uses the metric pipe sizes for metric settings', () => {
      createComponent(METRIC_SETTINGS);
      expect(component.pipeSizeOptions).toEqual(metricSizesConstant);
    });

    it('adds a default pipe when the inputs have no pipes', () => {
      const inputs = makeInput();
      inputs.allPipes = undefined;
      createComponent(IMPERIAL_SETTINGS, inputs);
      expect(component.inputs.allPipes).toEqual([{ pipeSize: standardSizesConstant[1].size, customPipeSize: 0, pipeLength: 0 }]);
      expect(queryAll('select[id^="pipe_size_"]').length).toBe(1);
    });

    it('renders one option per pipe size in each pipe dropdown', () => {
      createComponent();
      const options = Array.from(query('#pipe_size_0').querySelectorAll('option')).map((el: HTMLElement) => normalize(el.textContent));
      expect(options).toEqual(standardSizesConstant.map(size => size.display));
    });
  });

  describe('ngOnChanges', () => {
    it('sets the cubic feet results for Imperial settings', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(component.outputs.totalPipeVolumeCubicFeet).toBeCloseTo(100, 3);
      expect(component.outputs.totalReceiverVolumeCubicFeet).toBeCloseTo(200, 3);
      expect(component.outputs.totalCapacityOfCompressedAirSystemCubicFeet).toBeCloseTo(300, 3);
    });

    it('does not set the cubic feet results for Metric settings', () => {
      createComponent(METRIC_SETTINGS);
      expect(component.outputs.totalPipeVolumeCubicFeet).toBeUndefined();
    });

    it('updates the cubic feet results when the outputs change', () => {
      createComponent(IMPERIAL_SETTINGS);
      fixture.componentRef.setInput('outputs', makeOutput(GAL_PER_FT3 * 50));
      fixture.detectChanges();
      expect(component.outputs.totalCapacityOfCompressedAirSystemCubicFeet).toBeCloseTo(50, 3);
    });
  });

  describe('pipes', () => {
    it('renders one row per pipe', () => {
      createComponent();
      expect(queryAll('select[id^="pipe_size_"]').map(el => el.id)).toEqual(['pipe_size_0', 'pipe_size_1']);
      expect(queryAll('input[id^="pipe_length_"]').map(el => el.id)).toEqual(['pipe_length_0', 'pipe_length_1']);
    });

    it('shows the custom size input only for a custom pipe', () => {
      createComponent();
      expect(query('#custom_pipe_size_0')).toBeNull();
      expect(query('#custom_pipe_size_1')).not.toBeNull();
    });

    it('shows the custom size input after a pipe changes to custom', () => {
      createComponent();
      component.inputs.allPipes[0].pipeSize = 'CUSTOM';
      fixture.detectChanges();
      expect(query('#custom_pipe_size_0')).not.toBeNull();
    });

    it('adds a pipe row without emitting a calculation', () => {
      createComponent();
      const calculateSpy = jasmine.createSpy('calculate');
      component.calculate.subscribe(calculateSpy);
      component.addPipe();
      fixture.detectChanges();
      expect(queryAll('select[id^="pipe_size_"]').length).toBe(3);
      expect(component.inputs.allPipes[2]).toEqual({ pipeSize: standardSizesConstant[1].size, customPipeSize: 0, pipeLength: 0 });
      expect(calculateSpy).not.toHaveBeenCalled();
    });

    it('deletes a pipe row and emits a calculation', () => {
      createComponent();
      const calculateSpy = jasmine.createSpy('calculate');
      component.calculate.subscribe(calculateSpy);
      (queryAll('.btn-delete-field')[0]).click();
      fixture.detectChanges();
      expect(component.inputs.allPipes.length).toBe(1);
      expect(queryAll('select[id^="pipe_size_"]').length).toBe(1);
      expect(calculateSpy).toHaveBeenCalledOnceWith(component.inputs);
    });

    it('keeps the remaining pipe row and its values after deleting the first pipe', async () => {
      createComponent();
      await settle();
      const secondLength = query('#pipe_length_1') as HTMLInputElement;
      expect(secondLength.value).toBe('200');
      component.deletePipe(0);
      await settle();
      const remaining = queryAll('input[id^="pipe_length_"]') as Array<HTMLInputElement>;
      expect(remaining.length).toBe(1);
      expect(remaining[0]).toBe(secondLength);
      expect(remaining[0].value).toBe('200');
      expect(remaining[0].id).toBe('pipe_length_0');
      expect((query('#custom_pipe_size_0') as HTMLInputElement).value).toBe('5');
    });
  });

  describe('receiver tanks', () => {
    it('renders one labelled input per receiver', () => {
      createComponent();
      const labels = queryAll('label[for^="capacity_"]').map(el => normalize(el.textContent));
      expect(labels).toEqual(['Receiver 1', 'Receiver 2']);
    });

    it('adds a receiver and emits a calculation', () => {
      createComponent();
      const calculateSpy = jasmine.createSpy('calculate');
      component.calculate.subscribe(calculateSpy);
      component.addReceiver();
      fixture.detectChanges();
      expect(component.inputs.receiverCapacities).toEqual([400, 660, 0]);
      expect(queryAll('input[id^="capacity_"]').length).toBe(3);
      expect(calculateSpy).toHaveBeenCalledOnceWith(component.inputs);
    });

    it('removes a receiver and emits a calculation', () => {
      createComponent();
      const calculateSpy = jasmine.createSpy('calculate');
      component.calculate.subscribe(calculateSpy);
      component.removeCapacity(0);
      fixture.detectChanges();
      expect(component.inputs.receiverCapacities).toEqual([660]);
      expect(queryAll('input[id^="capacity_"]').length).toBe(1);
      expect(calculateSpy).toHaveBeenCalledOnceWith(component.inputs);
    });

    it('tracks receivers by index, reusing the first input for the remaining value', async () => {
      createComponent();
      await settle();
      const firstInput = query('#capacity_0') as HTMLInputElement;
      component.removeCapacity(0);
      await settle();
      const remaining = queryAll('input[id^="capacity_"]') as Array<HTMLInputElement>;
      expect(remaining.length).toBe(1);
      expect(remaining[0]).toBe(firstInput);
      expect(remaining[0].value).toBe('660');
    });
  });

  describe('units', () => {
    it('renders Imperial units', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(getHeaderUnits()).toEqual(['in', 'ft']);
      expect(getUnits('custom_pipe_size_1')).toEqual(['in']);
      expect(getUnits('pipe_length_0')).toEqual(['ft']);
      expect(getUnits('capacity_0')).toEqual(['gal']);
      expect(getUnits('airPressureIn')).toEqual(['psi']);
      expect(getUnits('airPressureOut')).toEqual(['psi']);
      expect(getUnits('dischargeTime')).toEqual(['min']);
      expect(getUnits('atmosphericPressure')).toEqual(['psia']);
    });

    it('renders Metric units', () => {
      createComponent(METRIC_SETTINGS);
      expect(getHeaderUnits()).toEqual(['mm', 'm']);
      expect(getUnits('custom_pipe_size_1')).toEqual(['mm']);
      expect(getUnits('pipe_length_0')).toEqual(['m']);
      expect(getUnits('capacity_0')).toEqual(['m3']);
      expect(getUnits('airPressureIn')).toEqual(['kPa']);
      expect(getUnits('airPressureOut')).toEqual(['kPa']);
      expect(getUnits('dischargeTime')).toEqual(['min']);
      expect(getUnits('atmosphericPressure')).toEqual(['kPaa']);
    });
  });

  describe('results', () => {
    it('renders Imperial results in gallons and cubic feet', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(getResultTexts()).toEqual(['748 gal (100 ft3)', '1,496 gal (200 ft3)', '2,244 gal (300 ft3)', '12.5 acfm']);
    });

    it('renders Metric results in cubic meters', () => {
      createComponent(METRIC_SETTINGS, makeInput(), { ...makeOutput(1.5), totalPipeVolume: 0.5, totalReceiverVolume: 1 });
      expect(getResultTexts()).toEqual(['0.5 m3', '1 m3', '1.5 m3', '12.5 Am3/min']);
    });

    it('renders non-metric volumes without cubic feet and no leak rate unit for other unit systems', () => {
      createComponent(OTHER_SETTINGS);
      expect(getResultTexts()).toEqual(['748 gal ( ft3)', '1,496 gal ( ft3)', '2,244 gal ( ft3)', '12.5']);
    });

    it('renders dashes for empty results', () => {
      createComponent(IMPERIAL_SETTINGS, makeInput(), makeEmptyOutput());
      expect(getResultTexts()).toEqual(['— —', '— —', '— —', '— —']);
    });

    it('renders dashes only for the empty results', () => {
      createComponent(IMPERIAL_SETTINGS, makeInput(), { ...makeOutput(0, 0), totalReceiverVolume: 0 });
      expect(getResultTexts()).toEqual(['748 gal (100 ft3)', '— —', '— —', '— —']);
    });
  });

  describe('user actions', () => {
    it('emits the inputs when a leak rate value changes', () => {
      createComponent();
      const calculateSpy = jasmine.createSpy('calculate');
      component.calculate.subscribe(calculateSpy);
      query('#airPressureIn').dispatchEvent(new Event('input'));
      expect(calculateSpy).toHaveBeenCalledOnceWith(component.inputs);
    });

    it('emits the focused field name', () => {
      createComponent();
      const fieldSpy = jasmine.createSpy('emitChangeField');
      component.emitChangeField.subscribe(fieldSpy);
      component.changeField('receiverTanks');
      expect(fieldSpy).toHaveBeenCalledOnceWith('receiverTanks');
    });
  });
});
