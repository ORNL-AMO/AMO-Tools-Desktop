import { ComponentFixture, TestBed, fakeAsync, flush } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { EnergyUseComponent } from './energy-use.component';
import { EnergyUseService } from './energy-use.service';
import { PhastService } from '../../../phast/phast.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { CalculatorDbService } from '../../../indexedDb/calculator-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { FlowCalculations, FlowCalculationsOutput } from '../../../shared/models/phast/flowCalculations';
import { Settings } from '../../../shared/models/settings';

function makeFlowCalculations(): FlowCalculations {
  return {
    gasType: 0,
    specificGravity: 0.657,
    orificeDiameter: 3.5,
    insidePipeDiameter: 8,
    sectionType: 1,
    dischargeCoefficient: 0.6,
    gasHeatingValue: 1032.44,
    gasTemperature: 85,
    gasPressure: 85,
    orificePressureDrop: 10,
    operatingTime: 10,
  };
}

function makeResults(overrides: Partial<FlowCalculationsOutput> = {}): FlowCalculationsOutput {
  return { flow: 1234, totalFlow: 12340, heatInput: 12.7, ...overrides };
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const DASHES = '— —';

// result row label -> [imperial unit, metric unit, results key]
const RESULT_ROWS: Array<[label: string, imperial: string, metric: string, key: keyof FlowCalculationsOutput]> = [
  ['Flow', 'scfh', 'Nm3/hr', 'flow'],
  ['Total Flow', 'scf', 'Nm3', 'totalFlow'],
  ['Energy Use', 'MMBtu', 'GJ', 'heatInput'],
];

describe('EnergyUseComponent', () => {
  let component: EnergyUseComponent;
  let fixture: ComponentFixture<EnergyUseComponent>;
  let phastServiceSpy: jasmine.SpyObj<PhastService>;
  let energyUseServiceSpy: jasmine.SpyObj<EnergyUseService>;
  let calculatorDbServiceSpy: jasmine.SpyObj<CalculatorDbService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let globalSettings: Settings;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  // cells after the label cell in the given result row
  function getResultCells(label: string): Array<string> {
    const rows: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('table tr'));
    const row = rows.find((r: HTMLElement) => collapseWhitespace(r.querySelector('td').textContent) === label);
    return Array.from(row.querySelectorAll('td')).slice(1).map((cell: HTMLElement) => collapseWhitespace(cell.textContent));
  }

  function createComponent(unitsOfMeasure: string = 'Imperial', defaultPanelTab: string = 'results'): void {
    globalSettings = { unitsOfMeasure, defaultPanelTab } as Settings;
    settingsDbServiceMock.globalSettings = globalSettings;
    fixture = TestBed.createComponent(EnergyUseComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function setResults(results: FlowCalculationsOutput): void {
    component.flowCalculationResults = results;
    fixture.detectChanges();
  }

  let settingsDbServiceMock: Partial<SettingsDbService>;

  beforeEach(async () => {
    phastServiceSpy = jasmine.createSpyObj('PhastService', ['flowCalculations']);
    phastServiceSpy.flowCalculations.and.returnValue(makeResults());
    energyUseServiceSpy = jasmine.createSpyObj('EnergyUseService', ['generateExample', 'getResetData']);
    energyUseServiceSpy.flowCalculations = makeFlowCalculations();
    energyUseServiceSpy.generateExample.and.returnValue(makeFlowCalculations());
    energyUseServiceSpy.getResetData.and.returnValue(makeFlowCalculations());
    calculatorDbServiceSpy = jasmine.createSpyObj('CalculatorDbService', ['saveAssessmentCalculator', 'getByAssessmentId']);
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbServiceMock = {};

    await TestBed.configureTestingModule({
      declarations: [EnergyUseComponent],
      providers: [
        { provide: PhastService, useValue: phastServiceSpy },
        { provide: EnergyUseService, useValue: energyUseServiceSpy },
        { provide: SettingsDbService, useValue: settingsDbServiceMock },
        { provide: CalculatorDbService, useValue: calculatorDbServiceSpy },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event and uses the global settings', fakeAsync(() => {
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-PH-energy-use');
      expect(component.settings).toBe(globalSettings);
      expect(component.tabSelect).toBe('results');
      flush();
    }));

    it('calculates results from the service flow calculations', fakeAsync(() => {
      createComponent();
      expect(phastServiceSpy.flowCalculations).toHaveBeenCalledWith(energyUseServiceSpy.flowCalculations, globalSettings);
      expect(component.flowCalculationResults).toEqual(makeResults());
      flush();
    }));

    it('switches custom units to imperial', fakeAsync(() => {
      createComponent('Custom');
      expect(component.settings.unitsOfMeasure).toBe('Imperial');
      flush();
    }));
  });

  describe('tab visibility', () => {
    it('shows the results table and hides help on the results tab', fakeAsync(() => {
      createComponent('Imperial', 'results');
      expect(query('table')).not.toBeNull();
      expect(query('app-energy-use-help')).toBeNull();
      flush();
    }));

    it('shows help and hides the results table on the help tab', fakeAsync(() => {
      createComponent('Imperial', 'help');
      expect(query('app-energy-use-help')).not.toBeNull();
      expect(query('table')).toBeNull();
      flush();
    }));

    it('switches between tabs with setTab', fakeAsync(() => {
      createComponent('Imperial', 'results');
      flush();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-energy-use-help')).not.toBeNull();
      expect(query('table')).toBeNull();
      component.setTab('results');
      fixture.detectChanges();
      expect(query('table')).not.toBeNull();
      expect(query('app-energy-use-help')).toBeNull();
      flush();
    }));
  });

  describe('result rows', () => {
    RESULT_ROWS.forEach(([label, imperial, metric, key]) => {
      it(`shows the ${label} value with the imperial unit`, fakeAsync(() => {
        createComponent('Imperial');
        setResults(makeResults());
        const cells = getResultCells(label);
        expect(cells.length).toBe(1);
        expect(cells[0]).toContain(imperial);
        expect(cells[0]).not.toContain(DASHES);
        flush();
      }));

      it(`shows the ${label} value with the metric unit`, fakeAsync(() => {
        createComponent('Metric');
        setResults(makeResults());
        const cells = getResultCells(label);
        expect(cells.length).toBe(1);
        expect(cells[0]).toMatch(new RegExp(metric.replace('/', '\\/') + '$'));
        flush();
      }));

      it(`shows the ${label} value with no unit for another unit system`, fakeAsync(() => {
        createComponent('Other');
        setResults(makeResults({ [key]: 5 }));
        expect(getResultCells(label)).toEqual(['05']);
        flush();
      }));

      it(`shows dashes for ${label} when the result is zero`, fakeAsync(() => {
        createComponent('Imperial');
        setResults(makeResults({ [key]: 0 }));
        expect(getResultCells(label)).toEqual([DASHES]);
        flush();
      }));
    });
  });

  describe('user actions', () => {
    it('recalculates with reset data', fakeAsync(() => {
      createComponent();
      flush();
      phastServiceSpy.flowCalculations.calls.reset();
      phastServiceSpy.flowCalculations.and.returnValue(makeResults({ flow: 0 }));
      component.btnResetData();
      fixture.detectChanges();
      expect(energyUseServiceSpy.getResetData).toHaveBeenCalled();
      expect(phastServiceSpy.flowCalculations).toHaveBeenCalled();
      expect(getResultCells('Flow')).toEqual([DASHES]);
      flush();
    }));

    it('recalculates with example data', fakeAsync(() => {
      createComponent();
      flush();
      energyUseServiceSpy.generateExample.calls.reset();
      component.btnGenerateExample();
      expect(energyUseServiceSpy.generateExample).toHaveBeenCalledWith(globalSettings);
      expect(phastServiceSpy.flowCalculations).toHaveBeenCalled();
      flush();
    }));

    it('updates the current field passed to help', fakeAsync(() => {
      createComponent();
      component.setCurrentField('gasType');
      expect(component.currentField).toBe('gasType');
      flush();
    }));
  });
});
