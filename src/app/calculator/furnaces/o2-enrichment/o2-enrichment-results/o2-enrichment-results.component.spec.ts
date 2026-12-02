import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { O2EnrichmentResultsComponent } from './o2-enrichment-results.component';
import { O2EnrichmentService } from '../o2-enrichment.service';
import { Settings } from '../../../../shared/models/settings';
import { EnrichmentOutput, EnrichmentOutputData } from '../../../../shared/models/phast/o2Enrichment';

function makeOutput(name: string, overrides: Partial<EnrichmentOutputData> = {}): EnrichmentOutput {
  return {
    outputData: {
      name: name,
      availableHeatInput: 45.4,
      annualFuelCost: 123456,
      fuelConsumption: 10.25,
      fuelSavings: 12.34,
      annualCostSavings: 7890,
      ...overrides,
    }
  };
}

const VALUE_COLUMNS: Array<{ field: keyof EnrichmentOutputData, column: number, text: string }> = [
  { field: 'availableHeatInput', column: 1, text: '45' },
  { field: 'annualFuelCost', column: 2, text: '$123,456' },
  { field: 'fuelConsumption', column: 3, text: '10.3' },
  { field: 'fuelSavings', column: 4, text: '12.3' },
  { field: 'annualCostSavings', column: 5, text: '$7,890' },
];

describe('O2EnrichmentResultsComponent', () => {
  let component: O2EnrichmentResultsComponent;
  let fixture: ComponentFixture<O2EnrichmentResultsComponent>;
  let enrichmentOutputs: BehaviorSubject<Array<EnrichmentOutput>>;
  let currentEnrichmentIndex: BehaviorSubject<number>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  // The first row is the header; every following row is one output.
  function dataRows(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('table tr')).slice(1) as Array<HTMLElement>;
  }

  function cellText(row: HTMLElement, column: number): string {
    return row.querySelectorAll('td')[column].textContent.replace(/\s+/g, ' ').trim();
  }

  function createComponent(unitsOfMeasure: string = 'Imperial'): void {
    fixture = TestBed.createComponent(O2EnrichmentResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: unitsOfMeasure } as Settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    enrichmentOutputs = new BehaviorSubject<Array<EnrichmentOutput>>([makeOutput('Baseline')]);
    currentEnrichmentIndex = new BehaviorSubject<number>(0);
    const serviceStub: Partial<O2EnrichmentService> = { enrichmentOutputs: enrichmentOutputs, currentEnrichmentIndex: currentEnrichmentIndex };

    await TestBed.configureTestingModule({
      declarations: [O2EnrichmentResultsComponent],
      providers: [{ provide: O2EnrichmentService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('assigns the outputs and the current output', () => {
      const outputs = [makeOutput('Baseline'), makeOutput('Mod')];
      enrichmentOutputs.next(outputs);
      currentEnrichmentIndex.next(1);
      createComponent();
      expect(component.outputs).toBe(outputs);
      expect(component.currentEnrichmentOutput).toBe(outputs[1]);
      expect(component.selectedRow).toBe(1);
    });
  });

  describe('observers', () => {
    beforeEach(() => createComponent());

    it('updates the outputs when the service emits', () => {
      const outputs = [makeOutput('Baseline'), makeOutput('Next')];
      enrichmentOutputs.next(outputs);
      expect(component.outputs).toBe(outputs);
    });

    it('updates the selected row when the index changes', () => {
      currentEnrichmentIndex.next(3);
      expect(component.selectedRow).toBe(3);
    });
  });

  describe('user actions', () => {
    it('editEnrichment selects the row and publishes the index', () => {
      createComponent();
      component.editEnrichment(2);
      expect(component.selectedRow).toBe(2);
      expect(currentEnrichmentIndex.getValue()).toBe(2);
    });
  });

  describe('template visibility', () => {
    it('hides the results table when there are no outputs', () => {
      enrichmentOutputs.next([]);
      createComponent();
      expect(query('table')).toBeNull();
      expect(query('.group-label')).toBeNull();
    });

    it('renders one row per output', () => {
      enrichmentOutputs.next([makeOutput('Baseline'), makeOutput('Mod A'), makeOutput('Mod B')]);
      createComponent();
      expect(query('.group-label').textContent).toContain('All Scenario Results');
      expect(dataRows().map(row => cellText(row, 0))).toEqual(['Baseline', 'Mod A', 'Mod B']);
    });

    it('updates the rows when an output is removed', () => {
      enrichmentOutputs.next([makeOutput('Baseline'), makeOutput('Mod A'), makeOutput('Mod B')]);
      createComponent();
      enrichmentOutputs.next([makeOutput('Baseline'), makeOutput('Mod B')]);
      fixture.detectChanges();
      expect(dataRows().map(row => cellText(row, 0))).toEqual(['Baseline', 'Mod B']);
    });

    it('shows the imperial fuel consumption unit', () => {
      createComponent('Imperial');
      const header = query('table tr').textContent;
      expect(header).toContain('(MMBtu/hr)');
      expect(header).not.toContain('(GJ/hr)');
    });

    it('shows the metric fuel consumption unit', () => {
      createComponent('Metric');
      const header = query('table tr').textContent;
      expect(header).toContain('(GJ/hr)');
      expect(header).not.toContain('(MMBtu/hr)');
    });

    VALUE_COLUMNS.forEach(valueColumn => {
      it(`shows the ${valueColumn.field} value`, () => {
        createComponent();
        expect(cellText(dataRows()[0], valueColumn.column)).toBe(valueColumn.text);
      });

      it(`shows dashes for a missing ${valueColumn.field}`, () => {
        enrichmentOutputs.next([makeOutput('Baseline', { [valueColumn.field]: 0 })]);
        createComponent();
        expect(cellText(dataRows()[0], valueColumn.column)).toBe('— —');
      });
    });
  });

  describe('destroy', () => {
    it('stops tracking outputs and index after destroy', () => {
      createComponent();
      const outputs = component.outputs;
      fixture.destroy();
      enrichmentOutputs.next([makeOutput('After')]);
      currentEnrichmentIndex.next(5);
      expect(component.outputs).toBe(outputs);
      expect(component.selectedRow).toBe(0);
    });
  });
});
