import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { PowerFactorCorrectionFormComponent } from './power-factor-correction-form.component';
import {
  AdjustedOrActual,
  BilledForDemand,
  PowerFactorCorrectionInputs,
  PowerFactorCorrectionService,
} from '../power-factor-correction.service';

function makeInputs(overrides: Partial<PowerFactorCorrectionInputs> = {}): PowerFactorCorrectionInputs {
  return {
    existingDemand: 286,
    currentPowerFactor: 0.88,
    proposedPowerFactor: 0.95,
    billedForDemand: BilledForDemand.REAL_POWER,
    minimumPowerFactor: 0.95,
    targetPowerFactor: 0.95,
    adjustedOrActual: AdjustedOrActual.POWER_FACTOR,
    marginalCostOfDemand: 8.15,
    costOfStaticCapacitance: 50,
    costOfDynamicCapacitance: 70,
    monthyInputs: [
      { month: 'January 2024', actualDemand: 400, powerFactor: 0.8, pfAdjustedDemand: 462 },
      { month: 'February 2024', actualDemand: 450, powerFactor: 0.8, pfAdjustedDemand: 528 },
      { month: 'March 2024', actualDemand: 420, powerFactor: 0.8, pfAdjustedDemand: 492 },
    ],
    startMonth: 1,
    startYear: 2024,
    ...overrides,
  };
}

function normalize(el: Element): string {
  return el.textContent.replace(/\s+/g, ' ').trim();
}

describe('PowerFactorCorrectionFormComponent', () => {
  let component: PowerFactorCorrectionFormComponent;
  let fixture: ComponentFixture<PowerFactorCorrectionFormComponent>;
  let service: PowerFactorCorrectionService;

  const query = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector);
  const queryAll = (selector: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(selector));
  const rows = (): HTMLElement[] => queryAll('tr.form-array');
  const headerTexts = (): string[] => queryAll('.table-responsive-custom th').map(normalize);

  function setMode(billed: BilledForDemand, adjusted: AdjustedOrActual) {
    component.form.controls.billedForDemand.setValue(billed);
    component.form.controls.adjustedOrActual.setValue(adjusted);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [PowerFactorCorrectionFormComponent],
      providers: [PowerFactorCorrectionService],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    service = TestBed.inject(PowerFactorCorrectionService);
    service.powerFactorInputs.next(makeInputs());
    spyOn(service, 'getResults').and.callThrough();

    fixture = TestBed.createComponent(PowerFactorCorrectionFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('builds the form from the service inputs', () => {
      expect(component.form.controls.marginalCostOfDemand.value).toBe(8.15);
      expect(component.monthyInputsFormArray.length).toBe(3);
    });

    it('calculates on init and publishes inputs and outputs', () => {
      expect(service.getResults).toHaveBeenCalledWith(component.form.getRawValue());
      expect(service.powerFactorInputs.getValue()).toEqual(component.form.getRawValue());
      expect(service.powerFactorOutputs.getValue()).toBeDefined();
    });
  });

  describe('calculation triggers', () => {
    it('recalculates with the updated form value', () => {
      (service.getResults as jasmine.Spy).calls.reset();
      component.form.controls.marginalCostOfDemand.setValue(10);
      component.calculate();
      expect(service.getResults).toHaveBeenCalledWith(jasmine.objectContaining({ marginalCostOfDemand: 10 }));
      expect(service.powerFactorInputs.getValue().marginalCostOfDemand).toBe(10);
    });

    it('btnResetData rebuilds the form from default empty inputs', () => {
      component.btnResetData();
      expect(component.form.controls.marginalCostOfDemand.value).toBe(0);
      expect(service.powerFactorInputs.getValue().marginalCostOfDemand).toBe(0);
    });

    it('btnGenerateExample rebuilds the form from example data', () => {
      component.btnGenerateExample();
      expect(component.monthyInputsFormArray.length).toBe(12);
      expect(service.powerFactorInputs.getValue().monthyInputs.length).toBe(12);
    });

    it('updateStartingYear rewrites month names with the new year', () => {
      component.form.controls.startYear.setValue(2030);
      component.updateStartingYear();
      expect(component.monthyInputsFormArray.at(0).value.month).toBe('January 2030');
      expect(service.powerFactorInputs.getValue().monthyInputs[2].month).toBe('March 2030');
    });

    it('updateStartingYear does nothing when the year is empty', () => {
      (service.getResults as jasmine.Spy).calls.reset();
      component.form.controls.startYear.setValue(null);
      component.updateStartingYear();
      expect(service.getResults).not.toHaveBeenCalled();
    });

    it('setMonthNames rolls month names over into the next year', () => {
      component.form.controls.startMonth.setValue(12);
      component.setMonthNames();
      expect(component.monthyInputsFormArray.at(0).value.month).toBe('December 2024');
      expect(component.monthyInputsFormArray.at(1).value.month).toBe('January 2025');
    });

    it('setBilledForDemand and setAdjustedOrActual recalculate', () => {
      (service.getResults as jasmine.Spy).calls.reset();
      component.setBilledForDemand();
      component.setAdjustedOrActual();
      expect(service.getResults).toHaveBeenCalledTimes(2);
    });
  });

  describe('month list actions', () => {
    it('btnAddMonth adds a row named after the next month', () => {
      component.btnAddMonth();
      fixture.detectChanges();
      expect(rows().length).toBe(4);
      expect(component.monthyInputsFormArray.at(3).value.month).toBe('April 2024');
    });

    it('btnDeleteLastMonth removes the last row', () => {
      component.btnAddMonth();
      fixture.detectChanges();
      component.btnDeleteLastMonth();
      fixture.detectChanges();
      expect(rows().length).toBe(3);
    });

    it('disables Delete Last Month at three months and enables it above', () => {
      const deleteButton = () => queryAll('button').find(b => normalize(b) === 'Delete Last Month') as HTMLButtonElement;
      expect(deleteButton().disabled).toBeTrue();
      component.btnAddMonth();
      fixture.detectChanges();
      expect(deleteButton().disabled).toBeFalse();
    });

    it('keeps the remaining rows DOM nodes and values when the first month is removed', () => {
      const secondRow = rows()[1];
      component.monthyInputsFormArray.removeAt(0);
      fixture.detectChanges();
      expect(rows()[0]).toBe(secondRow);
      expect((rows()[0].querySelector('[formControlName="month"]') as HTMLInputElement).value).toBe('February 2024');
    });
  });

  describe('focusField', () => {
    it('sets the current field on the service', () => {
      component.focusField('startYear');
      expect(service.currentField.getValue()).toBe('startYear');
    });
  });

  describe('template visibility: billing options', () => {
    it('shows the Apparent Power billing option when adjustedOrActual is not BOTH', () => {
      expect(queryAll('#billedForDemand option').map(normalize)).toEqual(['Real Power (kW)', 'Apparent Power (kVA)']);
    });

    it('hides the Apparent Power billing option when adjustedOrActual is BOTH', () => {
      setMode(BilledForDemand.REAL_POWER, AdjustedOrActual.BOTH);
      expect(queryAll('#billedForDemand option').map(normalize)).toEqual(['Real Power (kW)']);
    });

    it('shows the Both option when billed for real power', () => {
      expect(queryAll('#adjustedOrActual option').map(normalize)).toEqual(['Power Factor', 'Actual Demand', 'Both']);
    });

    it('hides the Both option when billed for apparent power', () => {
      setMode(BilledForDemand.APPARENT_POWER, AdjustedOrActual.POWER_FACTOR);
      expect(queryAll('#adjustedOrActual option').map(normalize)).toEqual(['Power Factor', 'Actual Demand']);
    });

    it('renders one start month option per month', () => {
      expect(queryAll('#startMonth option').length).toBe(12);
      expect(normalize(queryAll('#startMonth option')[11])).toBe('December');
    });
  });

  describe('template visibility: power factor fields and units', () => {
    it('shows minimumPowerFactor and $/kW when billed for real power', () => {
      expect(query('#minimumPowerFactor')).not.toBeNull();
      expect(query('#targetPowerFactor')).toBeNull();
      const units = queryAll('.input-group-addon.units').map(normalize);
      expect(units).toContain('$/kW');
      expect(units).not.toContain('$/kVA');
    });

    it('shows targetPowerFactor and $/kVA when billed for apparent power', () => {
      setMode(BilledForDemand.APPARENT_POWER, AdjustedOrActual.POWER_FACTOR);
      expect(query('#minimumPowerFactor')).toBeNull();
      expect(query('#targetPowerFactor')).not.toBeNull();
      const units = queryAll('.input-group-addon.units').map(normalize);
      expect(units).toContain('$/kVA');
      expect(units).not.toContain('$/kW');
    });
  });

  describe('template visibility: field errors', () => {
    const errorText = (controlId: string): string => {
      const group = query(`#${controlId}`).closest('.form-group');
      const alert = group.querySelector('.alert-danger');
      return alert ? normalize(alert) : null;
    };

    it('hides minimumPowerFactor errors while the control is pristine and untouched', () => {
      component.form.controls.minimumPowerFactor.setValue(null);
      fixture.detectChanges();
      expect(errorText('minimumPowerFactor')).toBeNull();
    });

    const minimumPowerFactorCases = [
      { value: null, message: 'Required.' },
      { value: -1, message: 'Must be greater than 0.' },
      { value: 2, message: 'Must be less than 1.' },
    ];
    minimumPowerFactorCases.forEach(({ value, message }) => {
      it(`shows "${message}" for a dirty minimumPowerFactor of ${value}`, () => {
        component.form.controls.minimumPowerFactor.setValue(value);
        component.form.controls.minimumPowerFactor.markAsDirty();
        fixture.detectChanges();
        expect(errorText('minimumPowerFactor')).toBe(message);
      });
    });

    const touchedCases = [
      { control: 'marginalCostOfDemand', value: null, message: 'Required.' },
      { control: 'marginalCostOfDemand', value: -1, message: 'Must be greater than 0.' },
      { control: 'costOfStaticCapacitance', value: null, message: 'Required.' },
      { control: 'costOfStaticCapacitance', value: -1, message: 'Must be greater than 0.' },
    ];
    touchedCases.forEach(({ control, value, message }) => {
      it(`hides ${control} errors while untouched`, () => {
        component.form.get(control).setValue(value);
        fixture.detectChanges();
        expect(errorText(control)).toBeNull();
      });

      it(`shows "${message}" for a touched ${control} of ${value}`, () => {
        component.form.get(control).setValue(value);
        component.form.get(control).markAsTouched();
        fixture.detectChanges();
        expect(errorText(control)).toBe(message);
      });
    });

    it('hides costOfDynamicCapacitance errors when valid', () => {
      expect(errorText('costOfDynamicCapacitance')).toBeNull();
    });

    it('shows costOfDynamicCapacitance errors without the control being touched', () => {
      component.form.controls.costOfDynamicCapacitance.setValue(null);
      fixture.detectChanges();
      expect(errorText('costOfDynamicCapacitance')).toBe('Required.');
      component.form.controls.costOfDynamicCapacitance.setValue(-1);
      fixture.detectChanges();
      expect(errorText('costOfDynamicCapacitance')).toBe('Must be greater than 0.');
    });
  });

  describe('template visibility: monthly table columns', () => {
    const columnCases = [
      {
        name: 'real power / power factor',
        billed: BilledForDemand.REAL_POWER, adjusted: AdjustedOrActual.POWER_FACTOR,
        headers: ['Month', 'PF Adjusted Demand (kW)', 'Power Factor'],
        inputs: ['month', 'pfAdjustedDemand', 'powerFactor'],
      },
      {
        name: 'real power / actual demand',
        billed: BilledForDemand.REAL_POWER, adjusted: AdjustedOrActual.ACTUAL_DEMAND,
        headers: ['Month', 'Actual Demand (kW)', 'Power Factor'],
        inputs: ['month', 'actualDemand', 'powerFactor'],
      },
      {
        name: 'real power / both',
        billed: BilledForDemand.REAL_POWER, adjusted: AdjustedOrActual.BOTH,
        headers: ['Month', 'PF Adjusted Demand (kW)', 'Actual Demand (kW)', 'Power Factor'],
        inputs: ['month', 'pfAdjustedDemand', 'actualDemand', 'powerFactor'],
      },
      {
        name: 'apparent power / power factor',
        billed: BilledForDemand.APPARENT_POWER, adjusted: AdjustedOrActual.POWER_FACTOR,
        headers: ['Month', 'Apparent Power (kVA)', 'Power Factor'],
        inputs: ['month', 'pfAdjustedDemand', 'powerFactor'],
      },
      {
        name: 'apparent power / actual demand',
        billed: BilledForDemand.APPARENT_POWER, adjusted: AdjustedOrActual.ACTUAL_DEMAND,
        headers: ['Month', 'Apparent Power (kVA)', 'Actual Demand (kW)'],
        inputs: ['month', 'pfAdjustedDemand', 'actualDemand'],
      },
    ];

    columnCases.forEach(({ name, billed, adjusted, headers, inputs }) => {
      it(`renders the ${name} headers`, () => {
        setMode(billed, adjusted);
        expect(headerTexts()).toEqual(headers);
      });

      it(`renders the ${name} inputs in every row`, () => {
        setMode(billed, adjusted);
        expect(rows().length).toBe(3);
        rows().forEach(row => {
          const names = Array.from(row.querySelectorAll('input')).map(i => i.getAttribute('formControlName'));
          expect(names).toEqual(inputs);
        });
      });
    });
  });

  describe('template visibility: monthly row errors', () => {
    const rowErrors = (row: number, control: string): string[] => {
      const cell = rows()[row].querySelector(`[formControlName="${control}"]`).closest('td');
      return Array.from(cell.querySelectorAll('.alert-danger')).map(normalize);
    };

    function setRow(row: number, values: { [key: string]: number }) {
      component.monthyInputsFormArray.at(row).patchValue(values);
      fixture.detectChanges();
    }

    it('shows no row errors for valid values', () => {
      setMode(BilledForDemand.REAL_POWER, AdjustedOrActual.BOTH);
      expect(rowErrors(0, 'pfAdjustedDemand')).toEqual([]);
      expect(rowErrors(0, 'actualDemand')).toEqual([]);
      expect(rowErrors(0, 'powerFactor')).toEqual([]);
    });

    const cases = [
      { control: 'pfAdjustedDemand', value: null, message: 'Value Required' },
      { control: 'pfAdjustedDemand', value: -1, message: 'Value must be greater than or equal to 0' },
      { control: 'actualDemand', value: null, message: 'Value Required' },
      { control: 'actualDemand', value: -1, message: 'Value must be greater than or equal to 0' },
      { control: 'powerFactor', value: null, message: 'Value Required.' },
      { control: 'powerFactor', value: -1, message: "Value can't be less than 0" },
      { control: 'powerFactor', value: 2, message: "Value can't be greater than 1" },
    ];
    cases.forEach(({ control, value, message }) => {
      it(`shows "${message}" for ${control} of ${value}`, () => {
        setMode(BilledForDemand.REAL_POWER, AdjustedOrActual.BOTH);
        setRow(0, { [control]: value });
        expect(rowErrors(0, control)).toContain(message);
      });
    });

    it('shows the adjusted vs actual error when PF adjusted demand is below actual demand (real / both)', () => {
      setMode(BilledForDemand.REAL_POWER, AdjustedOrActual.BOTH);
      setRow(0, { pfAdjustedDemand: 100, actualDemand: 200 });
      expect(rowErrors(0, 'pfAdjustedDemand')).toEqual(['PF Adjusted Demand must be greater than or equal to Actual Demand']);
    });

    it('shows the apparent vs actual error when apparent power is below actual demand (apparent / actual)', () => {
      setMode(BilledForDemand.APPARENT_POWER, AdjustedOrActual.ACTUAL_DEMAND);
      setRow(0, { pfAdjustedDemand: 100, actualDemand: 200 });
      expect(rowErrors(0, 'pfAdjustedDemand')).toEqual(['Apparent Power must be greater than or equal to Actual Demand']);
    });

    it('does not show the comparison error in real / power factor mode', () => {
      setRow(0, { pfAdjustedDemand: 100, actualDemand: 200 });
      expect(rowErrors(0, 'pfAdjustedDemand')).toEqual([]);
    });
  });
});
