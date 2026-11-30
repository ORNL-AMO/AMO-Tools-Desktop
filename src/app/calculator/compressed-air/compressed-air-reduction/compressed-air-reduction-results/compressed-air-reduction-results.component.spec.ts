import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { CompressedAirReductionResultsComponent } from './compressed-air-reduction-results.component';
import { CompressedAirReductionService } from '../compressed-air-reduction.service';
import { Settings } from '../../../../shared/models/settings';
import { CompressedAirReductionResult, CompressedAirReductionResults } from '../../../../shared/models/standalone';

function makeResult(): CompressedAirReductionResult {
  return { energyUse: 0, energyCost: 0, flowRate: 0, singleNozzleFlowRate: 0, consumption: 0 };
}

function makeResults(overrides: Partial<CompressedAirReductionResults> = {}): CompressedAirReductionResults {
  return {
    baselineResults: [makeResult()],
    modificationResults: [makeResult()],
    baselineAggregateResults: makeResult(),
    modificationAggregateResults: makeResult(),
    annualEnergySavings: 12345,
    annualCostSavings: 678.9,
    annualFlowRateReduction: 42,
    annualConsumptionReduction: 9876,
    ...overrides,
  };
}

describe('CompressedAirReductionResultsComponent', () => {
  let component: CompressedAirReductionResultsComponent;
  let fixture: ComponentFixture<CompressedAirReductionResultsComponent>;
  let compressedAirResults: BehaviorSubject<CompressedAirReductionResults>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function rowLabels(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('table tr td:first-child'))
      .map((cell: HTMLElement) => cell.textContent.trim());
  }

  function rowValue(label: string): string {
    const row = Array.from(fixture.nativeElement.querySelectorAll('table tr'))
      .find((tr: HTMLElement) => tr.querySelector('td').textContent.trim() === label) as HTMLElement;
    return row.querySelectorAll('td')[1].textContent.replace(/\s+/g, ' ').trim();
  }

  function createComponent(utilityType: number, unitsOfMeasure: string = 'Imperial'): void {
    fixture = TestBed.createComponent(CompressedAirReductionResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: unitsOfMeasure } as Settings);
    fixture.componentRef.setInput('modificationExists', true);
    fixture.componentRef.setInput('utilityType', utilityType);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    compressedAirResults = new BehaviorSubject<CompressedAirReductionResults>(undefined);
    const serviceStub: Partial<CompressedAirReductionService> = { compressedAirResults: compressedAirResults };

    await TestBed.configureTestingModule({
      declarations: [CompressedAirReductionResultsComponent],
      providers: [{ provide: CompressedAirReductionService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('results subscription', () => {
    it('assigns the results emitted by the service', () => {
      const results = makeResults();
      compressedAirResults.next(results);
      createComponent(1);
      expect(component.results).toBe(results);
    });

    it('keeps the previous results when the service emits undefined', () => {
      const results = makeResults();
      createComponent(1);
      compressedAirResults.next(results);
      compressedAirResults.next(undefined);
      expect(component.results).toBe(results);
    });

    it('renders updated results when the service emits again', () => {
      createComponent(1);
      compressedAirResults.next(makeResults({ annualFlowRateReduction: 10 }));
      fixture.detectChanges();
      expect(rowValue('Flow Rate Reduction')).toBe('10 scfm');
      compressedAirResults.next(makeResults({ annualFlowRateReduction: 20 }));
      fixture.detectChanges();
      expect(rowValue('Flow Rate Reduction')).toBe('20 scfm');
    });
  });

  describe('template visibility', () => {
    it('hides the savings table and export without results', () => {
      createComponent(1);
      expect(query('label.group-label')).toBeNull();
      expect(query('table')).toBeNull();
      expect(query('app-exportable-results-table')).toBeNull();
    });

    it('shows the savings table and export with results', () => {
      compressedAirResults.next(makeResults());
      createComponent(1);
      expect(query('label.group-label').textContent.trim()).toBe('Savings');
      expect(query('table')).not.toBeNull();
      expect(query('app-exportable-results-table')).not.toBeNull();
    });

    it('shows the energy savings row for electricity', () => {
      compressedAirResults.next(makeResults());
      createComponent(1);
      expect(rowLabels()).toEqual(['Annual Energy Savings', 'Annual Cost Savings', 'Flow Rate Reduction', 'Annual Consumption Reduction']);
      expect(rowValue('Annual Energy Savings')).toBe('12,345 kWh');
      expect(rowValue('Annual Cost Savings')).toBe('$678.90');
    });

    it('hides the energy savings row for compressed air', () => {
      compressedAirResults.next(makeResults());
      createComponent(0);
      expect(rowLabels()).toEqual(['Annual Cost Savings', 'Flow Rate Reduction', 'Annual Consumption Reduction']);
    });

    const UNIT_CASES: Array<[units: string, flow: string, consumption: string]> = [
      ['Imperial', '42 scfm', '9,876 kscf'],
      ['Metric', '42 m3/min', '9,876 Nm3'],
      ['Other', '42', '9,876'],
    ];
    UNIT_CASES.forEach(([units, flow, consumption]) => {
      it(`shows the ${units} flow and consumption units`, () => {
        compressedAirResults.next(makeResults());
        createComponent(1, units);
        expect(rowValue('Flow Rate Reduction')).toBe(flow);
        expect(rowValue('Annual Consumption Reduction')).toBe(consumption);
      });
    });
  });

  describe('destroy', () => {
    it('stops updating results after destroy', () => {
      createComponent(1);
      fixture.destroy();
      compressedAirResults.next(makeResults());
      expect(component.results).toBeUndefined();
    });
  });
});
