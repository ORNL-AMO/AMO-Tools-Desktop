import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { NaturalGasReductionResultsComponent } from './natural-gas-reduction-results.component';
import { NaturalGasReductionResults } from '../../../../shared/models/standalone';
import { Settings } from '../../../../shared/models/settings';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeResults(): NaturalGasReductionResults {
  return {
    baselineResults: { energyUse: 12345.6, energyCost: 2500.4, heatFlow: 0, totalFlow: 98765.4 },
    modificationResults: { energyUse: 10000, energyCost: 2000, heatFlow: 0, totalFlow: 80000 },
    annualEnergySavings: 2345.6,
    annualCostSavings: 500.4,
  };
}

describe('NaturalGasReductionResultsComponent', () => {
  let component: NaturalGasReductionResultsComponent;
  let fixture: ComponentFixture<NaturalGasReductionResultsComponent>;

  function normalize(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
  }

  function queryAll(selector: string): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll(selector));
  }

  function getLabels(): Array<string> {
    return queryAll('label.group-label').map(label => normalize(label.textContent));
  }

  function cellValues(table: HTMLElement): Array<string> {
    return Array.from(table.querySelectorAll('td.text-center')).map((cell: HTMLElement) => normalize(cell.textContent));
  }

  function createComponent(options: { settings?: Settings, modificationExists?: boolean } = {}): void {
    fixture = TestBed.createComponent(NaturalGasReductionResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', options.settings ?? IMPERIAL_SETTINGS);
    fixture.componentRef.setInput('results', makeResults());
    fixture.componentRef.setInput('modificationExists', options.modificationExists ?? false);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [NaturalGasReductionResultsComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('creates the component', () => {
      createComponent();
      expect(component).toBeTruthy();
    });
  });

  describe('template visibility', () => {
    it('shows only the baseline results when no modification exists', () => {
      createComponent({ modificationExists: false });
      expect(getLabels()).toEqual(['Baseline Results']);
      expect(queryAll('table').length).toBe(1);
      expect(queryAll('app-exportable-results-table').length).toBe(1);
    });

    it('shows the modification summary and savings when a modification exists', () => {
      createComponent({ modificationExists: true });
      expect(getLabels()).toEqual(['Baseline Results', 'Modification Summary', 'Savings']);
      expect(queryAll('table').length).toBe(3);
      expect(queryAll('app-exportable-results-table').length).toBe(3);
    });

    it('hides the modification summary and savings when the modification is removed', () => {
      createComponent({ modificationExists: true });
      fixture.componentRef.setInput('modificationExists', false);
      fixture.detectChanges();
      expect(getLabels()).toEqual(['Baseline Results']);
      expect(queryAll('table').length).toBe(1);
    });
  });

  describe('output rendering', () => {
    it('renders imperial values and units in every table', () => {
      createComponent({ modificationExists: true, settings: IMPERIAL_SETTINGS });
      const tables = queryAll('table');
      expect(cellValues(tables[0])).toEqual(['12,346 MMBtu/yr', '$2,500/yr', '98,765 ft3/yr']);
      expect(cellValues(tables[1])).toEqual(['10,000 MMBtu/yr', '$2,000/yr', '80,000 ft3/yr']);
      expect(cellValues(tables[2])).toEqual(['2,346 MMBtu', '$500']);
    });

    it('renders metric units in every table', () => {
      createComponent({ modificationExists: true, settings: METRIC_SETTINGS });
      const tables = queryAll('table');
      expect(cellValues(tables[0])).toEqual(['12,346 GJ/yr', '$2,500/yr', '98,765 m3/yr']);
      expect(cellValues(tables[1])).toEqual(['10,000 GJ/yr', '$2,000/yr', '80,000 m3/yr']);
      expect(cellValues(tables[2])).toEqual(['2,346 GJ', '$500']);
    });
  });

  describe('user actions', () => {
    beforeEach(() => {
      createComponent({ modificationExists: true });
    });

    it('updateTable0String copies the baseline table text', () => {
      component.updateTable0String();
      expect(component.table0String).toContain('Energy Use');
      expect(component.table0String).toContain('12,346');
    });

    it('updateTable1String copies the modification table text', () => {
      component.updateTable1String();
      expect(component.table1String).toContain('10,000');
    });

    it('updateTable2String copies the savings table text', () => {
      component.updateTable2String();
      expect(component.table2String).toContain('Annual Energy Savings');
    });
  });
});
