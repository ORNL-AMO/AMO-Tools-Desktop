import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { O2EnrichmentComponent } from './o2-enrichment.component';
import { O2EnrichmentService } from './o2-enrichment.service';
import { O2EnrichmentFormService } from './o2-enrichment-form.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { CalculatorDbService } from '../../../indexedDb/calculator-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Settings } from '../../../shared/models/settings';
import { Assessment } from '../../../shared/models/assessment';
import { Calculator } from '../../../shared/models/calculators';
import { EnrichmentInput } from '../../../shared/models/phast/o2Enrichment';

function makeGlobalSettings(): Settings {
  return { unitsOfMeasure: 'Imperial', defaultPanelTab: 'help', fuelCost: 3.99 } as Settings;
}

function makeInputs(names: Array<string> = ['Baseline']): Array<EnrichmentInput> {
  return names.map((name, index) => ({
    inputData: {
      name: name,
      isBaseline: index == 0,
      operatingHours: 8640,
      o2CombAir: 21,
      flueGasTemp: 1800,
      o2FlueGas: 5,
      combAirTemp: 100,
      fuelConsumption: 10,
      fuelCost: 3.99,
    }
  }));
}

describe('O2EnrichmentComponent', () => {
  let component: O2EnrichmentComponent;
  let fixture: ComponentFixture<O2EnrichmentComponent>;
  let serviceSpy: jasmine.SpyObj<O2EnrichmentService>;
  let formServiceSpy: jasmine.SpyObj<O2EnrichmentFormService>;
  let calculatorDbSpy: jasmine.SpyObj<CalculatorDbService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let settingsDbStub: Partial<SettingsDbService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function createComponent(inputs: { settings?: Settings, inAssessment?: boolean, assessment?: Assessment } = {}): void {
    fixture = TestBed.createComponent(O2EnrichmentComponent);
    component = fixture.componentInstance;
    if (inputs.settings !== undefined) {
      fixture.componentRef.setInput('settings', inputs.settings);
    }
    if (inputs.inAssessment !== undefined) {
      fixture.componentRef.setInput('inAssessment', inputs.inAssessment);
    }
    if (inputs.assessment !== undefined) {
      fixture.componentRef.setInput('assessment', inputs.assessment);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('O2EnrichmentService', ['initDefaultEmptyInputs', 'calculate', 'resetInputs']);
    serviceSpy.enrichmentInputs = new BehaviorSubject<Array<EnrichmentInput>>(undefined);
    serviceSpy.currentEnrichmentIndex = new BehaviorSubject<number>(0);
    serviceSpy.resetData = new BehaviorSubject<boolean>(undefined);
    serviceSpy.initDefaultEmptyInputs.and.callFake(() => serviceSpy.enrichmentInputs.next(makeInputs()));
    serviceSpy.resetInputs.and.callFake(() => serviceSpy.enrichmentInputs.next(makeInputs(['Reset'])));

    formServiceSpy = jasmine.createSpyObj('O2EnrichmentFormService', ['generateExample']);
    formServiceSpy.generateExample.and.returnValue(makeInputs(['Baseline', 'T = 200F']));

    calculatorDbSpy = jasmine.createSpyObj('CalculatorDbService', ['getByAssessmentId', 'saveAssessmentCalculator']);
    calculatorDbSpy.saveAssessmentCalculator.and.returnValue(Promise.resolve() as any);
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbStub = { globalSettings: makeGlobalSettings() };

    await TestBed.configureTestingModule({
      declarations: [O2EnrichmentComponent],
      providers: [
        { provide: O2EnrichmentService, useValue: serviceSpy },
        { provide: O2EnrichmentFormService, useValue: formServiceSpy },
        { provide: CalculatorDbService, useValue: calculatorDbSpy },
        { provide: SettingsDbService, useValue: settingsDbStub },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event and selects the default panel tab', () => {
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-PH-o2-enrichment');
      expect(component.tabSelect).toBe('help');
      expect(calculatorDbSpy.isSaving).toBeFalse();
    });

    it('falls back to the global settings when none are passed in', () => {
      createComponent();
      expect(component.settings).toBe(settingsDbStub.globalSettings);
    });

    it('switches custom units to imperial', () => {
      const settings = { unitsOfMeasure: 'Custom' } as Settings;
      createComponent({ settings: settings });
      expect(component.settings.unitsOfMeasure).toBe('Imperial');
    });

    it('initializes empty inputs when the service has none, then calculates', () => {
      createComponent();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalledWith(component.settings);
      expect(component.enrichmentInputs.map(input => input.inputData.name)).toEqual(['Baseline']);
      expect(serviceSpy.calculate).toHaveBeenCalledWith(component.settings);
    });

    it('keeps existing service inputs', () => {
      const inputs = makeInputs(['Saved']);
      serviceSpy.enrichmentInputs.next(inputs);
      createComponent();
      expect(serviceSpy.initDefaultEmptyInputs).not.toHaveBeenCalled();
      expect(component.enrichmentInputs).toBe(inputs);
    });

    it('loads saved assessment inputs from the calculator', () => {
      const saved = makeInputs(['From Assessment']);
      calculatorDbSpy.getByAssessmentId.and.returnValue({ assessmentId: 4, o2EnrichmentInputs: saved } as Calculator);
      createComponent({ inAssessment: true, assessment: { id: 4 } as Assessment });
      expect(calculatorDbSpy.getByAssessmentId).toHaveBeenCalledWith(4);
      expect(component.enrichmentInputs).toBe(saved);
    });

    it('creates an assessment calculator when none exists', () => {
      calculatorDbSpy.getByAssessmentId.and.returnValue(undefined);
      createComponent({ inAssessment: true, assessment: { id: 4 } as Assessment });
      expect(component.calculator.assessmentId).toBe(4);
      expect(calculatorDbSpy.saveAssessmentCalculator).toHaveBeenCalled();
    });
  });

  describe('observers', () => {
    it('recalculates when the inputs change', () => {
      createComponent();
      serviceSpy.calculate.calls.reset();
      const inputs = makeInputs(['Changed']);
      serviceSpy.enrichmentInputs.next(inputs);
      expect(component.enrichmentInputs).toBe(inputs);
      expect(serviceSpy.calculate).toHaveBeenCalledTimes(1);
    });

    it('does not save outside an assessment', () => {
      createComponent();
      serviceSpy.enrichmentInputs.next(makeInputs());
      expect(calculatorDbSpy.saveAssessmentCalculator).not.toHaveBeenCalled();
    });
  });

  describe('user actions', () => {
    beforeEach(() => createComponent());

    it('btnGenerateExample loads the example inputs and selects the first modification', () => {
      component.btnGenerateExample();
      expect(formServiceSpy.generateExample).toHaveBeenCalledWith(component.settings);
      expect(component.enrichmentInputs.map(input => input.inputData.name)).toEqual(['Baseline', 'T = 200F']);
      expect(serviceSpy.currentEnrichmentIndex.getValue()).toBe(1);
    });

    it('btnResetData resets the inputs and selects the baseline', () => {
      serviceSpy.currentEnrichmentIndex.next(2);
      component.btnResetData();
      expect(serviceSpy.resetData.getValue()).toBeTrue();
      expect(serviceSpy.resetInputs).toHaveBeenCalledWith(component.settings);
      expect(serviceSpy.currentEnrichmentIndex.getValue()).toBe(0);
    });

    it('setTab and setSmallScreenTab update the panel state', () => {
      component.setTab('results');
      component.setSmallScreenTab('details');
      expect(component.tabSelect).toBe('results');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('template visibility', () => {
    it('renders the form, results, and copy table once inputs exist', () => {
      createComponent();
      expect(query('app-o2-enrichment-form')).not.toBeNull();
      expect(query('app-o2-enrichment-results')).not.toBeNull();
      expect(query('app-o2-enrichment-copy-table')).not.toBeNull();
    });

    it('renders no form when there are no inputs', () => {
      serviceSpy.initDefaultEmptyInputs.and.stub();
      createComponent();
      expect(query('app-o2-enrichment-form')).toBeNull();
      expect(query('app-o2-enrichment-results')).toBeNull();
      expect(query('app-o2-enrichment-copy-table')).toBeNull();
    });

    it('shows the help and hides the graph on the help tab', () => {
      createComponent();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-o2-enrichment-help')).not.toBeNull();
      expect(query('#o2EnrichmentGraph')).toBeNull();
      expect(query('app-enrichment-graph')).toBeNull();
    });

    it('shows the graph and note and hides the help on the results tab', () => {
      createComponent();
      component.setTab('results');
      fixture.detectChanges();
      expect(query('app-o2-enrichment-help')).toBeNull();
      expect(query('#o2EnrichmentGraph')).not.toBeNull();
      expect(query('#o2EnrichmentGraph app-enrichment-graph')).not.toBeNull();
      expect(query('#o2EnrichmentGraph .alert-disclaimer').textContent).toContain('Current limitation of the program');
    });
  });

  describe('destroy', () => {
    it('stops recalculating after destroy', () => {
      createComponent();
      fixture.destroy();
      serviceSpy.calculate.calls.reset();
      serviceSpy.enrichmentInputs.next(makeInputs());
      expect(serviceSpy.calculate).not.toHaveBeenCalled();
    });
  });
});
