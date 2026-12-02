import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { O2EnrichmentFormComponent } from './o2-enrichment-form.component';
import { O2EnrichmentService } from '../o2-enrichment.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { OperatingHours } from '../../../../shared/models/operations';
import { EnrichmentInput, EnrichmentInputData, EnrichmentOutput, EnrichmentOutputData } from '../../../../shared/models/phast/o2Enrichment';

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

function makeInputData(name: string, isBaseline: boolean, overrides: Partial<EnrichmentInputData> = {}): EnrichmentInputData {
  return {
    name: name,
    isBaseline: isBaseline,
    operatingHours: 8640,
    o2CombAir: isBaseline ? 21 : 30,
    flueGasTemp: 1800,
    o2FlueGas: 5,
    combAirTemp: 100,
    fuelConsumption: isBaseline ? 10 : undefined,
    fuelCost: 3.99,
    ...overrides,
  };
}

function makeInputs(): Array<EnrichmentInput> {
  return [
    { inputData: makeInputData('Baseline', true) },
    { inputData: makeInputData('Modification', false) },
  ];
}

function makeOutput(overrides: Partial<EnrichmentOutputData> = {}): EnrichmentOutput {
  return {
    outputData: {
      availableHeatInput: 45.4,
      annualFuelCost: 123456,
      fuelConsumption: 10.25,
      fuelSavings: 12.34,
      annualCostSavings: 7890,
      ...overrides,
    }
  };
}

function strip(text: string): string {
  return text.replace(/\s+/g, '');
}

const ERROR_CASES: Array<{ field: string, errors: object, message: string, isBaseline?: boolean }> = [
  { field: 'operatingHours', errors: { required: true }, message: 'Value required.' },
  { field: 'operatingHours', errors: { min: { min: 0 } }, message: "Value can't be less than 0." },
  { field: 'fuelCost', errors: { required: true }, message: 'Value required.' },
  { field: 'fuelCost', errors: { min: { min: 0 } }, message: "Value can't be less than 0." },
  { field: 'o2CombAir', errors: { required: true }, message: 'Value required.', isBaseline: false },
  { field: 'o2CombAir', errors: { max: { max: 100 } }, message: "Value can't be greater than 100 %.", isBaseline: false },
  { field: 'o2CombAir', errors: { min: { min: 21 } }, message: "Value can't be less than 21 %.", isBaseline: false },
  { field: 'combAirTemp', errors: { required: true }, message: 'Value required.' },
  { field: 'combAirTemp', errors: { max: { max: 1800 } }, message: "Value can't be greater than 1800 ℉ ." },
  { field: 'combAirTemp', errors: { min: { min: 0 } }, message: "Value can't be less than 0 ℉." },
  { field: 'o2FlueGas', errors: { required: true }, message: 'Value required.' },
  { field: 'o2FlueGas', errors: { max: { max: 100 } }, message: "Value can't be greater than 100 %." },
  { field: 'o2FlueGas', errors: { min: { min: 0 } }, message: "Value can't be less than 0 %." },
  { field: 'flueGasTemp', errors: { required: true }, message: 'Value required.' },
  { field: 'flueGasTemp', errors: { max: { max: 4000 } }, message: "Value can't be greater than 4000 ℉ ." },
  { field: 'flueGasTemp', errors: { min: { min: 0 } }, message: "Value can't be less than 0 ℉." },
  { field: 'fuelConsumption', errors: { required: true }, message: 'Value required.' },
];

const UNIT_CASES: Array<{ field: string, imperial: string, metric: string }> = [
  { field: 'combAirTemp', imperial: '℉', metric: '℃' },
  { field: 'flueGasTemp', imperial: '℉', metric: '℃' },
  { field: 'fuelConsumption', imperial: 'MMBtu/hr', metric: 'GJ/hr' },
];

describe('O2EnrichmentFormComponent', () => {
  let component: O2EnrichmentFormComponent;
  let fixture: ComponentFixture<O2EnrichmentFormComponent>;
  let serviceSpy: jasmine.SpyObj<O2EnrichmentService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function formGroup(field: string): HTMLElement {
    return query(`#${field}`).closest('.form-group') as HTMLElement;
  }

  function errorText(field: string): string | null {
    const alert = formGroup(field).querySelector('.alert-danger');
    return alert ? alert.textContent : null;
  }

  function buttonTexts(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('form button'))
      .map((button: HTMLElement) => button.textContent.replace(/\s+/g, ' ').trim());
  }

  // [label, value] pairs of the current-case results block.
  function resultRows(): Array<[string, string]> {
    return Array.from(fixture.nativeElement.querySelectorAll('label.font-weight-bold'))
      .map((label: HTMLElement) => [label.textContent.trim(), label.nextElementSibling.textContent.replace(/\s+/g, ' ').trim()] as [string, string]);
  }

  function createComponent(inputs: { index?: number, unitsOfMeasure?: string } = {}): void {
    serviceSpy.currentEnrichmentIndex.next(inputs.index ?? 0);
    fixture = TestBed.createComponent(O2EnrichmentFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: inputs.unitsOfMeasure ?? 'Imperial', energyResultUnit: 'MMBtu' } as Settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('O2EnrichmentService', ['addModification', 'removeModification']);
    serviceSpy.enrichmentInputs = new BehaviorSubject<Array<EnrichmentInput>>(makeInputs());
    serviceSpy.enrichmentOutputs = new BehaviorSubject<Array<EnrichmentOutput>>([makeOutput(), makeOutput()]);
    serviceSpy.currentEnrichmentIndex = new BehaviorSubject<number>(0);
    serviceSpy.currentField = new BehaviorSubject<string>(undefined);

    await TestBed.configureTestingModule({
      declarations: [O2EnrichmentFormComponent, SettingsLabelStubPipe],
      imports: [ReactiveFormsModule],
      providers: [ConvertUnitsService, { provide: O2EnrichmentService, useValue: serviceSpy }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('builds the baseline form with the O2 in air locked', () => {
      createComponent({ index: 0 });
      expect(component.currentEnrichmentIndex).toBe(0);
      expect(component.o2Form.controls.name.value).toBe('Baseline');
      expect(component.o2Form.controls.o2CombAir.disabled).toBeTrue();
      expect(component.currentEnrichmentOutput).toBe(serviceSpy.enrichmentOutputs.getValue()[0]);
    });

    it('builds a modification form with the O2 in air editable', () => {
      createComponent({ index: 1 });
      expect(component.o2Form.controls.name.value).toBe('Modification');
      expect(component.o2Form.controls.o2CombAir.enabled).toBeTrue();
    });
  });

  describe('observers', () => {
    it('rebuilds the form when the current index changes', () => {
      createComponent({ index: 0 });
      serviceSpy.currentEnrichmentIndex.next(1);
      expect(component.currentEnrichmentIndex).toBe(1);
      expect(component.o2Form.controls.name.value).toBe('Modification');
      expect(component.currentEnrichmentOutput).toBe(serviceSpy.enrichmentOutputs.getValue()[1]);
    });
  });

  describe('user actions', () => {
    it('calculate replaces the current input and publishes the inputs', () => {
      createComponent({ index: 1 });
      component.o2Form.controls.fuelCost.setValue(7);
      component.calculate();
      const inputs = serviceSpy.enrichmentInputs.getValue();
      expect(inputs[1].inputData.fuelCost).toBe(7);
      expect(inputs[0].inputData.name).toBe('Baseline');
    });

    it('addModification passes the form to the service', () => {
      createComponent();
      component.addModification();
      expect(serviceSpy.addModification).toHaveBeenCalledWith(component.o2Form);
    });

    it('removeModification removes the current index', () => {
      createComponent({ index: 1 });
      component.removeModification();
      expect(serviceSpy.removeModification).toHaveBeenCalledWith(1);
    });

    it('changeField publishes the field', () => {
      createComponent();
      component.changeField('o2FlueGas');
      expect(serviceSpy.currentField.getValue()).toBe('o2FlueGas');
    });

    it('updateOperatingHours patches the control, recalculates, and closes the modal', () => {
      createComponent();
      component.openOperatingHoursModal(component.o2Form.controls.operatingHours);
      component.updateOperatingHours({ hoursPerYear: 4000 } as OperatingHours);
      expect(component.o2Form.controls.operatingHours.value).toBe(4000);
      expect(serviceSpy.operatingHours).toEqual({ hoursPerYear: 4000 } as OperatingHours);
      expect(serviceSpy.enrichmentInputs.getValue()[0].inputData.operatingHours).toBe(4000);
      expect(component.showOperatingHoursModal).toBeFalse();
    });
  });

  describe('template visibility', () => {
    it('labels the baseline as combustion with air', () => {
      createComponent({ index: 0 });
      const label = query('label.group-label').textContent;
      expect(label).toContain('Combustion With Air');
      expect(label).not.toContain('Enriched Air');
    });

    it('labels a modification as combustion with enriched air', () => {
      createComponent({ index: 1 });
      const label = query('label.group-label').textContent;
      expect(label).toContain('Combustion With O2 Enriched Air');
      expect(label).not.toContain('Combustion With Air');
    });

    it('shows the case name with an edit button until editing starts', () => {
      createComponent();
      expect(query('.fa-pencil')).not.toBeNull();
      expect(query('.line-name-label').textContent).toContain('Baseline');
      expect(query('#name')).toBeNull();
      component.editCaseName();
      fixture.detectChanges();
      expect(query('.fa-pencil')).toBeNull();
      expect(query('#name')).not.toBeNull();
      component.doneEditingName();
      fixture.detectChanges();
      expect(query('#name')).toBeNull();
    });

    it('shows the name error only for a dirty empty name', () => {
      createComponent();
      component.editCaseName();
      fixture.detectChanges();
      expect(query('.line-name-label .alert-danger')).toBeNull();
      component.o2Form.controls.name.setValue('');
      component.o2Form.controls.name.markAsDirty();
      fixture.detectChanges();
      expect(query('.line-name-label .alert-danger').textContent.trim()).toBe('Please enter a name.');
    });

    it('shows the fuel consumption only for the baseline', () => {
      createComponent({ index: 0 });
      expect(query('#fuelConsumption')).not.toBeNull();
    });

    it('hides the fuel consumption for a modification', () => {
      createComponent({ index: 1 });
      expect(query('#fuelConsumption')).toBeNull();
    });

    it('shows the add modification button for the baseline', () => {
      createComponent({ index: 0 });
      expect(buttonTexts()).toEqual(['Add Modification']);
      expect(query('#removeBtn')).toBeNull();
    });

    it('shows the add line and remove buttons for a modification', () => {
      createComponent({ index: 1 });
      expect(buttonTexts()).toEqual(['Add New Line', 'Remove line']);
    });

    UNIT_CASES.forEach(unitCase => {
      it(`shows the imperial unit for ${unitCase.field}`, () => {
        createComponent({ unitsOfMeasure: 'Imperial' });
        const text = formGroup(unitCase.field).querySelector('.input-group').textContent;
        expect(text).toContain(unitCase.imperial);
        expect(text).not.toContain(unitCase.metric);
      });

      it(`shows the metric unit for ${unitCase.field}`, () => {
        createComponent({ unitsOfMeasure: 'Metric' });
        const text = formGroup(unitCase.field).querySelector('.input-group').textContent;
        expect(text).toContain(unitCase.metric);
        expect(text).not.toContain(unitCase.imperial);
      });
    });

    it('shows no errors for valid dirty fields', () => {
      createComponent();
      component.o2Form.controls.operatingHours.markAsDirty();
      fixture.detectChanges();
      expect(errorText('operatingHours')).toBeNull();
    });

    it('shows no errors for pristine invalid fields', () => {
      createComponent();
      component.o2Form.controls.operatingHours.setErrors({ required: true });
      fixture.detectChanges();
      expect(errorText('operatingHours')).toBeNull();
    });

    ERROR_CASES.forEach(errorCase => {
      it(`shows "${errorCase.message}" for ${errorCase.field}`, () => {
        createComponent({ index: errorCase.isBaseline === false ? 1 : 0 });
        const control = component.o2Form.controls[errorCase.field];
        control.markAsDirty();
        control.setErrors(errorCase.errors);
        fixture.detectChanges();
        expect(strip(errorText(errorCase.field))).toBe(strip(errorCase.message));
      });
    });

    it('shows metric units in the temperature range errors', () => {
      createComponent({ unitsOfMeasure: 'Metric' });
      const control = component.o2Form.controls.flueGasTemp;
      control.markAsDirty();
      control.setErrors({ max: { max: 2000 }, min: { min: 0 } });
      fixture.detectChanges();
      expect(strip(errorText('flueGasTemp'))).toBe(strip("Value can't be greater than 2000 ℃ . Value can't be less than 0 ℃."));
    });

    it('hides the results block without a current output', () => {
      serviceSpy.enrichmentOutputs.next([]);
      createComponent();
      expect(resultRows()).toEqual([]);
      expect(fixture.nativeElement.textContent).toContain('Baseline Results');
    });

    it('shows the baseline results for the first case', () => {
      createComponent({ index: 0 });
      expect(resultRows()).toEqual([
        ['Available Heat', '45 % of HHV'],
        ['Annual Fuel Cost', '$123,456'],
      ]);
    });

    it('shows dashes for missing baseline results', () => {
      serviceSpy.enrichmentOutputs.next([makeOutput({ availableHeatInput: 0, annualFuelCost: 0 })]);
      createComponent({ index: 0 });
      expect(resultRows()).toEqual([
        ['Available Heat', '— —'],
        ['Annual Fuel Cost', '— —'],
      ]);
    });

    it('shows the modification results for later cases', () => {
      createComponent({ index: 1 });
      expect(resultRows()).toEqual([
        ['Fuel Consumption', '10.3 MMBtu/hr'],
        ['Available Heat', '45 % of HHV'],
        ['Fuel Savings', '12.3 %'],
        ['Annual Fuel Cost', '$123,456'],
        ['Annual Cost Savings', '$7,890'],
      ]);
    });

    it('shows the metric fuel consumption result unit', () => {
      createComponent({ index: 1, unitsOfMeasure: 'Metric' });
      expect(resultRows()[0]).toEqual(['Fuel Consumption', '10.3 GJ/hr']);
    });

    it('shows dashes for missing modification results', () => {
      serviceSpy.enrichmentOutputs.next([makeOutput(), makeOutput({ availableHeatInput: 0, annualFuelCost: 0, fuelConsumption: 0, fuelSavings: 0, annualCostSavings: 0 })]);
      createComponent({ index: 1 });
      expect(resultRows().map(row => row[1])).toEqual(['— —', '— —', '— —', '— —', '— —']);
    });

    it('shows the operating hours modal only while it is open', () => {
      createComponent();
      expect(query('app-operating-hours-modal')).toBeNull();
      component.openOperatingHoursModal(component.o2Form.controls.operatingHours);
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form after destroy', () => {
      createComponent();
      const form = component.o2Form;
      fixture.destroy();
      serviceSpy.currentEnrichmentIndex.next(1);
      expect(component.o2Form).toBe(form);
    });
  });
});
