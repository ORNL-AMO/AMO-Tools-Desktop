import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { EquipmentCurveFormComponent } from './equipment-curve-form.component';
import { EquipmentCurveService } from '../equipment-curve.service';
import { SystemAndEquipmentCurveService } from '../../system-and-equipment-curve.service';
import { CurveDataService } from '../../curve-data.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { EquipmentInputs } from '../../../../shared/models/system-and-equipment-curve';

const IMPERIAL_SETTINGS = { distanceMeasurement: 'ft', fanFlowRate: 'ft3/min' } as Settings;
const METRIC_SETTINGS = { distanceMeasurement: 'm', fanFlowRate: 'm3/s' } as Settings;

function makeEquipmentInputs(overrides: Partial<EquipmentInputs> = {}): EquipmentInputs {
  return { measurementOption: 0, baselineMeasurement: 1800, modificationMeasurementOption: 0, ...overrides };
}

function makeCurveServiceMock(inputs: EquipmentInputs) {
  return {
    equipmentInputs: new BehaviorSubject<EquipmentInputs>(inputs),
    focusedCalculator: new BehaviorSubject<string>(undefined),
    currentField: new BehaviorSubject<string>('default'),
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('EquipmentCurveFormComponent', () => {
  let component: EquipmentCurveFormComponent;
  let fixture: ComponentFixture<EquipmentCurveFormComponent>;
  let curveService: ReturnType<typeof makeCurveServiceMock>;
  let curveDataService: { resetForms: BehaviorSubject<boolean> };
  let equipmentCurveService: EquipmentCurveService;

  function setup(options: { inputs?: EquipmentInputs, equipmentType?: string, settings?: Settings } = {}): void {
    curveService = makeCurveServiceMock('inputs' in options ? options.inputs : makeEquipmentInputs());
    curveDataService = { resetForms: new BehaviorSubject<boolean>(false) };
    TestBed.overrideProvider(SystemAndEquipmentCurveService, { useValue: curveService });
    TestBed.overrideProvider(CurveDataService, { useValue: curveDataService });
    equipmentCurveService = TestBed.inject(EquipmentCurveService);
    fixture = TestBed.createComponent(EquipmentCurveFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('equipmentType', options.equipmentType ?? 'pump');
    fixture.componentRef.setInput('settings', options.settings ?? IMPERIAL_SETTINGS);
    fixture.detectChanges();
  }

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function unitsText(): Array<string> {
    const group = query('#baselineMeasurement').closest('.input-group');
    return Array.from(group.querySelectorAll('.units')).map((el: HTMLElement) => normalize(el.textContent));
  }

  function errorContainer(): HTMLElement | null {
    return query('#baselineMeasurement').closest('.form-group').querySelector('.alert-danger');
  }

  function setDirtyBaseline(value: number | null): void {
    component.equipmentCurveForm.controls.baselineMeasurement.setValue(value);
    component.equipmentCurveForm.controls.baselineMeasurement.markAsDirty();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [EquipmentCurveFormComponent],
      providers: [
        EquipmentCurveService,
        { provide: ConvertUnitsService, useValue: {} },
        { provide: SystemAndEquipmentCurveService, useValue: {} },
        { provide: CurveDataService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('builds the form from existing equipment inputs', () => {
      const inputs = makeEquipmentInputs({ measurementOption: 1, baselineMeasurement: 1200 });
      setup({ inputs });
      expect(component.equipmentCurveForm.controls.measurementOption.value).toBe(1);
      expect(component.equipmentCurveForm.controls.baselineMeasurement.value).toBe(1200);
      expect(curveService.equipmentInputs.getValue()).toBe(inputs);
    });

    it('uses pump reset inputs when none exist for pump', () => {
      setup({ inputs: undefined, equipmentType: 'pump' });
      expect(curveService.equipmentInputs.getValue()).toEqual(equipmentCurveService.getResetEquipmentInputs('pump'));
      expect(component.equipmentCurveForm.controls.measurementOption.value).toBe(0);
    });

    it('uses fan reset inputs when none exist for fan', () => {
      setup({ inputs: undefined, equipmentType: 'fan' });
      expect(curveService.equipmentInputs.getValue()).toEqual(equipmentCurveService.getResetEquipmentInputs('fan'));
      expect(component.equipmentCurveForm.controls.measurementOption.value).toBe(1);
    });

    const unitCases = [
      { equipmentType: 'pump', settings: IMPERIAL_SETTINGS, smallUnit: 'in' },
      { equipmentType: 'pump', settings: METRIC_SETTINGS, smallUnit: 'cm' },
      { equipmentType: 'fan', settings: IMPERIAL_SETTINGS, smallUnit: 'in' },
      { equipmentType: 'fan', settings: METRIC_SETTINGS, smallUnit: 'cm' },
    ];
    unitCases.forEach(c => {
      it(`sets smallUnit to ${c.smallUnit} for ${c.equipmentType} with ${c.settings.distanceMeasurement}/${c.settings.fanFlowRate}`, () => {
        setup({ equipmentType: c.equipmentType, settings: c.settings });
        expect(component.smallUnit).toBe(c.smallUnit);
      });
    });
  });

  describe('measurement option dropdown', () => {
    it('renders the Diameter and Speed options', () => {
      setup();
      const options = Array.from(fixture.nativeElement.querySelectorAll('#measurementOption option')).map((o: HTMLElement) => normalize(o.textContent));
      expect(options).toEqual(['Diameter', 'Speed']);
    });
  });

  describe('baseline measurement units', () => {
    it('shows the small unit and not rpm for Diameter', () => {
      setup({ inputs: makeEquipmentInputs({ measurementOption: 0 }) });
      expect(unitsText()).toEqual(['in']);
    });

    it('shows rpm and not the small unit for Speed', () => {
      setup({ inputs: makeEquipmentInputs({ measurementOption: 1 }) });
      expect(unitsText()).toEqual(['rpm']);
    });
  });

  describe('baseline measurement validation messages', () => {
    it('shows no error container when valid', () => {
      setup();
      setDirtyBaseline(10);
      expect(errorContainer()).toBeNull();
    });

    it('shows no error container when invalid but pristine', () => {
      setup();
      component.equipmentCurveForm.controls.baselineMeasurement.setValue(null);
      fixture.detectChanges();
      expect(errorContainer()).toBeNull();
    });

    it('shows only the required message when empty', () => {
      setup();
      setDirtyBaseline(null);
      const container = errorContainer();
      expect(normalize(container.textContent)).toBe('Value required.');
    });

    it('shows the min message with the small unit for Diameter', () => {
      setup({ inputs: makeEquipmentInputs({ measurementOption: 0 }) });
      setDirtyBaseline(-1);
      const text = normalize(errorContainer().textContent);
      expect(text).not.toContain('Value required.');
      expect(text).toContain("Value can't be less than 0");
      expect(text).toContain('in');
      expect(text).not.toContain('rpm');
    });

    it('shows the min message with rpm for Speed', () => {
      setup({ inputs: makeEquipmentInputs({ measurementOption: 1 }) });
      setDirtyBaseline(-1);
      const text = normalize(errorContainer().textContent);
      expect(text).toContain("Value can't be less than 0");
      expect(text).toContain('rpm');
    });
  });

  describe('user actions', () => {
    it('focusField sets the focused calculator and current field', () => {
      setup({ equipmentType: 'fan' });
      component.focusField('baselineMeasurement');
      expect(curveService.focusedCalculator.getValue()).toBe('fan-curve');
      expect(curveService.currentField.getValue()).toBe('baselineMeasurement');
    });

    it('save pushes inputs from a valid form', () => {
      setup();
      component.equipmentCurveForm.controls.baselineMeasurement.setValue(900);
      component.save();
      expect(curveService.equipmentInputs.getValue()).toEqual({ measurementOption: 0, baselineMeasurement: 900, modificationMeasurementOption: 0 });
    });

    it('save pushes undefined for an invalid form', () => {
      setup();
      component.equipmentCurveForm.controls.baselineMeasurement.setValue(null);
      component.save();
      expect(curveService.equipmentInputs.getValue()).toBeUndefined();
    });

    it('changeMeasurementOption copies the option to the modification option and saves', () => {
      setup();
      component.equipmentCurveForm.controls.measurementOption.setValue(1);
      component.changeMeasurementOption();
      expect(component.equipmentCurveForm.controls.modificationMeasurementOption.value).toBe(1);
      expect(curveService.equipmentInputs.getValue().measurementOption).toBe(1);
      fixture.detectChanges();
      expect(unitsText()).toEqual(['rpm']);
    });
  });

  describe('resetForms', () => {
    it('rebuilds the form from the current service inputs when reset is triggered', () => {
      setup();
      curveService.equipmentInputs.next(makeEquipmentInputs({ measurementOption: 1, baselineMeasurement: 55 }));
      curveDataService.resetForms.next(true);
      expect(component.equipmentCurveForm.controls.baselineMeasurement.value).toBe(55);
    });

    it('ignores a false reset signal', () => {
      setup();
      const form = component.equipmentCurveForm;
      curveDataService.resetForms.next(false);
      expect(component.equipmentCurveForm).toBe(form);
    });
  });

  describe('destroy', () => {
    it('stops reacting to reset after destroy', () => {
      setup();
      const form = component.equipmentCurveForm;
      fixture.destroy();
      curveDataService.resetForms.next(true);
      expect(component.equipmentCurveForm).toBe(form);
    });
  });
});
