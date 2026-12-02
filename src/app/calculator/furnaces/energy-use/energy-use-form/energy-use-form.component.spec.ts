import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { EnergyUseFormComponent } from './energy-use-form.component';
import { EnergyUseService } from '../energy-use.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { FlowCalculations } from '../../../../shared/models/phast/flowCalculations';
import { Settings } from '../../../../shared/models/settings';

function makeFlowCalculations(overrides: Partial<FlowCalculations> = {}): FlowCalculations {
  return {
    gasType: 0,
    specificGravity: 0.657,
    orificeDiameter: 3.5,
    insidePipeDiameter: 8,
    sectionType: 1,
    dischargeCoefficient: 0.6,
    gasHeatingValue: 1032.44,
    gasTemperature: 85,
    gasPressure: 85,
    orificePressureDrop: 10,
    operatingTime: 10,
    ...overrides,
  };
}

function makeSettings(unitsOfMeasure: string): Settings {
  return { unitsOfMeasure } as Settings;
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

// field id -> [imperial unit text, metric unit text]
const UNIT_FIELDS: Array<[field: string, imperial: string, metric: string]> = [
  ['orificeDiameter', 'in', 'cm'],
  ['insidePipeDiameter', 'in', 'cm'],
  ['orificePressureDrop', 'in W.C.', 'cm W.C.'],
  ['gasTemperature', '℉', '℃'],
  ['gasPressure', 'psig', 'kPa'],
  ['gasHeatingValue', 'Btu/ft3', 'kJ/Nm3'],
];

// fields with only a required validator
const REQUIRED_ONLY_FIELDS: Array<string> = [
  'orificePressureDrop', 'gasTemperature', 'gasPressure', 'gasHeatingValue', 'specificGravity',
];

// fields with required + min(0) validators
const REQUIRED_MIN_FIELDS: Array<string> = ['operatingTime', 'orificeDiameter', 'insidePipeDiameter'];

const RATIO_ERROR = 'Orifice diameter cannot be more than 70% of pipe diameter';

describe('EnergyUseFormComponent', () => {
  let component: EnergyUseFormComponent;
  let fixture: ComponentFixture<EnergyUseFormComponent>;
  let convertUnitsServiceSpy: jasmine.SpyObj<ConvertUnitsService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getFormGroup(field: string): HTMLElement {
    return query(`#${field}`).closest('.form-group') as HTMLElement;
  }

  function getUnitText(field: string): Array<string> {
    return Array.from(getFormGroup(field).querySelectorAll('.input-group-addon.units'))
      .map((unit: HTMLElement) => collapseWhitespace(unit.textContent));
  }

  function getErrorBlock(field: string): HTMLElement | null {
    return getFormGroup(field).querySelector('.alert-danger');
  }

  function getErrorMessages(field: string): Array<string> {
    const block = getErrorBlock(field);
    if (!block) {
      return [];
    }
    return Array.from(block.children).map((span: Element) => collapseWhitespace(span.textContent));
  }

  function setDirtyValue(field: string, value: number): void {
    component.form.controls[field].setValue(value);
    component.form.controls[field].markAsDirty();
    fixture.detectChanges();
  }

  function createComponent(unitsOfMeasure: string = 'Imperial', flowCalculations: FlowCalculations = makeFlowCalculations()): void {
    fixture = TestBed.createComponent(EnergyUseFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('flowCalculations', flowCalculations);
    fixture.componentRef.setInput('flowCalculationResults', { flow: 0, heatInput: 0, totalFlow: 0 });
    fixture.componentRef.setInput('settings', makeSettings(unitsOfMeasure));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    convertUnitsServiceSpy = jasmine.createSpyObj('ConvertUnitsService', ['value', 'roundVal']);

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [EnergyUseFormComponent],
      providers: [
        EnergyUseService,
        UntypedFormBuilder,
        { provide: ConvertUnitsService, useValue: convertUnitsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    beforeEach(() => createComponent());

    it('creates the component', () => {
      expect(component).toBeTruthy();
    });

    it('builds the form from the flow calculations input', () => {
      expect(component.form.value).toEqual(jasmine.objectContaining({
        gasType: 0,
        orificeDiameter: 3.5,
        insidePipeDiameter: 8,
        operatingTime: 10,
      }));
    });
  });

  describe('option lists', () => {
    beforeEach(() => createComponent());

    it('renders one gas option per gas type', () => {
      const options = Array.from(query('#gasType').querySelectorAll('option')).map((o: HTMLElement) => o.textContent.trim());
      expect(options).toEqual(['Natural Gas', 'Oxygen', 'Nitrogen', 'Hydrogen', 'Carbon Dioxide', 'Air', 'Other']);
    });

    it('renders one orifice type option per section option', () => {
      const options = Array.from(query('#sectionType').querySelectorAll('option')).map((o: HTMLElement) => o.textContent.trim());
      expect(options).toEqual(['Square Edge', 'Sharp Edge', 'Venturi']);
    });
  });

  describe('unit labels', () => {
    UNIT_FIELDS.forEach(([field, imperial, metric]) => {
      it(`shows only the imperial unit for ${field} in Imperial`, () => {
        createComponent('Imperial');
        expect(getUnitText(field)).toEqual([imperial]);
      });

      it(`shows only the metric unit for ${field} in Metric`, () => {
        createComponent('Metric');
        expect(getUnitText(field)).toEqual([metric]);
      });

      it(`shows no unit for ${field} for another unit system`, () => {
        createComponent('Other');
        expect(getUnitText(field)).toEqual([]);
      });
    });

    it('shows the operating time unit regardless of unit system', () => {
      createComponent('Metric');
      expect(getUnitText('operatingTime')).toEqual(['hrs']);
    });
  });

  describe('validation messages', () => {
    beforeEach(() => createComponent());

    it('shows no error blocks for a valid pristine form', () => {
      expect(fixture.nativeElement.querySelectorAll('.alert-danger').length).toBe(0);
    });

    it('hides the error block for an invalid but pristine control', () => {
      component.form.controls.operatingTime.setValue(null);
      fixture.detectChanges();
      expect(getErrorBlock('operatingTime')).toBeNull();
    });

    [...REQUIRED_ONLY_FIELDS, ...REQUIRED_MIN_FIELDS, 'dischargeCoefficient'].forEach((field: string) => {
      it(`shows only the required message for an empty dirty ${field}`, () => {
        setDirtyValue(field, null);
        expect(getErrorMessages(field)).toEqual(['Value required.']);
      });
    });

    REQUIRED_MIN_FIELDS.forEach((field: string) => {
      it(`shows only the min message for a negative dirty ${field}`, () => {
        setDirtyValue(field, -1);
        expect(getErrorMessages(field)).toEqual(['Value cannot not be lower than 0.']);
      });
    });

    it('shows the range message for a discharge coefficient above 1', () => {
      setDirtyValue('dischargeCoefficient', 1.5);
      expect(getErrorMessages('dischargeCoefficient')).toEqual(['Discharge coefficient must be between 0 and 1']);
    });

    it('shows the range message for a discharge coefficient below 0', () => {
      setDirtyValue('dischargeCoefficient', -0.5);
      expect(getErrorMessages('dischargeCoefficient')).toEqual(['Discharge coefficient must be between 0 and 1']);
    });

    it('hides the error block once a dirty control becomes valid again', () => {
      setDirtyValue('gasPressure', null);
      setDirtyValue('gasPressure', 50);
      expect(getErrorBlock('gasPressure')).toBeNull();
    });
  });

  describe('orifice to pipe ratio error', () => {
    beforeEach(() => createComponent());

    it('sets the ratio error when the orifice diameter exceeds 70% of the pipe diameter', () => {
      component.form.controls.orificeDiameter.setValue(7);
      component.calculate();
      expect(component.insidePipeDiameterError).toBe(RATIO_ERROR);
    });

    it('clears the ratio error when the ratio is back in range', () => {
      component.form.controls.orificeDiameter.setValue(7);
      component.calculate();
      component.form.controls.orificeDiameter.setValue(2);
      component.calculate();
      expect(component.insidePipeDiameterError).toBeNull();
    });

    it('shows the ratio error alongside the required message when the pipe diameter is empty and dirty', () => {
      component.form.controls.orificeDiameter.setValue(-1);
      setDirtyValue('insidePipeDiameter', null);
      component.insidePipeDiameterError = RATIO_ERROR;
      fixture.detectChanges();
      expect(getErrorMessages('insidePipeDiameter')).toEqual(['Value required.', RATIO_ERROR]);
    });

    it('does not show the ratio error while the pipe diameter control is valid', () => {
      component.form.controls.orificeDiameter.setValue(7);
      component.calculate();
      fixture.detectChanges();
      expect(getErrorBlock('insidePipeDiameter')).toBeNull();
    });

    it('hides the ratio message inside the error block when there is no ratio error', () => {
      setDirtyValue('insidePipeDiameter', null);
      expect(getErrorMessages('insidePipeDiameter')).toEqual(['Value required.']);
    });
  });

  describe('user actions', () => {
    beforeEach(() => createComponent());

    it('emits calculate when calculate runs', () => {
      const emitSpy = spyOn(component.emitCalculate, 'emit');
      component.calculate();
      expect(emitSpy).toHaveBeenCalledWith(true);
    });

    it('emits the focused field name', () => {
      const emitSpy = spyOn(component.changeField, 'emit');
      component.focusField('gasPressure');
      expect(emitSpy).toHaveBeenCalledWith('gasPressure');
    });

    const SECTION_COEFFICIENTS: Array<[sectionType: number, coefficient: number]> = [[0, 0.5], [1, 0.6], [2, 0.8]];
    SECTION_COEFFICIENTS.forEach(([sectionType, coefficient]) => {
      it(`sets the discharge coefficient to ${coefficient} for orifice type ${sectionType}`, () => {
        component.form.controls.sectionType.setValue(sectionType);
        component.setDischargeCoefficient();
        expect(component.form.controls.dischargeCoefficient.value).toBe(coefficient);
      });
    });

    it('sets heating value and specific gravity for hydrogen in Imperial', () => {
      component.form.controls.gasType.setValue(3);
      component.setHHVandSG();
      expect(component.form.controls.gasHeatingValue.value).toBe(325);
      expect(component.form.controls.specificGravity.value).toBe(0.0696);
      expect(convertUnitsServiceSpy.value).not.toHaveBeenCalled();
    });
  });
});
