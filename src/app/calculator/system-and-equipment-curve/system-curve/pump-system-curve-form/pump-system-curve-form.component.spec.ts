import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { PumpSystemCurveFormComponent } from './pump-system-curve-form.component';
import { PumpSystemCurveFormService } from '../pump-system-curve-form.service';
import { SystemAndEquipmentCurveService } from '../../system-and-equipment-curve.service';
import { CurveDataService } from '../../curve-data.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { ModificationEquipment, PumpSystemCurveData } from '../../../../shared/models/system-and-equipment-curve';

@Pipe({ name: 'settingsLabel', standalone: false })
class StubSettingsLabelPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const IMPERIAL_SETTINGS = { flowMeasurement: 'gpm', distanceMeasurement: 'ft', fanFlowRate: 'ft3/min', powerMeasurement: 'hp' } as Settings;
const METRIC_SETTINGS = { flowMeasurement: 'm3/h', distanceMeasurement: 'm', fanFlowRate: 'm3/s', powerMeasurement: 'kW' } as Settings;

function makePumpData(overrides: Partial<PumpSystemCurveData> = {}, modificationMeasurementOption: number = 0): PumpSystemCurveData {
  return {
    specificGravity: 1,
    systemLossExponent: 1.9,
    pointOneFlowRate: 10,
    pointOneHead: 2,
    pointTwo: '',
    pointTwoFlowRate: 100,
    pointTwoHead: 20,
    modificationCurve: { modificationMeasurementOption, modifiedFlow: 50, modifiedHead: 12 },
    ...overrides,
  };
}

function makeCurveService() {
  return {
    pumpSystemCurveData: new BehaviorSubject<PumpSystemCurveData>(undefined),
    modificationEquipment: new BehaviorSubject<ModificationEquipment>(undefined),
    equipmentInputs: new BehaviorSubject<any>(undefined),
    pumpModificationCollapsed: new BehaviorSubject<string>('closed'),
    focusedCalculator: new BehaviorSubject<string>(undefined),
    currentField: new BehaviorSubject<string>('default'),
    updateGraph: new BehaviorSubject<boolean>(false),
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('PumpSystemCurveFormComponent', () => {
  let component: PumpSystemCurveFormComponent;
  let fixture: ComponentFixture<PumpSystemCurveFormComponent>;
  let curveService: ReturnType<typeof makeCurveService>;
  let curveDataService: { resetForms: BehaviorSubject<boolean> };
  let formService: PumpSystemCurveFormService;

  function create(data: PumpSystemCurveData | undefined = makePumpData(), settings: Settings = IMPERIAL_SETTINGS) {
    curveService.pumpSystemCurveData.next(data);
    fixture = TestBed.createComponent(PumpSystemCurveFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('equipmentType', 'pump');
    fixture.detectChanges();
  }

  function openModification(equipment: ModificationEquipment = { head: 10, flow: 20, speed: 1780 }) {
    curveService.modificationEquipment.next(equipment);
    curveService.pumpModificationCollapsed.next('open');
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
      declarations: [PumpSystemCurveFormComponent, StubSettingsLabelPipe],
      providers: [
        PumpSystemCurveFormService,
        { provide: ConvertUnitsService, useValue: jasmine.createSpyObj('ConvertUnitsService', ['value']) },
        { provide: SystemAndEquipmentCurveService, useValue: curveService },
        { provide: CurveDataService, useValue: curveDataService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    formService = TestBed.inject(PumpSystemCurveFormService);
    spyOn(formService, 'calculatePumpFluidPower').and.callFake((head: number, flow: number) => head * flow);
    spyOn(formService, 'getResetPumpSystemCurveInputs').and.callThrough();
    spyOn(formService, 'getFormFromObj').and.callThrough();
  });

  describe('initialization', () => {
    it('builds the form from the existing pumpSystemCurveData', () => {
      const data = makePumpData();
      create(data);
      expect(formService.getResetPumpSystemCurveInputs).not.toHaveBeenCalled();
      expect(formService.getFormFromObj).toHaveBeenCalledWith(data);
      expect(component.pumpSystemCurveForm.controls.pointTwoHead.value).toBe(20);
      expect(curveService.pumpSystemCurveData.value).toBe(data);
    });

    it('uses and publishes reset inputs when there is no pumpSystemCurveData', () => {
      create(null);
      expect(formService.getResetPumpSystemCurveInputs).toHaveBeenCalled();
      expect(curveService.pumpSystemCurveData.value.specificGravity).toBe(0);
      expect(component.pumpSystemCurveForm.controls.specificGravity.value).toBe(0);
    });

    it('calculates both fluid powers with the settings', () => {
      create(makePumpData());
      expect(formService.calculatePumpFluidPower).toHaveBeenCalledWith(2, 10, 1, IMPERIAL_SETTINGS);
      expect(formService.calculatePumpFluidPower).toHaveBeenCalledWith(20, 100, 1, IMPERIAL_SETTINGS);
      expect(component.pointOneFluidPower).toBe(20);
      expect(component.pointTwoFluidPower).toBe(2000);
    });
  });

  describe('subscriptions', () => {
    it('re-initializes the form when resetForms emits true', () => {
      create(makePumpData());
      const oldForm = component.pumpSystemCurveForm;
      curveService.pumpSystemCurveData.next(makePumpData({ pointTwoHead: 555 }));
      curveDataService.resetForms.next(true);
      expect(component.pumpSystemCurveForm).not.toBe(oldForm);
      expect(component.pumpSystemCurveForm.controls.pointTwoHead.value).toBe(555);
    });

    it('keeps the form when resetForms emits false', () => {
      create();
      const oldForm = component.pumpSystemCurveForm;
      curveDataService.resetForms.next(false);
      expect(component.pumpSystemCurveForm).toBe(oldForm);
    });

    it('keeps the last modificationEquipment when undefined is emitted', () => {
      create();
      const equipment = { head: 5, flow: 6, speed: 7 };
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

    it('ignores falsy pumpModificationCollapsed values', () => {
      create();
      curveService.pumpModificationCollapsed.next('open');
      curveService.pumpModificationCollapsed.next(undefined);
      expect(component.pumpModificationCollapsed).toBe('open');
    });
  });

  describe('resetForm', () => {
    it('rebuilds the form from the current service data without publishing', () => {
      create(makePumpData());
      const newData = makePumpData({ pointOneHead: 9 });
      curveService.pumpSystemCurveData.next(newData);
      component.resetForm();
      expect(component.pumpSystemCurveForm.controls.pointOneHead.value).toBe(9);
      expect(component.pointOneFluidPower).toBe(90);
    });
  });

  describe('focusField', () => {
    it('focuses the pump system curve and the field', () => {
      create();
      component.focusField('pointOneHead');
      expect(curveService.focusedCalculator.value).toBe('pump-system-curve');
      expect(curveService.currentField.value).toBe('pointOneHead');
    });
  });

  describe('saveChanges', () => {
    it('publishes the form data and recalculates', () => {
      create(makePumpData());
      component.pumpSystemCurveForm.controls.pointTwoHead.setValue(30);
      component.saveChanges();
      expect(curveService.pumpSystemCurveData.value.pointTwoHead).toBe(30);
      expect(component.pointTwoFluidPower).toBe(3000);
    });

    it('recalculates with new input again (no stale result)', () => {
      create(makePumpData());
      component.pumpSystemCurveForm.controls.pointOneHead.setValue(4);
      component.saveChanges();
      expect(component.pointOneFluidPower).toBe(40);
      component.pumpSystemCurveForm.controls.pointOneHead.setValue(5);
      component.saveChanges();
      expect(component.pointOneFluidPower).toBe(50);
    });

    it('publishes the form data even when the form is invalid', () => {
      create(makePumpData());
      component.pumpSystemCurveForm.controls.pointOneFlowRate.setValue(null);
      component.saveChanges();
      expect(curveService.pumpSystemCurveData.value.pointOneFlowRate).toBeNull();
    });

    it('runs on input events', () => {
      create(makePumpData());
      const input = query('[formControlName="pointOneHead"]') as HTMLInputElement;
      input.value = '7';
      input.dispatchEvent(new Event('input'));
      expect(curveService.pumpSystemCurveData.value.pointOneHead).toBe(7);
    });
  });

  describe('togglePumpModification', () => {
    it('opens when closed, publishes and requests a graph update', () => {
      create();
      component.togglePumpModification();
      expect(component.pumpModificationCollapsed).toBe('open');
      expect(curveService.pumpModificationCollapsed.value).toBe('open');
      expect(curveService.updateGraph.value).toBeTrue();
    });

    it('closes when open', () => {
      create();
      component.togglePumpModification();
      curveService.updateGraph.next(false);
      component.togglePumpModification();
      expect(curveService.pumpModificationCollapsed.value).toBe('closed');
      expect(curveService.updateGraph.value).toBeTrue();
    });

    it('is triggered by clicking the modification label', () => {
      create();
      query('h5.group-mod-label').click();
      expect(curveService.pumpModificationCollapsed.value).toBe('open');
    });
  });

  describe('template visibility: field errors', () => {
    const fields = [
      { name: 'specificGravity', open: false },
      { name: 'systemLossExponent', open: false, min: 1 },
      { name: 'pointOneFlowRate', open: false },
      { name: 'pointOneHead', open: false },
      { name: 'pointTwoFlowRate', open: false },
      { name: 'pointTwoHead', open: false },
      { name: 'modifiedFlow', open: true, option: 0 },
      { name: 'modifiedHead', open: true, option: 1 },
    ];

    fields.forEach(f => {
      describe(f.name, () => {
        beforeEach(() => {
          create(makePumpData({}, f.option ?? 0));
          if (f.open) {
            openModification();
          }
        });

        it('hides the error when valid', () => {
          expect(errorSpanFor(f.name)).toBeNull();
        });

        it('hides the error when invalid but pristine', () => {
          component.pumpSystemCurveForm.controls[f.name].setValue(null);
          fixture.detectChanges();
          expect(errorSpanFor(f.name)).toBeNull();
        });

        it('shows "Value required." only when empty and dirty', () => {
          const control = component.pumpSystemCurveForm.controls[f.name];
          control.setValue(null);
          control.markAsDirty();
          fixture.detectChanges();
          const text = normalize(errorSpanFor(f.name).textContent);
          expect(text).toBe('Value required.');
        });

        it('shows the min message only when below min and dirty', () => {
          const control = component.pumpSystemCurveForm.controls[f.name];
          control.setValue(-1);
          control.markAsDirty();
          fixture.detectChanges();
          const text = normalize(errorSpanFor(f.name).textContent);
          expect(text).toBe(`Value can't be less than ${f.min ?? 0}.`);
        });
      });
    });
  });

  describe('template visibility: systemLossExponent max', () => {
    it('shows the max message when above 2.5 and dirty', () => {
      create(makePumpData());
      const control = component.pumpSystemCurveForm.controls.systemLossExponent;
      control.setValue(3);
      control.markAsDirty();
      fixture.detectChanges();
      expect(normalize(errorSpanFor('systemLossExponent').textContent)).toBe("Value can't be greater than 2.5.");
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
      expect(options).toEqual(['Flow Rate', 'Head']);
    });

    it('shows modifiedFlow and hides modifiedHead for option 0', () => {
      create(makePumpData({}, 0));
      openModification();
      expect(query('[formControlName="modifiedFlow"]')).not.toBeNull();
      expect(query('[formControlName="modifiedHead"]')).toBeNull();
    });

    it('shows modifiedHead and hides modifiedFlow for option 1', () => {
      create(makePumpData({}, 1));
      openModification();
      expect(query('[formControlName="modifiedFlow"]')).toBeNull();
      expect(query('[formControlName="modifiedHead"]')).not.toBeNull();
    });

    it('switches inputs when the option changes', () => {
      create(makePumpData({}, 0));
      openModification();
      component.pumpSystemCurveForm.controls.modificationMeasurementOption.setValue(1);
      fixture.detectChanges();
      expect(query('[formControlName="modifiedFlow"]')).toBeNull();
      expect(query('[formControlName="modifiedHead"]')).not.toBeNull();
    });
  });

  describe('template visibility: modification equipment results', () => {
    it('shows head and speed rows for option 0 with displaySpeed', () => {
      create(makePumpData({}, 0));
      openModification({ head: 12.345, flow: 600, speed: 1780.6 });
      expect(modRowLabels()).toEqual(['Modification Head', 'Modification Speed']);
      expect(modRowValue('Modification Head')).toBe('12.35 ft');
      expect(modRowValue('Modification Speed')).toBe('1,781 rpm');
    });

    it('shows flow and speed rows for option 1', () => {
      create(makePumpData({}, 1));
      openModification({ head: 12, flow: 600.123, speed: 1780 });
      expect(modRowLabels()).toEqual(['Modification Flow', 'Modification Speed']);
      expect(modRowValue('Modification Flow')).toBe('600.12 gpm');
    });

    it('shows dashes for missing head, flow, and speed', () => {
      create(makePumpData({}, 0));
      openModification({ head: 0, flow: 0, speed: 0 });
      expect(modRowValue('Modification Head')).toBe('— — ft');
      expect(modRowValue('Modification Speed')).toBe('— — rpm');
      component.pumpSystemCurveForm.controls.modificationMeasurementOption.setValue(1);
      fixture.detectChanges();
      expect(modRowValue('Modification Flow')).toBe('— — gpm');
    });

    it('shows the diameter row in inches instead of speed when displaySpeed is false and fanFlowRate is ft3/min', () => {
      create(makePumpData({}, 0));
      curveService.equipmentInputs.next({ measurementOption: 0 });
      openModification({ head: 12, speed: 30.4 });
      expect(modRowLabels()).toEqual(['Modification Head', 'Modification Diameter']);
      expect(modRowValue('Modification Diameter')).toBe('30 in');
    });

    it('shows the diameter in cm when fanFlowRate is not ft3/min, and dashes when missing', () => {
      create(makePumpData({}, 0), METRIC_SETTINGS);
      curveService.equipmentInputs.next({ measurementOption: 0 });
      openModification({ head: 12, speed: 0 });
      expect(modRowValue('Modification Diameter')).toBe('— — cm');
    });
  });

  describe('destroy', () => {
    it('stops reacting to service emissions after destroy', () => {
      create();
      const oldForm = component.pumpSystemCurveForm;
      fixture.destroy();
      curveDataService.resetForms.next(true);
      curveService.modificationEquipment.next({ head: 1 });
      curveService.equipmentInputs.next({ measurementOption: 0 });
      curveService.pumpModificationCollapsed.next('open');
      expect(component.pumpSystemCurveForm).toBe(oldForm);
      expect(component.modificationEquipment).toBeUndefined();
      expect(component.displaySpeed).toBeTrue();
      expect(component.pumpModificationCollapsed).toBe('closed');
    });
  });
});
