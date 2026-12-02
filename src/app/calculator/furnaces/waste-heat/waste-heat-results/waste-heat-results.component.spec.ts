import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { WasteHeatResultsComponent } from './waste-heat-results.component';
import { WasteHeatService } from '../waste-heat.service';
import { WasteHeatOutput } from '../../../../shared/models/phast/wasteHeat';
import { Settings } from '../../../../shared/models/settings';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial', phastRollupElectricityUnit: 'kWh', phastRollupUnit: 'MMBtu' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric', phastRollupElectricityUnit: 'kWh', phastRollupUnit: 'GJ' } as Settings;
const EMPTY = '— —';

function makeEmptyOutput(): WasteHeatOutput {
  return {
    recoveredHeat: 0,
    hotWaterFlow: 0,
    tonsRefrigeration: 0,
    capacityChiller: 0,
    electricalEnergy: 0,
    annualEnergy: 0,
    annualCost: 0,
  };
}

function makeFilledOutput(): WasteHeatOutput {
  return {
    recoveredHeat: 1.2345,
    hotWaterFlow: 123.45,
    tonsRefrigeration: 456.7,
    capacityChiller: 789.4,
    electricalEnergy: 12.345,
    annualEnergy: 108142,
    annualCost: 5407.1,
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('WasteHeatResultsComponent', () => {
  let component: WasteHeatResultsComponent;
  let fixture: ComponentFixture<WasteHeatResultsComponent>;
  let wasteHeatOutput: BehaviorSubject<WasteHeatOutput>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function tables(): Array<HTMLTableElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('table'));
  }

  function valueCells(table: HTMLTableElement): Array<string> {
    return Array.from(table.querySelectorAll('tr'))
      .map(row => {
        const cells = row.querySelectorAll('td');
        expect(cells.length).toBe(2);
        return normalize(cells[1].textContent);
      });
  }

  function createComponent(settings: Settings = IMPERIAL_SETTINGS, inTreasureHunt?: boolean): void {
    fixture = TestBed.createComponent(WasteHeatResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    if (inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inTreasureHunt);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    wasteHeatOutput = new BehaviorSubject<WasteHeatOutput>(makeEmptyOutput());
    const wasteHeatServiceMock: Partial<WasteHeatService> = { wasteHeatOutput };

    await TestBed.configureTestingModule({
      declarations: [WasteHeatResultsComponent],
      providers: [{ provide: WasteHeatService, useValue: wasteHeatServiceMock }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('reads the output from the service', () => {
      createComponent();
      expect(component.output).toEqual(makeEmptyOutput());
    });

    it('shows additional results outside of treasure hunt', () => {
      createComponent(IMPERIAL_SETTINGS, false);
      expect(component.displayAdditionalResults).toBeTrue();
      expect(tables().length).toBe(2);
    });

    it('hides additional results in treasure hunt', () => {
      createComponent(IMPERIAL_SETTINGS, true);
      expect(component.displayAdditionalResults).toBeFalse();
      expect(tables().length).toBe(1);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(1);
    });
  });

  describe('missing output', () => {
    it('hides both tables but keeps the additional results section when there is no output', () => {
      wasteHeatOutput.next(undefined);
      createComponent();
      expect(tables().length).toBe(0);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(2);
    });
  });

  describe('additional results toggle', () => {
    it('collapses and expands the additional results when the label is clicked', () => {
      createComponent();
      expect(query('.fa-chevron-down')).not.toBeNull();
      expect(query('.fa-chevron-right')).toBeNull();

      const toggle: HTMLElement = fixture.nativeElement.querySelectorAll('label.group-label')[1];
      toggle.click();
      fixture.detectChanges();
      expect(query('.fa-chevron-right')).not.toBeNull();
      expect(query('.fa-chevron-down')).toBeNull();
      expect(tables().length).toBe(1);

      toggle.click();
      fixture.detectChanges();
      expect(query('.fa-chevron-down')).not.toBeNull();
      expect(tables().length).toBe(2);
    });
  });

  describe('result values', () => {
    it('shows dashes for every zero result', () => {
      createComponent();
      expect(valueCells(tables()[0])).toEqual([EMPTY, '0 kWh', EMPTY, EMPTY]);
      expect(valueCells(tables()[1])).toEqual([EMPTY, EMPTY, EMPTY, EMPTY, EMPTY]);
    });

    it('shows formatted annual savings', () => {
      wasteHeatOutput.next(makeFilledOutput());
      createComponent();
      expect(valueCells(tables()[0])).toEqual(['108,142 kWh', '0 kWh', '108,142 kWh', '$5,407']);
    });

    it('shows imperial units on additional results', () => {
      wasteHeatOutput.next(makeFilledOutput());
      createComponent(IMPERIAL_SETTINGS);
      expect(valueCells(tables()[1])).toEqual(['1.235 MMBtu/hr', '123.5 gpm', '457 tons', '789 tons', '12.35 kWh']);
    });

    it('shows metric units on additional results', () => {
      wasteHeatOutput.next(makeFilledOutput());
      createComponent(METRIC_SETTINGS);
      expect(valueCells(tables()[1])).toEqual(['1.235 GJ/hr', '123.5 m3/hr', '457 kW', '789 kW', '12.35 kWh']);
    });

    it('updates when the service emits new output', () => {
      createComponent();
      wasteHeatOutput.next(makeFilledOutput());
      fixture.detectChanges();
      expect(valueCells(tables()[0])[0]).toBe('108,142 kWh');
    });
  });

  describe('copy tables', () => {
    it('updates the table strings from the rendered tables', () => {
      wasteHeatOutput.next(makeFilledOutput());
      createComponent();
      component.updateTable0String();
      component.updateTable1String();
      expect(component.table0String).toContain('Annual Cost Savings');
      expect(component.table1String).toContain('Recovered Heat');
    });
  });

  describe('destroy', () => {
    it('stops following the service output', () => {
      createComponent();
      fixture.destroy();
      wasteHeatOutput.next(makeFilledOutput());
      expect(component.output).toEqual(makeEmptyOutput());
    });
  });
});
