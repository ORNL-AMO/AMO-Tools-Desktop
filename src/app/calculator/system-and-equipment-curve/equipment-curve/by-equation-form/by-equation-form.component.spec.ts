import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { ByEquationFormComponent } from './by-equation-form.component';
import { EquipmentCurveService } from '../equipment-curve.service';
import { SystemAndEquipmentCurveService } from '../../system-and-equipment-curve.service';
import { CurveDataService } from '../../curve-data.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { ByEquationInputs } from '../../../../shared/models/system-and-equipment-curve';

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const MOCK_SETTINGS = {
  unitsOfMeasure: 'Imperial',
  fanFlowRate: 'ft3/min',
  fanPowerMeasurement: 'hp',
  flowMeasurement: 'gpm',
  powerMeasurement: 'kW',
} as Settings;

const FLOW_FIELDS = ['flowTwo', 'flowThree', 'flowFour', 'flowFive', 'flowSix'];
const POWER_FLOW_FIELDS = ['powerFlowTwo', 'powerFlowThree', 'powerFlowFour', 'powerFlowFive', 'powerFlowSix'];

function makeByEquationInputs(overrides: Partial<ByEquationInputs> = {}): ByEquationInputs {
  return {
    maxFlow: 1000, equationOrder: 3, constant: 100, flow: 1, flowTwo: 2, flowThree: 3, flowFour: 4, flowFive: 5, flowSix: 6,
    powerConstant: 10, powerOrder: 1, powerFlow: 1, powerFlowTwo: 2, powerFlowThree: 3, powerFlowFour: 4, powerFlowFive: 5, powerFlowSix: 6,
    ...overrides,
  };
}

function makeCurveServiceMock(inputs: ByEquationInputs) {
  return {
    byEquationInputs: new BehaviorSubject<ByEquationInputs>(inputs),
    focusedCalculator: new BehaviorSubject<string>(undefined),
    currentField: new BehaviorSubject<string>('default'),
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('ByEquationFormComponent', () => {
  let component: ByEquationFormComponent;
  let fixture: ComponentFixture<ByEquationFormComponent>;
  let curveService: ReturnType<typeof makeCurveServiceMock>;
  let curveDataService: { resetForms: BehaviorSubject<boolean> };
  let equipmentCurveService: EquipmentCurveService;

  function setup(options: { inputs?: ByEquationInputs, equipmentType?: string } = {}): void {
    curveService = makeCurveServiceMock('inputs' in options ? options.inputs : makeByEquationInputs());
    curveDataService = { resetForms: new BehaviorSubject<boolean>(false) };
    TestBed.overrideProvider(SystemAndEquipmentCurveService, { useValue: curveService });
    TestBed.overrideProvider(CurveDataService, { useValue: curveDataService });
    equipmentCurveService = TestBed.inject(EquipmentCurveService);
    fixture = TestBed.createComponent(ByEquationFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('equipmentType', options.equipmentType ?? 'pump');
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.detectChanges();
  }

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function errorText(inputId: string): string | null {
    const container = query('#' + inputId).closest('.form-group').querySelector('.alert-danger');
    return container ? normalize(container.textContent) : null;
  }

  function setDirty(controlName: string, value: number | null): void {
    component.byEquationForm.controls[controlName].setValue(value);
    component.byEquationForm.controls[controlName].markAsDirty();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [ByEquationFormComponent, SettingsLabelStubPipe],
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
    it('builds the form from existing inputs', () => {
      const inputs = makeByEquationInputs({ maxFlow: 777 });
      setup({ inputs });
      expect(component.byEquationForm.controls.maxFlow.value).toBe(777);
      expect(curveService.byEquationInputs.getValue()).toBe(inputs);
    });

    it('uses the fan default when no inputs exist for fan', () => {
      setup({ inputs: undefined, equipmentType: 'fan' });
      expect(curveService.byEquationInputs.getValue()).toEqual(equipmentCurveService.getFanByEquationDefault(MOCK_SETTINGS));
      expect(component.byEquationForm.controls.maxFlow.value).toBe(187300);
    });

    it('uses the reset inputs when no inputs exist for pump', () => {
      setup({ inputs: undefined, equipmentType: 'pump' });
      expect(curveService.byEquationInputs.getValue()).toEqual(equipmentCurveService.getResetByEquationInputs());
    });

    it('sets fan label and units', () => {
      setup({ equipmentType: 'fan' });
      expect(component.formLabel).toBe('Pressure Equation Coefficients');
      expect(component.flowUnit).toBe('ft3/min');
      expect(component.powerUnit).toBe('hp');
      expect(normalize(query('label.group-label').textContent)).toBe('Pressure Equation Coefficients');
    });

    it('sets pump label and units', () => {
      setup({ equipmentType: 'pump' });
      expect(component.formLabel).toBe('Head Equation Coefficients');
      expect(component.flowUnit).toBe('gpm');
      expect(component.powerUnit).toBe('kW');
    });

    it('renders orders 1 through 6 in both order dropdowns', () => {
      setup();
      ['#equationOrder', '#powerOrder'].forEach(id => {
        const options = Array.from(fixture.nativeElement.querySelectorAll(id + ' option')).map((o: HTMLElement) => normalize(o.textContent));
        expect(options).toEqual(['1', '2', '3', '4', '5', '6']);
      });
    });
  });

  describe('equation order field visibility', () => {
    [1, 2, 3, 4, 5, 6].forEach(order => {
      it(`shows flow terms up to order ${order} only`, () => {
        setup({ inputs: makeByEquationInputs({ equationOrder: order }) });
        FLOW_FIELDS.forEach((field, i) => {
          expect(!!query('#' + field)).withContext(field).toBe(i + 2 <= order);
        });
      });
    });

    it('updates visible terms when the order changes', () => {
      setup({ inputs: makeByEquationInputs({ equationOrder: 1 }) });
      component.byEquationForm.controls.equationOrder.setValue(4);
      fixture.detectChanges();
      expect(query('#flowFour')).not.toBeNull();
      expect(query('#flowFive')).toBeNull();
    });
  });

  describe('power order field visibility', () => {
    [1, 2, 3, 4, 5, 6].forEach(order => {
      it(`shows power flow terms up to order ${order} only`, () => {
        setup({ inputs: makeByEquationInputs({ powerOrder: order }) });
        POWER_FLOW_FIELDS.forEach((field, i) => {
          expect(!!query('#' + field)).withContext(field).toBe(i + 2 <= order);
        });
      });
    });
  });

  describe('validation messages', () => {
    it('shows no errors for a valid pristine form', () => {
      setup({ inputs: makeByEquationInputs({ equationOrder: 6, powerOrder: 6 }) });
      ['maxFlow', 'constant', 'flow', 'powerConstant', 'powerFlow', ...FLOW_FIELDS, ...POWER_FLOW_FIELDS].forEach(field => {
        expect(errorText(field)).withContext(field).toBeNull();
      });
    });

    it('hides the error for an invalid but pristine field', () => {
      setup();
      component.byEquationForm.controls.constant.setValue(null);
      fixture.detectChanges();
      expect(errorText('constant')).toBeNull();
    });

    const requiredFields = ['maxFlow', 'constant', 'flow', 'powerConstant', 'powerFlow', ...FLOW_FIELDS, ...POWER_FLOW_FIELDS];
    requiredFields.forEach(field => {
      it(`shows only the required message when ${field} is empty`, () => {
        setup({ inputs: makeByEquationInputs({ equationOrder: 6, powerOrder: 6 }) });
        setDirty(field, null);
        expect(errorText(field)).toBe('Value required.');
      });
    });

    it('shows the max message with the flow unit for maxFlow', () => {
      setup();
      setDirty('maxFlow', 2000000);
      expect(errorText('maxFlow')).toBe("Value can't be greater than 1000000 gpm.");
    });

    it('shows the min message with the flow unit for maxFlow', () => {
      setup();
      setDirty('maxFlow', -1);
      expect(errorText('maxFlow')).toBe("Value can't be less than 0 gpm.");
    });

    it('shows the min message for constant', () => {
      setup();
      setDirty('constant', -1);
      expect(errorText('constant')).toBe("Value can't be less than 0.");
    });

    it('shows the min message for powerConstant', () => {
      setup();
      setDirty('powerConstant', -1);
      expect(errorText('powerConstant')).toBe("Value can't be less than 0.");
    });
  });

  describe('user actions', () => {
    it('save pushes inputs from a valid form', () => {
      setup();
      component.byEquationForm.controls.constant.setValue(42);
      component.save();
      expect(curveService.byEquationInputs.getValue()).toEqual(makeByEquationInputs({ constant: 42 }));
    });

    it('save pushes undefined for an invalid form', () => {
      setup();
      component.byEquationForm.controls.constant.setValue(null);
      component.save();
      expect(curveService.byEquationInputs.getValue()).toBeUndefined();
    });

    it('focusField sets the focused calculator and current field', () => {
      setup({ equipmentType: 'pump' });
      component.focusField('maxFlow');
      expect(curveService.focusedCalculator.getValue()).toBe('pump-curve');
      expect(curveService.currentField.getValue()).toBe('maxFlow');
    });
  });

  describe('resetForms', () => {
    it('rebuilds the form from the current service inputs when reset is triggered', () => {
      setup();
      curveService.byEquationInputs.next(makeByEquationInputs({ equationOrder: 6 }));
      curveDataService.resetForms.next(true);
      fixture.detectChanges();
      expect(component.byEquationForm.controls.equationOrder.value).toBe(6);
      expect(query('#flowSix')).not.toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops reacting to reset after destroy', () => {
      setup();
      const form = component.byEquationForm;
      fixture.destroy();
      curveDataService.resetForms.next(true);
      expect(component.byEquationForm).toBe(form);
    });
  });
});
