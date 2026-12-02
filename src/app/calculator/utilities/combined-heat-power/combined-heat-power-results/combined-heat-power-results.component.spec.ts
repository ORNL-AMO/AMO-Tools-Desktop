import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CombinedHeatPowerResultsComponent } from './combined-heat-power-results.component';
import { CombinedHeatPowerOutput } from '../../../../shared/models/standalone';

function makeResults(overrides: Partial<CombinedHeatPowerOutput> = {}): CombinedHeatPowerOutput {
  return {
    fuelCosts: 1234.5,
    thermalCredit: 12.346,
    incrementalOandM: 3.5,
    totalOperatingCosts: 2000,
    annualOperationSavings: 5000,
    totalInstalledCostsPayback: 10000,
    simplePayback: 2.5,
    ...overrides,
  };
}

const ZEROED: CombinedHeatPowerOutput = {
  fuelCosts: 0,
  thermalCredit: 0,
  incrementalOandM: 0,
  totalOperatingCosts: 0,
  annualOperationSavings: 0,
  totalInstalledCostsPayback: 0,
  simplePayback: 0,
};

const ROW_LABELS = [
  'Fuel Costs',
  'Thermal Credit',
  'Incremental O&M Cost',
  'Total Operating Costs',
  'Annual Operating Savings',
  'Total Installed Costs',
  'Simple Payback',
];

describe('CombinedHeatPowerResultsComponent', () => {
  let component: CombinedHeatPowerResultsComponent;
  let fixture: ComponentFixture<CombinedHeatPowerResultsComponent>;

  function valueCells(): Record<string, string> {
    const values: Record<string, string> = {};
    Array.from(fixture.nativeElement.querySelectorAll('tbody tr')).forEach((tr: HTMLElement) => {
      const cells = tr.querySelectorAll('td');
      values[cells[0].textContent.trim()] = cells[1].textContent.replace(/\s+/g, ' ').trim();
    });
    return values;
  }

  function render(results: CombinedHeatPowerOutput): void {
    fixture.componentRef.setInput('results', results);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CombinedHeatPowerResultsComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(CombinedHeatPowerResultsComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('renders formatted values when results are non-zero', () => {
    render(makeResults());
    expect(valueCells()).toEqual({
      'Fuel Costs': '$1,234.5',
      'Thermal Credit': '12.35',
      'Incremental O&M Cost': '03.50',
      'Total Operating Costs': '$2,000',
      'Annual Operating Savings': '$5,000',
      'Total Installed Costs': '10,000.00',
      'Simple Payback': '02.50 years',
    });
  });

  it('renders the empty placeholder for every zero result', () => {
    render(ZEROED);
    const values = valueCells();
    ROW_LABELS.forEach(label => expect(values[label]).toBe('— —'));
  });

  ROW_LABELS.forEach((label, index) => {
    const key = Object.keys(ZEROED)[index] as keyof CombinedHeatPowerOutput;
    it(`shows only the placeholder for ${label} when it alone is zero`, () => {
      render(makeResults({ [key]: 0 }));
      const values = valueCells();
      expect(values[label]).toBe('— —');
      ROW_LABELS.filter(other => other !== label).forEach(other => expect(values[other]).not.toBe('— —'));
    });
  });

  it('updates when new results arrive', () => {
    render(ZEROED);
    render(makeResults({ simplePayback: 4 }));
    expect(valueCells()['Simple Payback']).toBe('04.00 years');
  });

  it('updateTableString copies the table text', () => {
    render(makeResults());
    component.updateTableString();
    expect(component.tableString).toContain('Fuel Costs');
  });
});
