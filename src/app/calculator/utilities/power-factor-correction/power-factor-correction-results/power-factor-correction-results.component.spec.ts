import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PowerFactorCorrectionResultsComponent } from './power-factor-correction-results.component';
import {
  AdjustedOrActual,
  BilledForDemand,
  PFMonthlyOutputs,
  PowerFactorCorrectionInputs,
  PowerFactorCorrectionOutputs,
  PowerFactorCorrectionService,
} from '../power-factor-correction.service';

function makeInputs(billed: BilledForDemand, adjusted: AdjustedOrActual): PowerFactorCorrectionInputs {
  return {
    existingDemand: 0,
    currentPowerFactor: 0,
    proposedPowerFactor: 0,
    billedForDemand: billed,
    minimumPowerFactor: 0.95,
    targetPowerFactor: 0.95,
    adjustedOrActual: adjusted,
    marginalCostOfDemand: 8,
    costOfStaticCapacitance: 50,
    costOfDynamicCapacitance: 70,
    monthyInputs: [
      { month: 'January 2024', actualDemand: 1, powerFactor: 0.8, pfAdjustedDemand: 2 },
      { month: 'February 2024', actualDemand: 1, powerFactor: 0.8, pfAdjustedDemand: 2 },
    ],
    startMonth: 1,
    startYear: 2024,
  };
}

function makeMonthlyOutput(seed: number): PFMonthlyOutputs {
  return {
    realDemand: seed + 0.1,
    pfAdjustedDemand: seed + 0.2,
    proposedApparentPower: seed + 0.3,
    demandPenalty: seed + 0.4,
    penaltyCost: seed + 0.5,
    currentReactivePower: seed + 0.6,
    proposedReactivePower: seed + 0.7,
    proposedCapacitance: seed + 0.8,
  };
}

function makeOutputs(): PowerFactorCorrectionOutputs {
  return {
    annualPFPenalty: 1234.567,
    proposedFixedCapacitance: 10.111,
    proposedVariableCapacitance: 20.222,
    capitalCost: 3000,
    simplePayback: 2.5,
    monthlyOutputs: [makeMonthlyOutput(10), makeMonthlyOutput(20)],
  };
}

function normalize(el: Element): string {
  return el.textContent.replace(/\s+/g, ' ').trim();
}

describe('PowerFactorCorrectionResultsComponent', () => {
  let component: PowerFactorCorrectionResultsComponent;
  let fixture: ComponentFixture<PowerFactorCorrectionResultsComponent>;
  let service: PowerFactorCorrectionService;

  const monthlyTable = (): HTMLTableElement => fixture.nativeElement.querySelectorAll('table')[0];
  const headerTexts = (): string[] => Array.from(monthlyTable().querySelectorAll('th')).map(normalize);
  const dataRows = (): HTMLTableRowElement[] =>
    Array.from(monthlyTable().querySelectorAll('tr')).filter(r => r.querySelector('td')) as HTMLTableRowElement[];
  const rowCells = (row: number): string[] => Array.from(dataRows()[row].querySelectorAll('td')).map(normalize);

  function render(billed: BilledForDemand, adjusted: AdjustedOrActual) {
    service.powerFactorInputs.next(makeInputs(billed, adjusted));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PowerFactorCorrectionResultsComponent],
      providers: [PowerFactorCorrectionService],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    service = TestBed.inject(PowerFactorCorrectionService);
    service.powerFactorInputs.next(makeInputs(BilledForDemand.REAL_POWER, AdjustedOrActual.POWER_FACTOR));
    service.powerFactorOutputs.next(makeOutputs());

    fixture = TestBed.createComponent(PowerFactorCorrectionResultsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('subscribes to the service inputs and outputs', () => {
      expect(component.inputs).toEqual(service.powerFactorInputs.getValue());
      expect(component.results).toEqual(makeOutputs());
    });
  });

  describe('template visibility: monthly table', () => {
    const cases = [
      {
        name: 'real power / power factor',
        billed: BilledForDemand.REAL_POWER, adjusted: AdjustedOrActual.POWER_FACTOR,
        headers: ['Month', 'Actual Demand (kW)', 'Demand Penalty (kW)', 'Penalty Cost ($)'],
        firstValue: '10.10',
      },
      {
        name: 'real power / actual demand',
        billed: BilledForDemand.REAL_POWER, adjusted: AdjustedOrActual.ACTUAL_DEMAND,
        headers: ['Month', 'PF Adjusted Demand (kW)', 'Demand Penalty (kW)', 'Penalty Cost ($)'],
        firstValue: '10.20',
      },
      {
        name: 'real power / both',
        billed: BilledForDemand.REAL_POWER, adjusted: AdjustedOrActual.BOTH,
        headers: ['Month', 'Demand Penalty (kW)', 'Penalty Cost ($)'],
        firstValue: null,
      },
      {
        name: 'apparent power / power factor',
        billed: BilledForDemand.APPARENT_POWER, adjusted: AdjustedOrActual.POWER_FACTOR,
        headers: ['Month', 'Proposed Apparent Power (kVA)', 'Excess Demand Penalty (kVA)', 'Excess Penalty Cost ($)'],
        firstValue: '10.30',
      },
      {
        name: 'apparent power / actual demand',
        billed: BilledForDemand.APPARENT_POWER, adjusted: AdjustedOrActual.ACTUAL_DEMAND,
        headers: ['Month', 'Proposed Apparent Power (kVA)', 'Excess Demand Penalty (kVA)', 'Excess Penalty Cost ($)'],
        firstValue: '10.30',
      },
    ];
    const reactiveHeaders = ['Current Reactive Power (kVAr)', 'Proposed Reactive Power (kVAr)', 'Proposed Capacitance (kVAr)'];
    const sharedValues = ['10.40', '10.50', '10.60', '10.70', '10.80'];

    cases.forEach(({ name, billed, adjusted, headers, firstValue }) => {
      it(`renders the ${name} headers`, () => {
        render(billed, adjusted);
        expect(headerTexts()).toEqual([...headers, ...reactiveHeaders]);
      });

      it(`renders the ${name} row cells`, () => {
        render(billed, adjusted);
        const expected = firstValue ? ['January 2024', firstValue, ...sharedValues] : ['January 2024', ...sharedValues];
        expect(rowCells(0)).toEqual(expected);
      });
    });

    it('renders one row per monthly output', () => {
      expect(dataRows().length).toBe(2);
      expect(rowCells(1)[0]).toBe('February 2024');
    });

    it('updates rows when new outputs are published', () => {
      const outputs = makeOutputs();
      outputs.monthlyOutputs = [makeMonthlyOutput(30)];
      service.powerFactorOutputs.next(outputs);
      fixture.detectChanges();
      expect(dataRows().length).toBe(1);
      expect(rowCells(0)[1]).toBe('30.10');
    });
  });

  describe('summary table', () => {
    it('renders the summary results', () => {
      const summary: HTMLTableElement = fixture.nativeElement.querySelectorAll('table')[1];
      const values = Array.from(summary.querySelectorAll('tr')).map(r => normalize(r.querySelectorAll('td')[1]));
      expect(values).toEqual(['$1,234.57 /yr', '10.11 kVAr', '20.22 kVAr', '$3,000.00', '2.50 years']);
    });
  });

  describe('destroy', () => {
    it('stops receiving outputs after destroy', () => {
      fixture.destroy();
      service.powerFactorOutputs.next({ ...makeOutputs(), capitalCost: 1 });
      expect(component.results.capitalCost).toBe(3000);
    });
  });
});
