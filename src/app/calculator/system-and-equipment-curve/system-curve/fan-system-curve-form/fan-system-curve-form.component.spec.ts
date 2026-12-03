import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { FanSystemCurveFormComponent } from './fan-system-curve-form.component';
import { FanSystemCurveFormService } from '../fan-system-curve-form.service';
import { SystemAndEquipmentCurveService } from '../../system-and-equipment-curve.service';
import { CurveDataService } from '../../curve-data.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { FanSystemCurveData, ModificationEquipment } from '../../../../shared/models/system-and-equipment-curve';

@Pipe({ name: 'settingsLabel', standalone: false })
class StubSettingsLabelPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const IMPERIAL_SETTINGS = { fanFlowRate: 'ft3/min', fanPressureMeasurement: 'inH2o', powerMeasurement: 'hp' } as Settings;
const METRIC_SETTINGS = { fanFlowRate: 'm3/s', fanPressureMeasurement: 'Pa', powerMeasurement: 'kW' } as Settings;

function makeFanData(overrides: Partial<FanSystemCurveData> = {}, modificationMeasurementOption: number = 0): FanSystemCurveData {
  return {
    compressibilityFactor: 0.98,
    systemLossExponent: 2,
    pointOneFlowRate: 10,
    pointOnePressure: 2,
    pointTwo: '',
    pointTwoFlowRate: 100,
    pointTwoPressure: 20,
    modificationCurve: { modificationMeasurementOption, modifiedFlow: 50, modifiedPressure: 12 },
    ...overrides,
  };
}

function makeCurveService() {
  return {
    fanSystemCurveData: new BehaviorSubject<FanSystemCurveData>(undefined),
    modificationEquipment: new BehaviorSubject<ModificationEquipment>(undefined),
    equipmentInputs: new BehaviorSubject<any>(undefined),
    fanModificationCollapsed: new BehaviorSubject<string>('closed'),
    focusedCalculator: new BehaviorSubject<string>(undefined),
    currentField: new BehaviorSubject<string>('default'),
    updateGraph: new BehaviorSubject<boolean>(false),
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('FanSystemCurveFormComponent', () => {
  let component: FanSystemCurveFormComponent;
  let fixture: ComponentFixture<FanSystemCurveFormComponent>;
  let curveService: ReturnType<typeof makeCurveService>;
  let curveDataService: { resetForms: BehaviorSubject<boolean> };
  let formService: FanSystemCurveFormService;

  function create(data: FanSystemCurveData | undefined = makeFanData(), settings: Settings = IMPERIAL_SETTINGS) {
    curveService.fanSystemCurveData.next(data);
    fixture = TestBed.createComponent(FanSystemCurveFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  function openModification(equipment?: ModificationEquipment) {
    if (equipment) {
      curveService.modificationEquipment.next(equipment);
    }
    curveService.fanModificationCollapsed.next('open');
    fixture.detectChanges();
  }

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  function errorSpanFor(controlName: string): HTMLElement {
    return query(`[formControlName="${controlName}"]`).closest('.form-group').querySelector('span.alert-danger');
  }

  function modRowLabels(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.row:not(.no-gutters) label.small'))
      .map((el: HTMLElement) => normalize(el.textContent));
  }

  function modRowValue(label: string): string {
    const row = Array.from(fixture.nativeElement.querySelectorAll('.row:not(.no-gutters)'))
      .find((el: HTMLElement) => normalize(el.querySelector('label.small').textContent) === label) as HTMLElement;
    return normalize(row.querySelector('.col-6.text-center').textContent);
  }

  beforeEach(async () => {
    curveService = makeCurveService();
    curveDataService = { resetForms: new BehaviorSubject<boolean>(false) };

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [FanSystemCurveFormComponent, StubSettingsLabelPipe],
      providers: [
        FanSystemCurveFormService,
        { provide: ConvertUnitsService, useValue: jasmine.createSpyObj('ConvertUnitsService', ['value']) },
        { provide: SystemAndEquipmentCurveService, useValue: curveService },
        { provide: CurveDataService, useValue: curveDataService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    formService = TestBed.inject(FanSystemCurveFormService);
    spyOn(formService, 'calculateFanFluidPower').and.callFake((pressure: number, flow: number) => pressure * flow);
    spyOn(formService, 'getFanSystemCurveDefaults').and.callThrough();
    spyOn(formService, 'getFormFromObj').and.callThrough();
  });

  describe('initialization', () => {
    it('builds the form from the existing fanSystemCurveData', () => {
      const data = makeFanData();
      create(data);
      expect(formService.getFanSystemCurveDefaults).not.toHaveBeenCalled();
      expect(formService.getFormFromObj).toHaveBeenCalledWith(data);
      expect(component.fanSystemCurveForm.controls.pointTwoFlowRate.value).toBe(100);
      expect(curveService.fanSystemCurveData.value).toBe(data);
    });

    it('uses and publishes defaults when there is no fanSystemCurveData', () => {
      create(null);
      expect(formService.getFanSystemCurveDefaults).toHaveBeenCalled();
      expect(curveService.fanSystemCurveData.value.systemLossExponent).toBe(0);
      expect(component.fanSystemCurveForm.controls.compressibilityFactor.value).toBe(0);
    });

    it('calculates both fluid powers with the settings', () => {
      create(makeFanData());
      expect(formService.calculateFanFluidPower).toHaveBeenCalledWith(2, 10, 0.98, IMPERIAL_SETTINGS);
      expect(formService.calculateFanFluidPower).toHaveBeenCalledWith(20, 100, 0.98, IMPERIAL_SETTINGS);
      expect(component.pointOneFluidPower).toBe(20);
      expect(component.pointTwoFluidPower).toBe(2000);
    });

    it('sets no exponent warning for an in-range exponent', () => {
      create(makeFanData({ systemLossExponent: 2 }));
      expect(component.exponentInputWarning).toBeNull();
    });
  });

  describe('checkLossExponent', () => {
    const cases = [
      { value: 0.5, warning: 'System Loss Exponent needs to be between 1 - 2.5' },
      { value: 3, warning: 'System Loss Exponent needs to be between 1 - 2.5' },
      { value: -1, warning: 'System Loss Exponent needs to be between 1 - 2.5' },
      { value: 1, warning: null },
      { value: 2.5, warning: null },
    ];
    cases.forEach(c => {
      it(`exponent ${c.value} -> ${c.warning}`, () => {
        create();
        component.checkLossExponent(c.value);
        expect(component.exponentInputWarning).toBe(c.warning);
      });
    });
  });

  describe('subscriptions', () => {
    it('re-initializes the form when resetForms emits true', () => {
      create(makeFanData());
      const oldForm = component.fanSystemCurveForm;
      curveService.fanSystemCurveData.next(makeFanData({ pointTwoFlowRate: 555 }));
      curveDataService.resetForms.next(true);
      expect(component.fanSystemCurveForm).not.toBe(oldForm);
      expect(component.fanSystemCurveForm.controls.pointTwoFlowRate.value).toBe(555);
    });

    it('keeps the form when resetForms emits false', () => {
      create();
      const oldForm = component.fanSystemCurveForm;
      curveDataService.resetForms.next(false);
      expect(component.fanSystemCurveForm).toBe(oldForm);
    });

    it('keeps the last modificationEquipment when undefined is emitted', () => {
      create();
      const equipment = { pressure: 5, flow: 6, speed: 7 };
      curveService.modificationEquipment.next(equipment);
      curveService.modificationEquipment.next(undefined);
      expect(component.modificationEquipment).toBe(equipment);
    });

    it('sets displaySpeed from equipmentInputs.measurementOption', () => {
      create();
      curveService.equipmentInputs.next({ measurementOption: 0 });
      expect(component.displaySpeed).toBeFalse();
      curveService.equipmentInputs.next({ measurementOption: 1 });
      expect(component.displaySpeed).toBeTrue();
    });

    it('ignores falsy fanModificationCollapsed values', () => {
      create();
      curveService.fanModificationCollapsed.next('open');
      curveService.fanModificationCollapsed.next(undefined);
      expect(component.fanModificationCollapsed).toBe('open');
    });
  });

  describe('focusField', () => {
    it('focuses the fan system curve and the field', () => {
      create();
      component.focusField('pointOneFlowRate');
      expect(curveService.focusedCalculator.value).toBe('fan-system-curve');
      expect(curveService.currentField.value).toBe('pointOneFlowRate');
    });
  });

  describe('saveChanges', () => {
    it('publishes the form data and recalculates when valid', () => {
      create(makeFanData());
      component.fanSystemCurveForm.controls.pointTwoPressure.setValue(30);
      component.saveChanges();
      expect(curveService.fanSystemCurveData.value.pointTwoPressure).toBe(30);
      expect(component.pointTwoFluidPower).toBe(3000);
    });

    it('clears the exponent warning when a valid in-range exponent is saved', () => {
      create(makeFanData({ systemLossExponent: 0 }));
      expect(component.exponentInputWarning).toBe('System Loss Exponent needs to be between 1 - 2.5');
      component.fanSystemCurveForm.controls.systemLossExponent.setValue(2);
      component.saveChanges();
      expect(component.exponentInputWarning).toBeNull();
    });

    it('recalculates with new input again (no stale result)', () => {
      create(makeFanData());
      component.fanSystemCurveForm.controls.pointOnePressure.setValue(4);
      component.saveChanges();
      expect(component.pointOneFluidPower).toBe(40);
      component.fanSystemCurveForm.controls.pointOnePressure.setValue(5);
      component.saveChanges();
      expect(component.pointOneFluidPower).toBe(50);
    });

    it('zeros fluid powers and publishes undefined when invalid', () => {
      create(makeFanData());
      component.fanSystemCurveForm.controls.pointOneFlowRate.setValue(null);
      component.saveChanges();
      expect(component.pointOneFluidPower).toBe(0);
      expect(component.pointTwoFluidPower).toBe(0);
      expect(curveService.fanSystemCurveData.value).toBeUndefined();
    });

    it('runs on input events', () => {
      create(makeFanData());
      const input = query('[formControlName="pointOnePressure"]') as HTMLInputElement;
      input.value = '7';
      input.dispatchEvent(new Event('input'));
      expect(curveService.fanSystemCurveData.value.pointOnePressure).toBe(7);
    });
  });

  describe('toggleFanModification', () => {
    it('opens when closed, publishes and requests a graph update', () => {
      create();
      component.toggleFanModification();
      expect(component.fanModificationCollapsed).toBe('open');
      expect(curveService.fanModificationCollapsed.value).toBe('open');
      expect(curveService.updateGraph.value).toBeTrue();
    });

    it('closes when open', () => {
      create();
      component.toggleFanModification();
      curveService.updateGraph.next(false);
      component.toggleFanModification();
      expect(curveService.fanModificationCollapsed.value).toBe('closed');
      expect(curveService.updateGraph.value).toBeTrue();
    });

    it('is triggered by clicking the modification label', () => {
      create();
      query('h5.group-mod-label').click();
      expect(curveService.fanModificationCollapsed.value).toBe('open');
    });
  });

  describe('template visibility: field errors', () => {
    const fields = [
      { name: 'compressibilityFactor', open: false },
      { name: 'systemLossExponent', open: false, min: 1 },
      { name: 'pointOneFlowRate', open: false },
      { name: 'pointOnePressure', open: false },
      { name: 'pointTwoFlowRate', open: false },
      { name: 'pointTwoPressure', open: false },
      { name: 'modifiedFlow', open: true, option: 0 },
      { name: 'modifiedPressure', open: true, option: 1 },
    ];

    fields.forEach(f => {
      describe(f.name, () => {
        beforeEach(() => {
          create(makeFanData({}, f.option ?? 0));
          if (f.open) {
            openModification();
          }
        });

        it('hides the error when valid', () => {
          expect(errorSpanFor(f.name)).toBeNull();
        });

        it('hides the error when invalid but pristine', () => {
          component.fanSystemCurveForm.controls[f.name].setValue(null);
          fixture.detectChanges();
          expect(errorSpanFor(f.name)).toBeNull();
        });

        it('shows "Value required." only when empty and dirty', () => {
          const control = component.fanSystemCurveForm.controls[f.name];
          control.setValue(null);
          control.markAsDirty();
          fixture.detectChanges();
          const text = normalize(errorSpanFor(f.name).textContent);
          expect(text).toContain('Value required.');
          expect(text).not.toContain("Value can't be less than");
        });

        it('shows the min message only when below min and dirty', () => {
          const control = component.fanSystemCurveForm.controls[f.name];
          control.setValue(-1);
          control.markAsDirty();
          fixture.detectChanges();
          const text = normalize(errorSpanFor(f.name).textContent);
          expect(text).toContain(`Value can't be less than ${f.min ?? 0}.`);
          expect(text).not.toContain('Value required.');
        });
      });
    });
  });

  describe('template visibility: system loss exponent warning', () => {
    function warningSpan(): HTMLElement {
      return errorSpanFor('systemLossExponent').querySelector('span.alert-danger');
    }

    it('shows the warning inside the error when the control is invalid, dirty, and a warning is set', () => {
      create(makeFanData({ systemLossExponent: 0 }));
      const control = component.fanSystemCurveForm.controls.systemLossExponent;
      control.setValue(-1);
      control.markAsDirty();
      fixture.detectChanges();
      expect(normalize(warningSpan().textContent)).toBe('System Loss Exponent needs to be between 1 - 2.5');
    });

    it('hides the warning when invalid and dirty but no warning is set', () => {
      create(makeFanData({ systemLossExponent: 2 }));
      const control = component.fanSystemCurveForm.controls.systemLossExponent;
      control.setValue(-1);
      control.markAsDirty();
      fixture.detectChanges();
      expect(errorSpanFor('systemLossExponent')).not.toBeNull();
      expect(warningSpan()).toBeNull();
    });

    it('shows the warning above the max when a warning was set at initialization', () => {
      create(makeFanData({ systemLossExponent: 0 }));
      const control = component.fanSystemCurveForm.controls.systemLossExponent;
      control.setValue(3);
      control.markAsDirty();
      component.saveChanges();
      fixture.detectChanges();
      expect(normalize(warningSpan().textContent)).toBe('System Loss Exponent needs to be between 1 - 2.5');
    });

    it('shows an empty error above the max when the exponent started in range', () => {
      create(makeFanData({ systemLossExponent: 2 }));
      const control = component.fanSystemCurveForm.controls.systemLossExponent;
      control.setValue(3);
      control.markAsDirty();
      component.saveChanges();
      fixture.detectChanges();
      expect(component.exponentInputWarning).toBeNull();
      expect(errorSpanFor('systemLossExponent')).not.toBeNull();
      expect(normalize(errorSpanFor('systemLossExponent').textContent)).toBe('');
    });
  });

  describe('template visibility: modification section', () => {
    it('shows the plus icon and hides the section when closed', () => {
      create();
      expect(query('.add-curve')).not.toBeNull();
      expect(query('.remove-curve')).toBeNull();
      expect(query('[formControlName="modificationMeasurementOption"]')).toBeNull();
    });

    it('shows the minus icon and the section when open', () => {
      create();
      openModification();
      expect(query('.add-curve')).toBeNull();
      expect(query('.remove-curve')).not.toBeNull();
      expect(query('[formControlName="modificationMeasurementOption"]')).not.toBeNull();
    });

    it('renders one option per modification option', () => {
      create();
      openModification();
      const options = Array.from(fixture.nativeElement.querySelectorAll('select option')).map((o: HTMLElement) => normalize(o.textContent));
      expect(options).toEqual(['Flow Rate', 'Pressure']);
    });

    it('shows modifiedFlow and hides modifiedPressure for option 0', () => {
      create(makeFanData({}, 0));
      openModification();
      expect(query('[formControlName="modifiedFlow"]')).not.toBeNull();
      expect(query('[formControlName="modifiedPressure"]')).toBeNull();
    });

    it('shows modifiedPressure and hides modifiedFlow for option 1', () => {
      create(makeFanData({}, 1));
      openModification();
      expect(query('[formControlName="modifiedFlow"]')).toBeNull();
      expect(query('[formControlName="modifiedPressure"]')).not.toBeNull();
    });

    it('switches inputs when the option changes', () => {
      create(makeFanData({}, 0));
      openModification();
      component.fanSystemCurveForm.controls.modificationMeasurementOption.setValue(1);
      fixture.detectChanges();
      expect(query('[formControlName="modifiedFlow"]')).toBeNull();
      expect(query('[formControlName="modifiedPressure"]')).not.toBeNull();
    });
  });

  describe('template visibility: modification equipment results', () => {
    it('hides all result rows when there is no modificationEquipment', () => {
      create();
      openModification();
      expect(modRowLabels()).toEqual([]);
    });

    it('shows pressure and speed rows for option 0 with displaySpeed', () => {
      create(makeFanData({}, 0));
      openModification({ pressure: 12.345, flow: 600, speed: 1780.6 });
      expect(modRowLabels()).toEqual(['Modification Pressure', 'Modification Speed']);
      expect(modRowValue('Modification Pressure')).toBe('12.35 inH2o');
      expect(modRowValue('Modification Speed')).toBe('1,781 rpm');
    });

    it('shows flow and speed rows for option 1', () => {
      create(makeFanData({}, 1));
      openModification({ pressure: 12, flow: 600.123, speed: 1780 });
      expect(modRowLabels()).toEqual(['Modification Flow', 'Modification Speed']);
      expect(modRowValue('Modification Flow')).toBe('600.12 ft3/min');
    });

    it('shows dashes for missing pressure, flow, and speed', () => {
      create(makeFanData({}, 0));
      openModification({ pressure: 0, flow: 0, speed: 0 });
      expect(modRowValue('Modification Pressure')).toBe('— — inH2o');
      expect(modRowValue('Modification Speed')).toBe('— — rpm');
      component.fanSystemCurveForm.controls.modificationMeasurementOption.setValue(1);
      fixture.detectChanges();
      expect(modRowValue('Modification Flow')).toBe('— — ft3/min');
    });

    it('shows the diameter row in inches instead of speed for imperial when displaySpeed is false', () => {
      create(makeFanData({}, 0));
      curveService.equipmentInputs.next({ measurementOption: 0 });
      openModification({ pressure: 12, speed: 30.4 });
      expect(modRowLabels()).toEqual(['Modification Pressure', 'Modification Diameter']);
      expect(modRowValue('Modification Diameter')).toBe('30 in');
    });

    it('shows the diameter in cm for metric and dashes when missing', () => {
      create(makeFanData({}, 0), METRIC_SETTINGS);
      curveService.equipmentInputs.next({ measurementOption: 0 });
      openModification({ pressure: 12, speed: 0 });
      expect(modRowValue('Modification Diameter')).toBe('— — cm');
    });
  });

  describe('destroy', () => {
    it('stops reacting to service emissions after destroy', () => {
      create();
      const oldForm = component.fanSystemCurveForm;
      fixture.destroy();
      curveDataService.resetForms.next(true);
      curveService.modificationEquipment.next({ pressure: 1 });
      curveService.equipmentInputs.next({ measurementOption: 0 });
      curveService.fanModificationCollapsed.next('open');
      expect(component.fanSystemCurveForm).toBe(oldForm);
      expect(component.modificationEquipment).toBeUndefined();
      expect(component.displaySpeed).toBeTrue();
      expect(component.fanModificationCollapsed).toBe('closed');
    });
  });
});
