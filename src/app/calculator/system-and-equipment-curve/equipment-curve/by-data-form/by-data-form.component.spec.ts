import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule, UntypedFormArray, UntypedFormGroup } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { ByDataFormComponent } from './by-data-form.component';
import { EquipmentCurveService } from '../equipment-curve.service';
import { SystemAndEquipmentCurveService } from '../../system-and-equipment-curve.service';
import { CurveDataService } from '../../curve-data.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { ByDataInputs } from '../../../../shared/models/system-and-equipment-curve';

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const MOCK_SETTINGS = {
  fanFlowRate: 'ft3/min',
  fanPressureMeasurement: 'inH2o',
  fanPowerMeasurement: 'hp',
  flowMeasurement: 'gpm',
  distanceMeasurement: 'ft',
} as Settings;

function makeByDataInputs(rowCount: number = 3): ByDataInputs {
  const dataRows = [];
  for (let i = 0; i < rowCount; i++) {
    dataRows.push({ flow: (i + 1) * 100, yValue: (i + 1) * 10, power: i + 1 });
  }
  return { dataRows, dataOrder: 2, powerDataOrder: 1 };
}

function makeCurveServiceMock(inputs: ByDataInputs) {
  return {
    byDataInputs: new BehaviorSubject<ByDataInputs>(inputs),
    focusedCalculator: new BehaviorSubject<string>(undefined),
    currentField: new BehaviorSubject<string>('default'),
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('ByDataFormComponent', () => {
  let component: ByDataFormComponent;
  let fixture: ComponentFixture<ByDataFormComponent>;
  let curveService: ReturnType<typeof makeCurveServiceMock>;
  let curveDataService: { resetForms: BehaviorSubject<boolean> };
  let equipmentCurveService: EquipmentCurveService;

  function setup(options: { inputs?: ByDataInputs, equipmentType?: string } = {}): void {
    curveService = makeCurveServiceMock('inputs' in options ? options.inputs : makeByDataInputs());
    curveDataService = { resetForms: new BehaviorSubject<boolean>(false) };
    TestBed.overrideProvider(SystemAndEquipmentCurveService, { useValue: curveService });
    TestBed.overrideProvider(CurveDataService, { useValue: curveDataService });
    equipmentCurveService = TestBed.inject(EquipmentCurveService);
    fixture = TestBed.createComponent(ByDataFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('equipmentType', options.equipmentType ?? 'pump');
    fixture.componentRef.setInput('selectedFormView', 'Data');
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.detectChanges();
  }

  function rowForms(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('form form'));
  }

  function rowGroups(): Array<UntypedFormGroup> {
    return (component.byDataForm.controls.dataRows.value as UntypedFormArray).controls as Array<UntypedFormGroup>;
  }

  function errorText(row: HTMLElement, inputName: string): string | null {
    const container = row.querySelector(`input[name="${inputName}"]`).closest('.form-group').querySelector('.alert-danger');
    return container ? normalize(container.textContent) : null;
  }

  function setDirty(rowIndex: number, controlName: string, value: number | null): void {
    const control = rowGroups()[rowIndex].controls[controlName];
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [ByDataFormComponent, SettingsLabelStubPipe],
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
      const inputs = makeByDataInputs(3);
      setup({ inputs });
      expect(rowGroups().length).toBe(3);
      expect(component.byDataForm.controls.dataOrder.value).toBe(2);
      expect(curveService.byDataInputs.getValue()).toBe(inputs);
    });

    it('uses reset inputs when none exist', () => {
      setup({ inputs: undefined });
      expect(curveService.byDataInputs.getValue()).toEqual(equipmentCurveService.getResetByDataInputs());
      expect(rowGroups().length).toBe(4);
    });

    it('sets fan labels and units', () => {
      setup({ equipmentType: 'fan' });
      expect(component.formLabel).toBe('Fan Data');
      expect(component.yValueLabel).toBe('Pressure');
      expect(component.flowUnit).toBe('ft3/min');
      expect(component.yValueUnit).toBe('inH2o');
      expect(normalize(fixture.nativeElement.querySelector('label.group-label').textContent)).toBe('Fan Data');
    });

    it('sets pump labels and units', () => {
      setup({ equipmentType: 'pump' });
      expect(component.formLabel).toBe('Pump Data');
      expect(component.yValueLabel).toBe('Head');
      expect(component.flowUnit).toBe('gpm');
      expect(component.yValueUnit).toBe('ft');
    });

    it('renders orders 1 through 6 in both order dropdowns', () => {
      setup();
      ['#dataOrder', '#powerDataOrder'].forEach(id => {
        const options = Array.from(fixture.nativeElement.querySelectorAll(id + ' option')).map((o: HTMLElement) => normalize(o.textContent));
        expect(options).toEqual(['1', '2', '3', '4', '5', '6']);
      });
    });
  });

  describe('data rows', () => {
    it('renders one row form per data row with its values', () => {
      setup({ inputs: makeByDataInputs(3) });
      const rows = rowForms();
      expect(rows.length).toBe(3);
      rows.forEach((row, i) => {
        expect((row.querySelector('input[name="flow"]') as HTMLInputElement).value).toBe(String((i + 1) * 100));
        expect((row.querySelector('input[name="yValue"]') as HTMLInputElement).value).toBe(String((i + 1) * 10));
        expect((row.querySelector('input[name="power"]') as HTMLInputElement).value).toBe(String(i + 1));
      });
    });

    it('shows column labels only on the first row', () => {
      setup({ inputs: makeByDataInputs(3), equipmentType: 'pump' });
      const rows = rowForms();
      expect(rows[0].querySelectorAll('label.section-label').length).toBe(3);
      expect(rows[1].querySelectorAll('label.section-label').length).toBe(0);
      expect(rows[2].querySelectorAll('label.section-label').length).toBe(0);
      const labels = Array.from(rows[0].querySelectorAll('label.section-label')).map((l: HTMLElement) => normalize(l.textContent));
      expect(labels).toEqual(['Flow (gpm)', 'Head (ft)', 'Power (hp)']);
    });

    it('shows the remove icon on every row when there is more than one row', () => {
      setup({ inputs: makeByDataInputs(2) });
      rowForms().forEach(row => expect(row.querySelector('.fa-times-circle')).not.toBeNull());
    });

    it('hides the remove icon when there is only one row', () => {
      setup({ inputs: makeByDataInputs(1) });
      expect(rowForms()[0].querySelector('.fa-times-circle')).toBeNull();
    });

    it('addRow appends a zeroed row and saves', () => {
      setup({ inputs: makeByDataInputs(1) });
      component.addRow();
      fixture.detectChanges();
      expect(rowForms().length).toBe(2);
      expect(rowGroups()[1].value).toEqual({ flow: 0, yValue: 0, power: 0 });
      expect(curveService.byDataInputs.getValue().dataRows.length).toBe(2);
      expect(rowForms()[0].querySelector('.fa-times-circle')).not.toBeNull();
    });

    it('removeRow removes the row at the index and saves', () => {
      setup({ inputs: makeByDataInputs(3) });
      component.removeRow(1);
      fixture.detectChanges();
      expect(rowForms().length).toBe(2);
      expect(rowGroups().map(g => g.value.flow)).toEqual([100, 300]);
      expect(curveService.byDataInputs.getValue().dataRows.map(r => r.flow)).toEqual([100, 300]);
    });

    it('clicking the remove icon removes that row', () => {
      setup({ inputs: makeByDataInputs(3) });
      (rowForms()[2].querySelector('.fa-times-circle') as HTMLElement).click();
      fixture.detectChanges();
      expect(rowForms().length).toBe(2);
      expect(rowGroups().map(g => g.value.flow)).toEqual([100, 200]);
    });

    it('keeps the remaining row DOM nodes and values when the first row is removed (identity tracking)', () => {
      setup({ inputs: makeByDataInputs(3) });
      const before = rowForms();
      component.removeRow(0);
      fixture.detectChanges();
      const after = rowForms();
      expect(after.length).toBe(2);
      expect(after[0]).toBe(before[1]);
      expect(after[1]).toBe(before[2]);
      expect((after[0].querySelector('input[name="flow"]') as HTMLInputElement).value).toBe('200');
      expect(after[0].querySelectorAll('label.section-label').length).toBe(3);
    });

    it('hides the remove icon after removing down to one row', () => {
      setup({ inputs: makeByDataInputs(2) });
      component.removeRow(0);
      fixture.detectChanges();
      expect(rowForms()[0].querySelector('.fa-times-circle')).toBeNull();
    });
  });

  describe('row validation messages', () => {
    it('shows no errors for valid rows', () => {
      setup();
      const row = rowForms()[0];
      ['flow', 'yValue', 'power'].forEach(name => expect(errorText(row, name)).withContext(name).toBeNull());
    });

    it('hides the error for an invalid but pristine field', () => {
      setup();
      rowGroups()[0].controls.flow.setValue(null);
      fixture.detectChanges();
      expect(errorText(rowForms()[0], 'flow')).toBeNull();
    });

    ['flow', 'yValue', 'power'].forEach(name => {
      it(`shows only the required message when ${name} is empty`, () => {
        setup();
        setDirty(1, name, null);
        expect(errorText(rowForms()[1], name)).toBe('Value required.');
        expect(errorText(rowForms()[0], name)).toBeNull();
      });
    });

    it('shows the max message with the flow unit', () => {
      setup({ equipmentType: 'fan' });
      setDirty(0, 'flow', 2000000);
      expect(errorText(rowForms()[0], 'flow')).toBe('Value cannot be greater than 1,000,000 ft3/min.');
    });

    it('shows the min message with the y-value unit', () => {
      setup({ equipmentType: 'pump' });
      setDirty(0, 'yValue', -1);
      expect(errorText(rowForms()[0], 'yValue')).toBe('Value must be greater than 0 ft.');
    });

    it('shows the min message with the power unit', () => {
      setup();
      setDirty(0, 'power', -1);
      expect(errorText(rowForms()[0], 'power')).toBe('Value must be greater than 0 hp.');
    });
  });

  describe('user actions', () => {
    it('save pushes inputs from a valid form', () => {
      setup({ inputs: makeByDataInputs(2) });
      rowGroups()[0].controls.flow.setValue(50);
      component.save();
      const saved = curveService.byDataInputs.getValue();
      expect(saved.dataRows[0].flow).toBe(50);
      expect(saved.dataOrder).toBe(2);
      expect(saved.powerDataOrder).toBe(1);
    });

    it('save pushes undefined when the order is missing', () => {
      setup();
      component.byDataForm.controls.dataOrder.setValue(null);
      component.save();
      expect(curveService.byDataInputs.getValue()).toBeUndefined();
    });

    const invalidRowCases = [
      { name: 'negative yValue', control: 'yValue', value: -1 },
      { name: 'negative power', control: 'power', value: -1 },
      { name: 'flow over the max', control: 'flow', value: 2000000 },
    ];
    invalidRowCases.forEach(c => {
      it(`save pushes undefined when a row has ${c.name}`, () => {
        setup({ inputs: makeByDataInputs(2) });
        rowGroups()[0].controls[c.control].setValue(c.value);
        component.save();
        expect(curveService.byDataInputs.getValue()).toBeUndefined();
      });
    });

    it('focusField sets the focused calculator and current field', () => {
      setup({ equipmentType: 'fan' });
      component.focusField('flow');
      expect(curveService.focusedCalculator.getValue()).toBe('fan');
      expect(curveService.currentField.getValue()).toBe('flow');
    });
  });

  describe('resetForms', () => {
    it('rebuilds the form from the current service inputs when reset is triggered', () => {
      setup({ inputs: makeByDataInputs(2) });
      curveService.byDataInputs.next(makeByDataInputs(5));
      curveDataService.resetForms.next(true);
      fixture.detectChanges();
      expect(rowForms().length).toBe(5);
    });
  });

  describe('destroy', () => {
    it('stops reacting to reset after destroy', () => {
      setup();
      const form = component.byDataForm;
      fixture.destroy();
      curveDataService.resetForms.next(true);
      expect(component.byDataForm).toBe(form);
    });
  });
});
