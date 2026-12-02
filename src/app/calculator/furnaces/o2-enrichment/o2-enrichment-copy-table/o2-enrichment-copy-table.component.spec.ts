import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { O2EnrichmentCopyTableComponent } from './o2-enrichment-copy-table.component';
import { O2EnrichmentService } from '../o2-enrichment.service';
import { Settings } from '../../../../shared/models/settings';
import { EnrichmentInputData, EnrichmentOutput, EnrichmentOutputData } from '../../../../shared/models/phast/o2Enrichment';

function makeOutput(name: string, outputOverrides: Partial<EnrichmentOutputData> = {}, inputOverrides: Partial<EnrichmentInputData> = {}): EnrichmentOutput {
  return {
    outputData: {
      name: name,
      availableHeatInput: 45.4,
      annualFuelCost: 123456,
      fuelConsumption: 10.25,
      fuelSavings: 12.34,
      annualCostSavings: 7890,
      ...outputOverrides,
    },
    inputData: {
      name: name,
      operatingHours: 8640,
      o2CombAir: 25,
      combAirTemp: 300,
      o2FlueGas: 5,
      flueGasTemp: 1800,
      fuelCost: 3.99,
      ...inputOverrides,
    }
  };
}

const OUTPUT_COLUMNS: Array<{ field: keyof EnrichmentOutputData, column: number, text: string }> = [
  { field: 'availableHeatInput', column: 1, text: '45' },
  { field: 'annualFuelCost', column: 2, text: '$123,456' },
  { field: 'fuelConsumption', column: 3, text: '10.3' },
  { field: 'fuelSavings', column: 4, text: '12.3' },
  { field: 'annualCostSavings', column: 5, text: '$7,890' },
];

const INPUT_COLUMNS: Array<{ field: keyof EnrichmentInputData, column: number, text: string }> = [
  { field: 'o2CombAir', column: 6, text: '25' },
  { field: 'combAirTemp', column: 7, text: '300' },
  { field: 'o2FlueGas', column: 8, text: '5' },
  { field: 'flueGasTemp', column: 9, text: '1800' },
];

describe('O2EnrichmentCopyTableComponent', () => {
  let component: O2EnrichmentCopyTableComponent;
  let fixture: ComponentFixture<O2EnrichmentCopyTableComponent>;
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

  function headerCellText(column: number): string {
    return query('table tr').querySelectorAll('td')[column].textContent.replace(/\s+/g, '');
  }

  function createComponent(unitsOfMeasure: string = 'Imperial'): void {
    fixture = TestBed.createComponent(O2EnrichmentCopyTableComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: unitsOfMeasure } as Settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    enrichmentOutputs = new BehaviorSubject<Array<EnrichmentOutput>>([makeOutput('Baseline')]);
    currentEnrichmentIndex = new BehaviorSubject<number>(0);
    const serviceStub: Partial<O2EnrichmentService> = { enrichmentOutputs: enrichmentOutputs, currentEnrichmentIndex: currentEnrichmentIndex };

    await TestBed.configureTestingModule({
      declarations: [O2EnrichmentCopyTableComponent],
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
    });
  });

  describe('user actions', () => {
    it('updateEnrichmentTableString copies the table text', () => {
      createComponent();
      component.updateEnrichmentTableString();
      expect(component.enrichmentTableString).toContain('Baseline');
    });
  });

  describe('template visibility', () => {
    it('hides the table but keeps the export button when there are no outputs', () => {
      enrichmentOutputs.next([]);
      createComponent();
      expect(query('table')).toBeNull();
      expect(query('app-exportable-results-table')).not.toBeNull();
    });

    it('renders one row per output', () => {
      enrichmentOutputs.next([makeOutput('Baseline'), makeOutput('Mod A'), makeOutput('Mod B')]);
      createComponent();
      expect(dataRows().map(row => cellText(row, 0))).toEqual(['Baseline', 'Mod A', 'Mod B']);
    });

    it('updates the rows when the outputs change', () => {
      enrichmentOutputs.next([makeOutput('Baseline'), makeOutput('Mod A')]);
      createComponent();
      enrichmentOutputs.next([makeOutput('Baseline'), makeOutput('Mod A'), makeOutput('Mod B')]);
      fixture.detectChanges();
      expect(dataRows().map(row => cellText(row, 0))).toEqual(['Baseline', 'Mod A', 'Mod B']);
    });

    it('shows the imperial header units', () => {
      createComponent('Imperial');
      expect(headerCellText(3)).toBe('FuelConsumption(MMBtu/hr)');
      expect(headerCellText(7)).toBe('CombustionTemp(℉)');
      expect(headerCellText(9)).toBe('FuelTemp(℉)');
    });

    it('shows the metric header units', () => {
      createComponent('Metric');
      expect(headerCellText(3)).toBe('FuelConsumption(GJ/hr)');
      expect(headerCellText(7)).toBe('CombustionTemp(℃)');
      expect(headerCellText(9)).toBe('FuelTemp(℃)');
    });

    OUTPUT_COLUMNS.forEach(outputColumn => {
      it(`shows the ${outputColumn.field} result`, () => {
        createComponent();
        expect(cellText(dataRows()[0], outputColumn.column)).toBe(outputColumn.text);
      });

      it(`shows dashes for a missing ${outputColumn.field} result`, () => {
        enrichmentOutputs.next([makeOutput('Baseline', { [outputColumn.field]: 0 })]);
        createComponent();
        expect(cellText(dataRows()[0], outputColumn.column)).toBe('— —');
      });
    });

    INPUT_COLUMNS.forEach(inputColumn => {
      it(`shows the ${inputColumn.field} input`, () => {
        createComponent();
        expect(cellText(dataRows()[0], inputColumn.column)).toBe(inputColumn.text);
      });

      it(`shows dashes for a missing ${inputColumn.field} input`, () => {
        enrichmentOutputs.next([makeOutput('Baseline', {}, { [inputColumn.field]: 0 })]);
        createComponent();
        expect(cellText(dataRows()[0], inputColumn.column)).toBe('— —');
      });
    });
  });

  describe('destroy', () => {
    it('stops tracking outputs after destroy', () => {
      createComponent();
      const outputs = component.outputs;
      fixture.destroy();
      enrichmentOutputs.next([makeOutput('After')]);
      expect(component.outputs).toBe(outputs);
    });
  });
});
