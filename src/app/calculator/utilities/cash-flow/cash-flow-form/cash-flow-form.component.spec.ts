import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CashFlowFormComponent } from './cash-flow-form.component';
import { CashFlowForm } from '../cash-flow';

function makeCashFlowForm(lifeYears: number, advancedCashflows: Array<number>): CashFlowForm {
  return {
    lifeYears: lifeYears,
    energySavings: 50000,
    salvageInput: 50000,
    installationCost: 250000,
    operationCost: 5000,
    otherCost: 0,
    junkCost: 100000,
    otherSavings: 0,
    discountRate: 10,
    includeTaxes: 0,
    taxRate: 30,
    depreciationMethod: 0,
    advancedCashflows: advancedCashflows,
  };
}

function getCashflowRows(element: HTMLElement): Array<HTMLTableRowElement> {
  return Array.from(element.querySelectorAll('tbody tr'));
}

function getCashflowInputs(element: HTMLElement): Array<HTMLInputElement> {
  return Array.from(element.querySelectorAll('tbody input'));
}

describe('CashFlowFormComponent', () => {
  let component: CashFlowFormComponent;
  let fixture: ComponentFixture<CashFlowFormComponent>;
  let cashFlowForm: CashFlowForm;

  async function render(form: CashFlowForm) {
    cashFlowForm = form;
    fixture.componentRef.setInput('cashFlowForm', cashFlowForm);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [CashFlowFormComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(CashFlowFormComponent);
    component = fixture.componentInstance;
  });

  describe('initialization', () => {
    it('creates the component', async () => {
      await render(makeCashFlowForm(3, [1, 2, 3]));
      expect(component).toBeTruthy();
    });

    it('pads advancedCashflows with zeros up to lifeYears', async () => {
      await render(makeCashFlowForm(4, [10]));
      expect(cashFlowForm.advancedCashflows).toEqual([10, 0, 0, 0]);
    });

    it('trims advancedCashflows down to lifeYears', async () => {
      await render(makeCashFlowForm(2, [10, 20, 30, 40]));
      expect(cashFlowForm.advancedCashflows).toEqual([10, 20]);
    });

    it('disables the add button when advancedCashflows length equals lifeYears', async () => {
      await render(makeCashFlowForm(3, [1, 2, 3]));
      expect(component.disableAddBtn).toBeTrue();
    });
  });

  describe('advanced cash flow rows', () => {
    it('renders one row per advanced cash flow with a 1-based year label', async () => {
      await render(makeCashFlowForm(3, [100, -200, 300]));
      const rows = getCashflowRows(fixture.nativeElement);
      expect(rows.length).toBe(3);
      expect(rows.map(row => row.querySelector('td').textContent.trim())).toEqual(['1', '2', '3']);
    });

    it('binds each row input to its cash flow value with an indexed id', async () => {
      await render(makeCashFlowForm(3, [100, -200, 300]));
      const inputs = getCashflowInputs(fixture.nativeElement);
      expect(inputs.map(input => input.id)).toEqual(['cashFlowData0', 'cashFlowData1', 'cashFlowData2']);
      expect(inputs.map(input => input.value)).toEqual(['100', '-200', '300']);
    });

    it('renders no rows when lifeYears is zero', async () => {
      await render(makeCashFlowForm(0, [1, 2]));
      expect(getCashflowRows(fixture.nativeElement).length).toBe(0);
    });

    it('adds a row when lifeYears increases and calculate runs', async () => {
      await render(makeCashFlowForm(2, [5, 6]));
      cashFlowForm.lifeYears = 3;
      component.calculate();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(getCashflowRows(fixture.nativeElement).length).toBe(3);
    });

    it('removes a row when lifeYears decreases and calculate runs', async () => {
      await render(makeCashFlowForm(3, [5, 6, 7]));
      cashFlowForm.lifeYears = 1;
      component.calculate();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(getCashflowRows(fixture.nativeElement).length).toBe(1);
    });

    it('shows the remaining values in order after the first cash flow is deleted', async () => {
      await render(makeCashFlowForm(3, [100, 200, 300]));
      component.deleteCashflow(0);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const inputs = getCashflowInputs(fixture.nativeElement);
      expect(inputs.map(input => input.value)).toEqual(['200', '300']);
      expect(inputs.map(input => input.id)).toEqual(['cashFlowData0', 'cashFlowData1']);
    });
  });

  describe('user actions', () => {
    it('emits emitCalculate when a field input fires', async () => {
      await render(makeCashFlowForm(2, [1, 2]));
      const emitSpy = jasmine.createSpy('emitCalculate');
      component.emitCalculate.subscribe(emitSpy);
      const input: HTMLInputElement = fixture.nativeElement.querySelector('#energySavings');
      input.value = '1000';
      input.dispatchEvent(new Event('input'));
      expect(emitSpy).toHaveBeenCalledWith(true);
      expect(cashFlowForm.energySavings).toBe(1000);
    });

    it('emits emitCalculate when an advanced cash flow input fires', async () => {
      await render(makeCashFlowForm(2, [1, 2]));
      const emitSpy = jasmine.createSpy('emitCalculate');
      component.emitCalculate.subscribe(emitSpy);
      const input = getCashflowInputs(fixture.nativeElement)[1];
      input.value = '42';
      input.dispatchEvent(new Event('input'));
      expect(emitSpy).toHaveBeenCalledWith(true);
    });

    it('emits changeField with the field name on focus', async () => {
      await render(makeCashFlowForm(2, [1, 2]));
      const fieldSpy = jasmine.createSpy('changeField');
      component.changeField.subscribe(fieldSpy);
      fixture.nativeElement.querySelector('#discountRate').dispatchEvent(new Event('focus'));
      expect(fieldSpy).toHaveBeenCalledWith('discountRate');
    });

    it('emits changeField with cashFlowData when an advanced cash flow input is focused', async () => {
      await render(makeCashFlowForm(2, [1, 2]));
      const fieldSpy = jasmine.createSpy('changeField');
      component.changeField.subscribe(fieldSpy);
      getCashflowInputs(fixture.nativeElement)[0].dispatchEvent(new Event('focus'));
      expect(fieldSpy).toHaveBeenCalledWith('cashFlowData');
    });

    it('addCashflow appends a zero and re-checks the add button', async () => {
      await render(makeCashFlowForm(3, [1, 2, 3]));
      component.deleteCashflow(2);
      expect(component.disableAddBtn).toBeFalse();
      component.addCashflow();
      expect(cashFlowForm.advancedCashflows).toEqual([1, 2, 0]);
      expect(component.disableAddBtn).toBeTrue();
    });
  });
});
